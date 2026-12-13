use crate::database;
use crate::domain::{Fault, ENGINE_IDENTITY};
use rusqlite::backup::{Backup, StepResult};
use rusqlite::{Connection, OpenFlags, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File, Metadata, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const BACKUPS_DIR: &str = "backups";
const SQLITE_SUFFIX: &str = ".sqlite";
const JSON_SUFFIX: &str = ".json";
const PARTIAL_SUFFIX: &str = ".partial";
const MAX_BACKUP_BYTES: u64 = 1 << 40;
const MAX_METADATA_BYTES: u64 = 64 * 1024;
const MAX_BACKUP_RETRIES: usize = 40;
const BACKUP_PAGE_BATCH: i32 = 64;
const BACKUP_RETRY_DELAY: Duration = Duration::from_millis(25);
static ID_COUNTER: AtomicU64 = AtomicU64::new(0);

#[cfg(test)]
thread_local! {
    static INTERRUPT_BEFORE_PUBLISH: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

/// The verified description of one immutable backup generation.
///
/// The JSON representation is part of the on-disk format. Unknown fields are
/// rejected deliberately: metadata is trusted only after every field has been
/// checked against the published SQLite bytes. The digest detects accidental
/// corruption; it is not a cryptographic signature or an authentication token.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct BackupInfo {
    pub id: String,
    pub owner: String,
    pub reason: String,
    pub created_at: u64,
    pub length: u64,
    pub sha256: String,
    pub identity: String,
    pub schema_version: i64,
}

pub(crate) fn create(
    root: &Path,
    source: &Connection,
    owner: &str,
    reason: &str,
) -> Result<BackupInfo, Fault> {
    validate_owner(owner)?;
    validate_reason(reason)?;
    let backups = open_backups_dir(root)?;
    let schema_version = database::inspect(source)?;
    database::check_integrity(source)?;

    let (id, sqlite_partial, json_partial) = reserve_paths(&backups)?;
    let result = create_staged(
        &backups,
        &id,
        &sqlite_partial,
        &json_partial,
        source,
        owner,
        reason,
        schema_version,
    );
    if result.is_err() {
        remove_unpublished(&sqlite_partial, &json_partial);
    }
    result
}

pub(crate) fn list(root: &Path, owner: &str) -> Result<Vec<BackupInfo>, Fault> {
    validate_owner(owner)?;
    let backups = open_backups_dir(root)?;
    let mut result = Vec::new();
    let entries = fs::read_dir(&backups).map_err(io_fault)?;
    for entry in entries {
        let entry = entry.map_err(io_fault)?;
        let path = entry.path();
        let file_type = entry.file_type().map_err(io_fault)?;
        if !file_type.is_file() || file_type.is_symlink() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        if !name.ends_with(JSON_SUFFIX) || name.ends_with(PARTIAL_SUFFIX) {
            continue;
        }
        let id = name.trim_end_matches(JSON_SUFFIX);
        if !is_hex_id(id) {
            continue;
        }
        let info = match read_metadata(&path) {
            Ok(info) => info,
            Err(_) => continue,
        };
        if info.id != id || info.owner != owner {
            continue;
        }
        let sqlite_path = backups.join(format!("{id}{SQLITE_SUFFIX}"));
        if !is_regular_nonsymlink(&sqlite_path)? {
            continue;
        }
        if sidecars_absent(&sqlite_path).is_err() || sidecars_absent(&path).is_err() {
            continue;
        }
        if verify_published(&sqlite_path, &info).is_err() {
            continue;
        }
        result.push(info);
    }
    result.sort_by(|left, right| {
        right
            .created_at
            .cmp(&left.created_at)
            .then_with(|| right.id.cmp(&left.id))
    });
    Ok(result)
}

pub(crate) fn restore_into(root: &Path, owner: &str, id: &str, dest: &Path) -> Result<(), Fault> {
    validate_owner(owner)?;
    validate_id(id, "backup id")?;
    let backups = open_backups_dir(root)?;
    let sqlite_path = backups.join(format!("{id}{SQLITE_SUFFIX}"));
    let json_path = backups.join(format!("{id}{JSON_SUFFIX}"));
    if !is_regular_nonsymlink(&sqlite_path)? || !is_regular_nonsymlink(&json_path)? {
        return Err(Fault::new(
            "backup_not_found",
            "published backup is not present",
        ));
    }
    sidecars_absent(&sqlite_path)?;
    sidecars_absent(&json_path)?;
    let info = read_metadata(&json_path)?;
    validate_info(&info)?;
    if info.id != id {
        return Err(Fault::new(
            "invalid_backup",
            "backup metadata id does not match its path",
        ));
    }
    if info.owner != owner {
        return Err(Fault::new(
            "foreign_backup",
            "backup belongs to another owner",
        ));
    }
    verify_published(&sqlite_path, &info)?;

    let source = Connection::open_with_flags(
        &sqlite_path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW,
    )
    .map_err(Fault::database)?;
    let source_version = database::inspect(&source)?;
    if source_version != info.schema_version {
        return Err(Fault::new(
            "invalid_backup",
            "backup schema version does not match its metadata",
        ));
    }
    database::check_integrity(&source)?;
    drop(source);

    prepare_new_destination(dest)?;
    let restore_result = restore_verified_copy(&sqlite_path, dest, &info);
    if restore_result.is_err() {
        remove_new_destination(dest);
    }
    restore_result
}

fn create_staged(
    backups: &Path,
    id: &str,
    sqlite_partial: &Path,
    json_partial: &Path,
    source: &Connection,
    owner: &str,
    reason: &str,
    schema_version: i64,
) -> Result<BackupInfo, Fault> {
    let mut destination = Connection::open(sqlite_partial).map_err(Fault::database)?;
    run_backup(source, &mut destination)?;
    destination
        .execute_batch("PRAGMA journal_mode = DELETE;")
        .map_err(Fault::database)?;
    drop(destination);
    sidecars_absent(sqlite_partial)?;
    sync_file(sqlite_partial)?;
    let staged = Connection::open_with_flags(
        sqlite_partial,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW,
    )
    .map_err(Fault::database)?;
    let staged_version = database::inspect(&staged)?;
    if staged_version != schema_version {
        return Err(Fault::new(
            "invalid_backup",
            "staged backup schema does not match its source schema",
        ));
    }
    database::check_integrity(&staged)?;
    verify_embedded_owner(&staged, owner)?;
    drop(staged);
    let info = metadata_for(sqlite_partial, id, owner, reason, schema_version)?;
    write_new_metadata(json_partial, &info)?;
    sync_directory(backups)?;

    #[cfg(test)]
    INTERRUPT_BEFORE_PUBLISH.with(|interrupt| {
        if interrupt.replace(false) {
            panic!("injected interruption before backup publication");
        }
    });

    let sqlite_published = backups.join(format!("{id}{SQLITE_SUFFIX}"));
    let json_published = backups.join(format!("{id}{JSON_SUFFIX}"));
    publish_noclobber(sqlite_partial, &sqlite_published)?;
    publish_noclobber(json_partial, &json_published)?;
    sync_directory(backups)?;
    sidecars_absent(&sqlite_published)?;
    sidecars_absent(&json_published)?;
    verify_published(&sqlite_published, &info)?;
    Ok(info)
}

fn restore_verified_copy(
    source_path: &Path,
    destination_path: &Path,
    expected: &BackupInfo,
) -> Result<(), Fault> {
    copy_file_exact(source_path, destination_path)?;
    sidecars_absent(destination_path)?;
    sync_file(destination_path)?;

    let actual = metadata_for_hash(destination_path)?;
    if actual.length != expected.length || actual.sha256 != expected.sha256 {
        return Err(Fault::new(
            "restore_mismatch",
            "restored destination bytes do not equal the verified backup",
        ));
    }
    let restored = Connection::open_with_flags(
        destination_path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW,
    )
    .map_err(Fault::database)?;
    let version = database::inspect(&restored)?;
    if version != expected.schema_version {
        return Err(Fault::new(
            "restore_mismatch",
            "restored destination schema does not equal the backup schema",
        ));
    }
    database::check_integrity(&restored)?;
    verify_embedded_owner(&restored, &expected.owner)?;
    drop(restored);
    Ok(())
}

fn run_backup(source: &Connection, destination: &mut Connection) -> Result<(), Fault> {
    let backup = Backup::new(source, destination).map_err(Fault::database)?;
    let mut retries = 0;
    loop {
        match backup.step(BACKUP_PAGE_BATCH).map_err(Fault::database)? {
            StepResult::Done => return Ok(()),
            StepResult::More => retries = 0,
            StepResult::Busy | StepResult::Locked => {
                retries += 1;
                if retries > MAX_BACKUP_RETRIES {
                    return Err(Fault::new(
                        "backup_busy",
                        "SQLite backup remained busy or locked after bounded retries",
                    ));
                }
                thread::sleep(BACKUP_RETRY_DELAY);
            }
            _ => {
                return Err(Fault::new(
                    "backup_failed",
                    "SQLite returned an unknown backup step result",
                ));
            }
        }
    }
}

fn metadata_for(
    path: &Path,
    id: &str,
    owner: &str,
    reason: &str,
    schema_version: i64,
) -> Result<BackupInfo, Fault> {
    let metadata = fs::metadata(path).map_err(io_fault)?;
    if !metadata.is_file() || metadata.len() == 0 || metadata.len() > MAX_BACKUP_BYTES {
        return Err(Fault::new("invalid_backup", "backup has an invalid length"));
    }
    let hash = sha256_file(path)?;
    Ok(BackupInfo {
        id: id.to_owned(),
        owner: owner.to_owned(),
        reason: reason.to_owned(),
        created_at: unix_millis()?,
        length: metadata.len(),
        sha256: hash,
        identity: ENGINE_IDENTITY.to_owned(),
        schema_version,
    })
}

fn metadata_for_hash(path: &Path) -> Result<BackupInfo, Fault> {
    let metadata = fs::metadata(path).map_err(io_fault)?;
    Ok(BackupInfo {
        id: String::new(),
        owner: String::new(),
        reason: String::new(),
        created_at: 0,
        length: metadata.len(),
        sha256: sha256_file(path)?,
        identity: String::new(),
        schema_version: 0,
    })
}

fn verify_published(path: &Path, info: &BackupInfo) -> Result<(), Fault> {
    validate_info(info)?;
    let metadata = fs::metadata(path).map_err(io_fault)?;
    if metadata.len() != info.length || metadata.len() == 0 || metadata.len() > MAX_BACKUP_BYTES {
        return Err(Fault::new(
            "corrupt_backup",
            "backup length does not match metadata",
        ));
    }
    let actual = sha256_file(path)?;
    if actual != info.sha256 {
        return Err(Fault::new(
            "corrupt_backup",
            "backup SHA-256 does not match metadata",
        ));
    }
    let connection = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW,
    )
    .map_err(Fault::database)?;
    let schema_version = database::inspect(&connection)?;
    if schema_version != info.schema_version {
        return Err(Fault::new(
            "invalid_backup",
            "backup schema version does not match its metadata",
        ));
    }
    database::check_integrity(&connection)?;
    verify_embedded_owner(&connection, &info.owner)?;
    Ok(())
}

fn validate_info(info: &BackupInfo) -> Result<(), Fault> {
    validate_id(&info.id, "backup id")?;
    validate_owner(&info.owner)?;
    validate_reason(&info.reason)?;
    if info.identity != ENGINE_IDENTITY {
        return Err(Fault::new(
            "invalid_backup",
            "backup identity is not elahmed-engine",
        ));
    }
    if info.schema_version <= 0
        || info.created_at == 0
        || info.length == 0
        || info.length > MAX_BACKUP_BYTES
    {
        return Err(Fault::new(
            "invalid_backup",
            "backup metadata contains an invalid value",
        ));
    }
    if info.sha256.len() != 64
        || !info
            .sha256
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase())
    {
        return Err(Fault::new(
            "invalid_backup",
            "backup SHA-256 is not lowercase hexadecimal",
        ));
    }
    Ok(())
}

fn read_metadata(path: &Path) -> Result<BackupInfo, Fault> {
    let metadata = fs::symlink_metadata(path).map_err(io_fault)?;
    if unsafe_file_type(&metadata) || metadata.len() > MAX_METADATA_BYTES {
        return Err(Fault::new(
            "invalid_backup",
            "backup metadata file is unsafe or too large",
        ));
    }
    let bytes = fs::read(path).map_err(io_fault)?;
    let info: BackupInfo = serde_json::from_slice(&bytes)
        .map_err(|error| Fault::new("invalid_backup", error.to_string()))?;
    validate_info(&info)?;
    Ok(info)
}

fn write_new_metadata(path: &Path, info: &BackupInfo) -> Result<(), Fault> {
    let bytes = serde_json::to_vec(info)?;
    let mut file = OpenOptions::new()
        .write(true)
        .truncate(true)
        .open(path)
        .map_err(io_fault)?;
    file.write_all(&bytes).map_err(io_fault)?;
    file.sync_all().map_err(io_fault)?;
    Ok(())
}

fn reserve_paths(backups: &Path) -> Result<(String, PathBuf, PathBuf), Fault> {
    for _ in 0..MAX_BACKUP_RETRIES {
        let id = next_id();
        let sqlite = backups.join(format!("{id}{SQLITE_SUFFIX}{PARTIAL_SUFFIX}"));
        let json = backups.join(format!("{id}{JSON_SUFFIX}{PARTIAL_SUFFIX}"));
        let published_sqlite = backups.join(format!("{id}{SQLITE_SUFFIX}"));
        let published_json = backups.join(format!("{id}{JSON_SUFFIX}"));
        if [&sqlite, &json, &published_sqlite, &published_json]
            .into_iter()
            .any(|path| fs::symlink_metadata(path).is_ok())
            || sidecars_present(&published_sqlite)
            || sidecars_present(&published_json)
        {
            continue;
        }
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&sqlite)
        {
            Ok(_) => {
                if OpenOptions::new()
                    .write(true)
                    .create_new(true)
                    .open(&json)
                    .is_ok()
                {
                    return Ok((id, sqlite, json));
                }
                let _ = fs::remove_file(&sqlite);
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(io_fault(error)),
        }
    }
    Err(Fault::new(
        "backup_conflict",
        "could not reserve a unique backup id",
    ))
}

fn publish_noclobber(source: &Path, destination: &Path) -> Result<(), Fault> {
    match fs::hard_link(source, destination) {
        Ok(()) => {
            fs::remove_file(source).map_err(io_fault)?;
            Ok(())
        }
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => Err(Fault::new(
            "backup_conflict",
            "published backup name already exists",
        )),
        Err(error) => Err(io_fault(error)),
    }
}

fn open_backups_dir(root: &Path) -> Result<PathBuf, Fault> {
    reject_symlink(root, "profile root")?;
    let metadata = fs::metadata(root).map_err(io_fault)?;
    if !metadata.is_dir() {
        return Err(Fault::new(
            "invalid_path",
            "profile root is not a directory",
        ));
    }
    let backups = root.join(BACKUPS_DIR);
    match fs::symlink_metadata(&backups) {
        Ok(metadata) => {
            if unsafe_file_type(&metadata) || !metadata.is_dir() {
                return Err(Fault::new(
                    "invalid_path",
                    "backups path is not a real directory",
                ));
            }
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            fs::create_dir(&backups).map_err(io_fault)?;
        }
        Err(error) => return Err(io_fault(error)),
    }
    Ok(backups)
}

fn prepare_new_destination(dest: &Path) -> Result<(), Fault> {
    if dest.as_os_str().is_empty() || dest.file_name().is_none() {
        return Err(Fault::new(
            "invalid_path",
            "destination must name a new file",
        ));
    }
    reject_path_symlinks(dest, "destination")?;
    let parent = dest
        .parent()
        .ok_or_else(|| Fault::new("invalid_path", "destination has no parent"))?;
    let parent_metadata = fs::metadata(parent).map_err(io_fault)?;
    if !parent_metadata.is_dir() {
        return Err(Fault::new(
            "invalid_path",
            "destination parent is not a directory",
        ));
    }
    sidecars_absent(dest)?;
    match OpenOptions::new().write(true).create_new(true).open(dest) {
        Ok(_) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => Err(Fault::new(
            "destination_exists",
            "restore will not replace an existing destination",
        )),
        Err(error) => Err(io_fault(error)),
    }
}

fn reject_path_symlinks(path: &Path, label: &str) -> Result<(), Fault> {
    let mut current = PathBuf::new();
    for component in path.components() {
        current.push(component.as_os_str());
        if let Ok(metadata) = fs::symlink_metadata(&current) {
            if unsafe_file_type(&metadata) {
                return Err(Fault::new(
                    "invalid_path",
                    format!("{label} contains a symlink"),
                ));
            }
        }
    }
    Ok(())
}

fn reject_symlink(path: &Path, label: &str) -> Result<(), Fault> {
    let metadata = fs::symlink_metadata(path).map_err(io_fault)?;
    if unsafe_file_type(&metadata) {
        return Err(Fault::new("invalid_path", format!("{label} is a symlink")));
    }
    Ok(())
}

fn is_regular_nonsymlink(path: &Path) -> Result<bool, Fault> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(io_fault(error)),
    };
    Ok(!unsafe_file_type(&metadata) && metadata.is_file())
}

fn unsafe_file_type(metadata: &Metadata) -> bool {
    if metadata.file_type().is_symlink() {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        return metadata.file_attributes() & 0x400 != 0;
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn sidecars_absent(path: &Path) -> Result<(), Fault> {
    for suffix in ["-wal", "-shm", "-journal"] {
        let sidecar = PathBuf::from(format!("{}{}", path.display(), suffix));
        match fs::symlink_metadata(&sidecar) {
            Ok(_) => {
                return Err(Fault::new(
                    "unsafe_path",
                    format!("SQLite sidecar exists for {}", path.display()),
                ));
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(io_fault(error)),
        }
    }
    Ok(())
}

fn sidecars_present(path: &Path) -> bool {
    ["-wal", "-shm", "-journal"].iter().any(|suffix| {
        fs::symlink_metadata(PathBuf::from(format!("{}{}", path.display(), suffix))).is_ok()
    })
}

fn verify_embedded_owner(connection: &Connection, owner: &str) -> Result<(), Fault> {
    let embedded: Option<String> = connection
        .query_row(
            "SELECT value FROM _engine_meta WHERE key = 'profile_owner'",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if let Some(embedded) = embedded {
        if embedded != owner {
            return Err(Fault::new(
                "foreign_backup",
                "database profile owner does not match backup owner",
            ));
        }
    }
    Ok(())
}

fn copy_file_exact(source: &Path, destination: &Path) -> Result<(), Fault> {
    let mut input = File::open(source).map_err(io_fault)?;
    let mut output = OpenOptions::new()
        .write(true)
        .truncate(false)
        .open(destination)
        .map_err(io_fault)?;
    let mut buffer = [0_u8; 64 * 1024];
    loop {
        let read = input.read(&mut buffer).map_err(io_fault)?;
        if read == 0 {
            break;
        }
        output.write_all(&buffer[..read]).map_err(io_fault)?;
    }
    output.sync_all().map_err(io_fault)
}

fn sha256_file(path: &Path) -> Result<String, Fault> {
    let mut file = File::open(path).map_err(io_fault)?;
    let mut digest = Sha256::new();
    let mut buffer = [0_u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer).map_err(io_fault)?;
        if read == 0 {
            break;
        }
        digest.update(&buffer[..read]);
    }
    let digest = digest.finalize();
    Ok(digest.iter().map(|byte| format!("{byte:02x}")).collect())
}

fn sync_file(path: &Path) -> Result<(), Fault> {
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)
        .map_err(io_fault)?;
    file.sync_all().map_err(io_fault)
}

#[cfg(unix)]
fn sync_directory(path: &Path) -> Result<(), Fault> {
    File::open(path)
        .map_err(io_fault)?
        .sync_all()
        .map_err(io_fault)
}

#[cfg(windows)]
fn sync_directory(_path: &Path) -> Result<(), Fault> {
    // Windows does not expose a portable directory fsync equivalent. File
    // contents are synchronously flushed; directory-entry durability remains
    // subject to the platform's rename/hard-link guarantees.
    Ok(())
}

fn remove_unpublished(sqlite: &Path, json: &Path) {
    let _ = fs::remove_file(sqlite);
    let _ = fs::remove_file(json);
}

fn remove_new_destination(path: &Path) {
    let _ = fs::remove_file(path);
    let _ = fs::remove_file(PathBuf::from(format!("{}-wal", path.display())));
    let _ = fs::remove_file(PathBuf::from(format!("{}-shm", path.display())));
    let _ = fs::remove_file(PathBuf::from(format!("{}-journal", path.display())));
}

fn validate_owner(owner: &str) -> Result<(), Fault> {
    validate_id(owner, "owner")
}

fn validate_id(value: &str, label: &str) -> Result<(), Fault> {
    if !is_hex_id(value) {
        return Err(Fault::new(
            "invalid_identifier",
            format!("{label} must be exactly 32 lowercase hexadecimal characters"),
        ));
    }
    Ok(())
}

fn is_hex_id(value: &str) -> bool {
    value.len() == 32
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn validate_reason(reason: &str) -> Result<(), Fault> {
    if matches!(reason, "manual" | "pre-migration" | "pre-restore") {
        Ok(())
    } else {
        Err(Fault::new(
            "invalid_reason",
            "reason must be manual, pre-migration, or pre-restore",
        ))
    }
}

fn next_id() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let counter = ID_COUNTER.fetch_add(1, Ordering::Relaxed) as u128;
    format!("{:032x}", now.wrapping_add(counter))
}

fn unix_millis() -> Result<u64, Fault> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .map_err(|_| Fault::new("clock", "system clock predates Unix epoch"))
}

fn io_fault(error: std::io::Error) -> Fault {
    Fault::new("filesystem", error.to_string())
}

#[cfg(test)]
fn remove_destination_sidecars(path: &Path) {
    let _ = fs::remove_file(format!("{}-wal", path.display()));
    let _ = fs::remove_file(format!("{}-shm", path.display()));
    let _ = fs::remove_file(format!("{}-journal", path.display()));
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use std::env;

    fn temp_root(label: &str) -> PathBuf {
        let nonce = ID_COUNTER.fetch_add(1, Ordering::Relaxed);
        let root = env::temp_dir().join(format!("elahmed-backup-{label}-{nonce}"));
        fs::create_dir_all(&root).unwrap();
        root
    }

    fn source() -> Connection {
        let mut connection = Connection::open_in_memory().unwrap();
        database::migrate(&mut connection, true).unwrap();
        connection
    }

    fn owner() -> &'static str {
        "0123456789abcdef0123456789abcdef"
    }

    fn cleanup(root: &Path, dest: &Path) {
        let _ = fs::remove_file(dest);
        remove_destination_sidecars(dest);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn identifiers_and_reasons_are_strict() {
        let root = temp_root("validation");
        let connection = source();
        assert_eq!(
            create(&root, &connection, owner(), "manual").unwrap().owner,
            owner()
        );
        assert_eq!(
            create(&root, &connection, owner(), "pre-migration")
                .unwrap()
                .reason,
            "pre-migration"
        );
        assert_eq!(
            create(&root, &connection, owner(), "pre-restore")
                .unwrap()
                .reason,
            "pre-restore"
        );
        assert_eq!(
            create(&root, &connection, "../foreign", "manual")
                .unwrap_err()
                .code,
            "invalid_identifier"
        );
        assert_eq!(
            create(&root, &connection, owner(), "other")
                .unwrap_err()
                .code,
            "invalid_reason"
        );
        cleanup(&root, &root.join("unused.sqlite"));
    }

    #[test]
    fn create_list_and_restore_round_trip_through_online_backup() {
        let root = temp_root("round-trip");
        let dest = root.join("restored.sqlite");
        let connection = source();
        let info = create(&root, &connection, owner(), "manual").unwrap();
        let listed = list(&root, owner()).unwrap();
        assert_eq!(listed, vec![info.clone()]);
        restore_into(&root, owner(), &info.id, &dest).unwrap();
        let restored = Connection::open(&dest).unwrap();
        assert_eq!(
            restored
                .query_row("SELECT COUNT(*) FROM requests", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(fs::read(&dest).unwrap().len() as u64, info.length);
        cleanup(&root, &dest);
    }

    #[test]
    fn interrupted_partial_is_never_listed_and_corruption_is_rejected() {
        let root = temp_root("reject");
        let backups = root.join(BACKUPS_DIR);
        fs::create_dir_all(&backups).unwrap();
        fs::write(
            backups.join("abcdefabcdefabcdefabcdefabcdefab.sqlite.partial"),
            b"partial",
        )
        .unwrap();
        fs::write(
            backups.join("abcdefabcdefabcdefabcdefabcdefab.json.partial"),
            b"partial",
        )
        .unwrap();
        let connection = source();
        let info = create(&root, &connection, owner(), "manual").unwrap();
        assert_eq!(list(&root, owner()).unwrap().len(), 1);
        fs::write(
            backups.join(format!("{}{}", info.id, SQLITE_SUFFIX)),
            b"corrupt",
        )
        .unwrap();
        assert!(list(&root, owner()).unwrap().is_empty());
        let destination = root.join("new.sqlite");
        assert_eq!(
            restore_into(&root, owner(), &info.id, &destination)
                .unwrap_err()
                .code,
            "corrupt_backup"
        );
        cleanup(&root, &destination);
    }

    #[test]
    fn actual_interruption_before_publish_leaves_only_unlisted_partials() {
        let root = temp_root("interrupt");
        let connection = source();
        INTERRUPT_BEFORE_PUBLISH.with(|interrupt| interrupt.set(true));
        let interrupted = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _ = create(&root, &connection, owner(), "manual");
        }));
        assert!(interrupted.is_err());
        assert!(list(&root, owner()).unwrap().is_empty());
        let partial_count = fs::read_dir(root.join(BACKUPS_DIR))
            .unwrap()
            .filter_map(Result::ok)
            .filter(|entry| {
                entry
                    .file_name()
                    .to_string_lossy()
                    .ends_with(PARTIAL_SUFFIX)
            })
            .count();
        assert_eq!(partial_count, 2);
        cleanup(&root, &root.join("unused.sqlite"));
    }

    #[test]
    fn foreign_owner_and_existing_or_symlink_destinations_are_rejected() {
        let root = temp_root("paths");
        let connection = source();
        let info = create(&root, &connection, owner(), "manual").unwrap();
        let destination = root.join("existing.sqlite");
        fs::write(&destination, b"must remain").unwrap();
        assert_eq!(
            restore_into(&root, owner(), &info.id, &destination)
                .unwrap_err()
                .code,
            "destination_exists"
        );
        assert_eq!(
            restore_into(
                &root,
                "fedcba9876543210fedcba9876543210",
                &info.id,
                &root.join("other.sqlite")
            )
            .unwrap_err()
            .code,
            "foreign_backup"
        );
        let link = root.join("link.sqlite");
        #[cfg(unix)]
        std::os::unix::fs::symlink(&destination, &link).unwrap();
        #[cfg(unix)]
        assert_eq!(
            restore_into(&root, owner(), &info.id, &link)
                .unwrap_err()
                .code,
            "invalid_path"
        );
        cleanup(&root, &destination);
    }
}
