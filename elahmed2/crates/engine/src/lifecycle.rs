//! A managed profile publishes a verified ledger generation with one SQLite commit.
//! No startup, backup, or recovery path removes a generation or overwrites a backup.
pub use crate::backup::BackupInfo;
use crate::{backup, database, Engine, Fault};
use rusqlite::{params, Connection, OpenFlags, OptionalExtension, TransactionBehavior};
use std::fs::{self, File, OpenOptions};
use std::path::{Path, PathBuf};
use std::time::Duration;

const CATALOG_ID: i64 = 0x454c4332;
const PROFILE_SQL: &str = "CREATE TABLE profile(singleton INTEGER PRIMARY KEY CHECK(singleton=1), owner TEXT NOT NULL, active TEXT NOT NULL) STRICT";
const HISTORY_SQL: &str = "CREATE TABLE activations(seq INTEGER PRIMARY KEY, generation TEXT NOT NULL UNIQUE, previous TEXT, reason TEXT NOT NULL, backup_id TEXT, activated_utc TEXT NOT NULL) STRICT";

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum OpenMode {
    Create,
    Existing,
}

fn err(code: &str) -> Fault {
    Fault::new(code, code)
}
fn io<T>(r: std::io::Result<T>) -> Result<T, Fault> {
    r.map_err(|e| Fault::new("store_io", e.to_string()))
}
fn random_id() -> Result<String, Fault> {
    Ok(Connection::open_in_memory()?
        .query_row("SELECT lower(hex(randomblob(16)))", [], |r| r.get(0))?)
}
fn is_id(s: &str) -> bool {
    s.len() == 32
        && s.bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}
fn valid_generation(s: &str) -> bool {
    s.strip_prefix("g-")
        .and_then(|n| n.strip_suffix(".sqlite"))
        .is_some_and(is_id)
}
fn new_generation() -> Result<String, Fault> {
    Ok(format!("g-{}.sqlite", random_id()?))
}

fn node(path: &Path, directory: bool) -> Result<(), Fault> {
    let m = io(fs::symlink_metadata(path))?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return Err(err("unsafe_path"));
        }
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if !directory && m.nlink() != 1 {
            return Err(err("unsafe_path"));
        }
    }
    if m.is_symlink() || (directory && !m.is_dir()) || (!directory && !m.is_file()) {
        return Err(err("unsafe_path"));
    }
    Ok(())
}
fn dir_new(path: &Path) -> std::io::Result<()> {
    let mut builder = fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder.create(path)
}
fn sync_dir(path: &Path) -> Result<(), Fault> {
    #[cfg(unix)]
    {
        io(File::open(path).and_then(|f| f.sync_all()))?;
    }
    #[cfg(not(unix))]
    let _ = path;
    Ok(())
}
fn check_sidecars(p: &Path) -> Result<(), Fault> {
    for suffix in ["-shm", "-wal", "-journal"] {
        let mut name = p.as_os_str().to_os_string();
        name.push(suffix);
        let side = PathBuf::from(name);
        match fs::symlink_metadata(&side) {
            Ok(_) => node(&side, false)?,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(e) => return Err(Fault::new("store_io", e.to_string())),
        }
    }
    Ok(())
}
fn connection(path: &Path, writable: bool) -> Result<Connection, Fault> {
    node(path, false)?;
    check_sidecars(path)?;
    let flags = if writable {
        OpenFlags::SQLITE_OPEN_READ_WRITE
    } else {
        OpenFlags::SQLITE_OPEN_READ_ONLY
    };
    let c = Connection::open_with_flags(path, flags | OpenFlags::SQLITE_OPEN_NOFOLLOW)?;
    c.busy_timeout(Duration::from_secs(2))?;
    c.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;")?;
    Ok(c)
}
fn binding(c: &Connection, owner: &str) -> Result<(), Fault> {
    let observed: Option<String> = c
        .query_row(
            "SELECT value FROM _engine_meta WHERE key='profile_owner'",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if observed.as_deref() != Some(owner) {
        return Err(err("invalid_database"));
    }
    Ok(())
}
// Keep busy / I/O / permission failures separate from explicitly recoverable missing or damaged ledgers.
fn active_error(f: Fault) -> Fault {
    if matches!(
        f.code.as_str(),
        "invalid_database"
            | "integrity"
            | "integrity_failed"
            | "integrity_error"
            | "invalid_schema"
    ) || (f.code == "database"
        && ["malformed", "not a database", "disk image is malformed"]
            .iter()
            .any(|s| f.message.contains(s)))
    {
        err("active_unavailable")
    } else {
        f
    }
}

struct Profile {
    root: PathBuf,
    cat: Connection,
    owner: String,
    active: String,
    uncertain: bool,
    _lock: File,
}
impl Profile {
    fn lock(root: &Path, create: bool) -> Result<File, Fault> {
        let path = root.join("store.lock");
        if !create {
            node(&path, false)?;
        }
        let file = io(OpenOptions::new()
            .read(true)
            .write(true)
            .create_new(create)
            .open(path))?;
        match file.try_lock() {
            Ok(()) => Ok(file),
            Err(std::fs::TryLockError::WouldBlock) => Err(err("store_busy")),
            Err(std::fs::TryLockError::Error(e)) => Err(Fault::new("store_io", e.to_string())),
        }
    }
    fn create(root: &Path) -> Result<(Self, Engine), Fault> {
        // Build in the SAME application-data parent, never in the system temp area.
        // A killed initializer leaves no half-initialized live profile. No staging
        // directory is ever reused, deleted or selected heuristically at startup.
        match fs::symlink_metadata(root) {
            Ok(_) => return Err(err("store_exists")),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(e) => return Err(Fault::new("store_io", e.to_string())),
        }
        let parent = root
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .ok_or_else(|| err("unsafe_path"))?;
        node(parent, true)?;
        let staging = parent.join(format!(".elahmed-initializing-{}", random_id()?));
        let (profile, engine) = Self::build_new(&staging)?;
        drop(engine);
        drop(profile); // Windows cannot rename a directory with these open handles.
        sync_dir(&staging)?;
        #[cfg(test)]
        interrupt_test("before-initialize-publish");
        crate::fs_publish::publish_noreplace(&staging, root).map_err(|e| {
            if fs::symlink_metadata(root).is_ok() {
                err("store_exists")
            } else {
                Fault::new("store_io", e.to_string())
            }
        })?;
        sync_dir(parent)?;
        #[cfg(test)]
        interrupt_test("after-initialize-publish");
        let mut profile = Self::existing(root)?;
        let live = profile.load()?;
        Ok((profile, live))
    }
    fn build_new(root: &Path) -> Result<(Self, Engine), Fault> {
        let parent = root
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .ok_or_else(|| err("unsafe_path"))?;
        node(parent, true)?;
        match dir_new(root) {
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                return Err(err("store_exists"))
            }
            other => io(other)?,
        }
        let lock = Self::lock(root, true)?;
        io(dir_new(&root.join("backups")))?;
        let gens = root.join("generations");
        io(dir_new(&gens))?;
        let owner = random_id()?;
        let active = new_generation()?;
        let path = gens.join(&active);
        let engine = Engine::create_new(&path)?;
        engine.connection.execute(
            "INSERT INTO _engine_meta(key,value) VALUES('profile_owner',?1)",
            [&owner],
        )?;
        binding(&engine.connection, &owner)?;
        sync_dir(&gens)?;
        let catalog = root.join("catalog.sqlite");
        io(File::create_new(&catalog))?;
        let mut cat = connection(&catalog, true)?;
        cat.execute_batch("PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA;")?;
        let tx = cat.transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.pragma_update(None, "application_id", CATALOG_ID)?;
        tx.pragma_update(None, "user_version", 1)?;
        tx.execute_batch(PROFILE_SQL)?;
        tx.execute_batch(HISTORY_SQL)?;
        tx.execute(
            "INSERT INTO profile VALUES(1,?1,?2)",
            params![owner, active],
        )?;
        tx.execute("INSERT INTO activations(generation,reason,activated_utc) VALUES(?1,'initialize',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",[&active])?;
        tx.commit()?;
        sync_dir(root)?;
        sync_dir(parent)?;
        Ok((
            Self {
                root: root.into(),
                cat,
                owner,
                active,
                uncertain: false,
                _lock: lock,
            },
            engine,
        ))
    }
    fn existing(root: &Path) -> Result<Self, Fault> {
        if fs::symlink_metadata(root).is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound) {
            return Err(err("store_missing"));
        }
        node(root, true)?;
        let lock = Self::lock(root, false)?;
        node(&root.join("generations"), true)?;
        let cat = connection(&root.join("catalog.sqlite"), true)?;
        let pragma =
            |p: &str| -> Result<i64, Fault> { Ok(cat.pragma_query_value(None, p, |r| r.get(0))?) };
        if pragma("application_id")? != CATALOG_ID || pragma("user_version")? != 1 {
            return Err(err("catalog_invalid"));
        }
        let actual = cat
            .prepare("SELECT sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY name")?
            .query_map([], |r| r.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        if actual != [HISTORY_SQL, PROFILE_SQL] {
            return Err(err("catalog_invalid"));
        }
        let health: Vec<String> = cat
            .prepare("PRAGMA integrity_check")?
            .query_map([], |r| r.get(0))?
            .collect::<Result<_, _>>()?;
        let journal: String = cat.pragma_query_value(None, "journal_mode", |r| r.get(0))?;
        if health != ["ok"] || journal != "delete" {
            return Err(err("catalog_invalid"));
        }
        cat.execute_batch("PRAGMA synchronous=EXTRA;")?;
        let (owner, active): (String, String) = cat.query_row(
            "SELECT owner,active FROM profile WHERE singleton=1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let last: String = cat.query_row(
            "SELECT generation FROM activations ORDER BY seq DESC LIMIT 1",
            [],
            |r| r.get(0),
        )?;
        if !is_id(&owner) || !valid_generation(&active) || active != last {
            return Err(err("catalog_invalid"));
        }
        Ok(Self {
            root: root.into(),
            cat,
            owner,
            active,
            uncertain: false,
            _lock: lock,
        })
    }
    fn gen(&self, id: &str) -> PathBuf {
        self.root.join("generations").join(id)
    }
    fn probe(&self) -> Result<i64, Fault> {
        let path = self.gen(&self.active);
        if fs::symlink_metadata(&path).is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound) {
            return Err(err("active_unavailable"));
        }
        let c = connection(&path, false).map_err(active_error)?;
        let v = database::inspect(&c).map_err(active_error)?;
        binding(&c, &self.owner).map_err(active_error)?;
        database::check_integrity(&c).map_err(active_error)?;
        Ok(v)
    }
    fn activate(&mut self, next: &str, reason: &str, id: &str) -> Result<(), Fault> {
        if self.uncertain {
            return Err(err("restart_required"));
        }
        let tx = self
            .cat
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        if tx.execute(
            "UPDATE profile SET active=?1 WHERE singleton=1 AND active=?2 AND owner=?3",
            params![next, self.active, self.owner],
        )? != 1
        {
            return Err(err("catalog_invalid"));
        }
        tx.execute("INSERT INTO activations(generation,previous,reason,backup_id,activated_utc) VALUES(?1,?2,?3,?4,strftime('%Y-%m-%dT%H:%M:%fZ','now'))", params![next,self.active,reason,id])?;
        #[cfg(test)]
        interrupt_test("before-commit");
        if tx.commit().is_err() {
            self.uncertain = true;
            return Err(err("restart_required"));
        }
        #[cfg(test)]
        interrupt_test("after-commit");
        self.active = next.to_owned();
        Ok(())
    }
    fn stage(&self, id: &str) -> Result<(String, Engine), Fault> {
        let next = new_generation()?;
        let path = self.gen(&next);
        backup::restore_into(&self.root, &self.owner, id, &path)?;
        let v = {
            let c = connection(&path, false)?;
            let v = database::inspect(&c)?;
            binding(&c, &self.owner)?;
            v
        };
        // v1 only reaches here from a published, independently verified immutable backup.
        if v == 1 {
            Engine::upgrade_v1(&path)?;
        }
        let engine = Engine::open_existing(&path)?;
        database::check_integrity(&engine.connection)?;
        binding(&engine.connection, &self.owner)?;
        sync_dir(&self.root.join("generations"))?;
        Ok((next, engine))
    }
    fn load(&mut self) -> Result<Engine, Fault> {
        let v = self.probe()?;
        let path = self.gen(&self.active);
        if v != 1 {
            return Engine::open_existing(&path).map_err(active_error);
        }
        // Block concurrent SQLite writers as well as cooperative instances, but snapshot on
        // a distinct read connection (SQLite online backup cannot run on its own write txn).
        let mut fence = connection(&path, true)?;
        let _guard = fence.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let c = connection(&path, false)?;
        binding(&c, &self.owner)?;
        let b = backup::create(&self.root, &c, &self.owner, "pre-migration")?;
        let (next, engine) = self.stage(&b.id)?;
        self.activate(&next, "migration", &b.id)?;
        Ok(engine)
    }
}

pub struct Store {
    live: Engine,
    profile: Profile,
}
impl Store {
    pub fn open(root: &Path, mode: OpenMode) -> Result<Self, Fault> {
        let (profile, live) = match mode {
            OpenMode::Create => Profile::create(root)?,
            OpenMode::Existing => {
                let mut p = Profile::existing(root)?;
                let e = p.load()?;
                (p, e)
            }
        };
        Ok(Self { live, profile })
    }
    pub fn engine(&mut self) -> Result<&mut Engine, Fault> {
        if self.profile.uncertain {
            Err(err("restart_required"))
        } else {
            Ok(&mut self.live)
        }
    }
    pub fn backup(&mut self) -> Result<BackupInfo, Fault> {
        self.engine()?;
        backup::create(
            &self.profile.root,
            &self.live.connection,
            &self.profile.owner,
            "manual",
        )
    }
    pub fn list(&self) -> Result<Vec<BackupInfo>, Fault> {
        backup::list(&self.profile.root, &self.profile.owner)
    }
    pub fn restore(&mut self, id: &str) -> Result<(), Fault> {
        self.engine()?;
        let (next, new_engine) = self.profile.stage(id)?;
        // Before discarding any *view*, preserve an independently usable copy of the old state.
        let mut fence = connection(&self.profile.gen(&self.profile.active), true)?;
        let guard = fence.transaction_with_behavior(TransactionBehavior::Immediate)?;
        backup::create(
            &self.profile.root,
            &self.live.connection,
            &self.profile.owner,
            "pre-restore",
        )?;
        self.profile.activate(&next, "restore", id)?;
        self.live = new_engine;
        drop(guard);
        Ok(())
    }
    /// Available only with an intact known catalog and an unreadable/missing active database.
    pub fn recovery_list(root: &Path) -> Result<Vec<BackupInfo>, Fault> {
        let p = Profile::existing(root)?;
        match p.probe() {
            Err(e) if e.code == "active_unavailable" => backup::list(&p.root, &p.owner),
            Err(e) => Err(e),
            Ok(_) => Err(err("recovery_not_needed")),
        }
    }
    /// Never opens the damaged generation for writing. A deliberate operator choice is required.
    pub fn recover(root: &Path, id: &str) -> Result<Self, Fault> {
        let mut p = Profile::existing(root)?;
        match p.probe() {
            Err(e) if e.code == "active_unavailable" => (),
            Err(e) => return Err(e),
            Ok(_) => return Err(err("recovery_not_needed")),
        }
        let (next, live) = p.stage(id)?;
        p.activate(&next, "explicit-recovery", id)?;
        Ok(Self { profile: p, live })
    }
}

// The production library contains no environment-controlled interruption points.
#[cfg(test)]
pub(crate) fn interrupt_test(point: &str) {
    if std::env::var("ELAHMED_UNIT_CHILD_BOUNDARY").as_deref() == Ok(point) {
        std::process::exit(73); // no Rust destructors: OS closes the handles
    }
}

#[cfg(test)]
mod durability_tests {
    use super::*;
    use crate::Command;
    #[test]
    fn abrupt_exit_on_both_sides_of_restore_commit() {
        const NAME: &str =
            "lifecycle::durability_tests::abrupt_exit_on_both_sides_of_restore_commit";
        if let Some(root) = std::env::var_os("ELAHMED_UNIT_CHILD_ROOT") {
            let mut store = Store::open(Path::new(&root), OpenMode::Existing).unwrap();
            store
                .restore(&std::env::var("ELAHMED_UNIT_CHILD_BACKUP").unwrap())
                .unwrap();
            panic!("test child missed interruption point");
        }
        for (point, expected) in [("before-commit", 1), ("after-commit", 0)] {
            let root =
                std::env::temp_dir().join(format!("elahmed-m2-crash-{}", random_id().unwrap()));
            let mut store = Store::open(&root, OpenMode::Create).unwrap();
            let b = store.backup().unwrap();
            store.engine().unwrap().execute(purchase()).unwrap();
            drop(store);
            let output = std::process::Command::new(std::env::current_exe().unwrap())
                .args(["--exact", NAME, "--nocapture"])
                .env("ELAHMED_UNIT_CHILD_ROOT", &root)
                .env("ELAHMED_UNIT_CHILD_BACKUP", &b.id)
                .env("ELAHMED_UNIT_CHILD_BOUNDARY", point)
                .output()
                .unwrap();
            assert_eq!(
                output.status.code(),
                Some(73),
                "{}",
                String::from_utf8_lossy(&output.stderr)
            );
            let mut store = Store::open(&root, OpenMode::Existing).unwrap();
            let snapshot = store.engine().unwrap().snapshot().unwrap();
            assert_eq!(snapshot.available, expected);
            assert_eq!(snapshot.purchases, expected);
            assert_eq!(snapshot.payable, expected * 85000);
            // Both the pre-restore state and the originally selected backup remain accessible.
            assert_eq!(store.list().unwrap().len(), 2);
            drop(store);
            fs::remove_dir_all(root).unwrap();
        }
    }
    #[test]
    fn interrupted_first_initialization_never_publishes_half_a_store() {
        const NAME:&str="lifecycle::durability_tests::interrupted_first_initialization_never_publishes_half_a_store";
        if let Some(root) = std::env::var_os("ELAHMED_UNIT_CREATE_ROOT") {
            let _ = Store::open(Path::new(&root), OpenMode::Create).unwrap();
            panic!("interruption point missed");
        }
        for point in ["before-initialize-publish", "after-initialize-publish"] {
            let parent =
                std::env::temp_dir().join(format!("elahmed-m2-init-{}", random_id().unwrap()));
            fs::create_dir(&parent).unwrap();
            let root = parent.join("owned");
            let output = std::process::Command::new(std::env::current_exe().unwrap())
                .args(["--exact", NAME, "--nocapture"])
                .env("ELAHMED_UNIT_CREATE_ROOT", &root)
                .env("ELAHMED_UNIT_CHILD_BOUNDARY", point)
                .output()
                .unwrap();
            assert_eq!(
                output.status.code(),
                Some(73),
                "{}",
                String::from_utf8_lossy(&output.stderr)
            );
            if point == "before-initialize-publish" {
                assert!(!root.exists());
                assert_eq!(
                    Store::open(&root, OpenMode::Existing).err().unwrap().code,
                    "store_missing"
                );
                assert_eq!(fs::read_dir(&parent).unwrap().count(), 1);
                drop(Store::open(&root, OpenMode::Create).unwrap());
            } else {
                assert_eq!(
                    Store::open(&root, OpenMode::Create).err().unwrap().code,
                    "store_exists"
                );
            }
            let mut s = Store::open(&root, OpenMode::Existing).unwrap();
            assert_eq!(s.engine().unwrap().snapshot().unwrap().sales, 0);
            drop(s);
            fs::remove_dir_all(parent).unwrap();
        }
    }
    #[test]
    fn killed_backup_between_payload_and_manifest_keeps_ledger_and_prior_backup() {
        const NAME:&str="lifecycle::durability_tests::killed_backup_between_payload_and_manifest_keeps_ledger_and_prior_backup";
        if let Some(root) = std::env::var_os("ELAHMED_UNIT_BACKUP_ROOT") {
            let mut store = Store::open(Path::new(&root), OpenMode::Existing).unwrap();
            store.backup().unwrap();
            panic!("interruption point missed");
        }
        let root =
            std::env::temp_dir().join(format!("elahmed-m2-midbackup-{}", random_id().unwrap()));
        let mut store = Store::open(&root, OpenMode::Create).unwrap();
        store.engine().unwrap().execute(purchase()).unwrap();
        let previous = store.backup().unwrap();
        let expected = store.engine().unwrap().snapshot().unwrap();
        let active = store.profile.active.clone();
        drop(store);
        let output = std::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", NAME, "--nocapture"])
            .env("ELAHMED_UNIT_BACKUP_ROOT", &root)
            .env("ELAHMED_UNIT_CHILD_BOUNDARY", "backup-payload-only")
            .output()
            .unwrap();
        assert_eq!(
            output.status.code(),
            Some(73),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        let mut store = Store::open(&root, OpenMode::Existing).unwrap();
        assert_eq!(store.profile.active, active);
        assert_eq!(store.engine().unwrap().snapshot().unwrap(), expected);
        assert_eq!(store.list().unwrap(), vec![previous.clone()]);
        let db_count = fs::read_dir(root.join("backups"))
            .unwrap()
            .filter_map(Result::ok)
            .filter(|e| e.path().extension().is_some_and(|x| x == "sqlite"))
            .count();
        assert_eq!(db_count, 2);
        let retry = store.backup().unwrap();
        assert_ne!(retry.id, previous.id);
        store.restore(&previous.id).unwrap();
        assert_eq!(store.engine().unwrap().snapshot().unwrap(), expected);
        drop(store);
        fs::remove_dir_all(root).unwrap();
    }
    fn purchase() -> Command {
        Command::Purchase {
            op_id: "p-m2".into(),
            supplier: "fixture".into(),
            sku: "phone".into(),
            imeis: vec!["490154203237518".into()],
            unit_cost: 85000,
        }
    }
    #[test]
    fn managed_v1_migrates_only_after_verified_backup_and_preserves_original() {
        let root =
            std::env::temp_dir().join(format!("elahmed-m2-migrate-{}", random_id().unwrap()));
        let store = Store::open(&root, OpenMode::Create).unwrap();
        let owner = store.profile.owner.clone();
        let old = new_generation().unwrap();
        let path = store.profile.gen(&old);
        // Build a separate synthetic, owned v1 generation directly from the historical SQL.
        let c = Connection::open(&path).unwrap();
        c.execute_batch("CREATE TABLE _engine_meta(\n             key TEXT PRIMARY KEY NOT NULL,\n             value TEXT NOT NULL\n         ) STRICT; INSERT INTO _engine_meta VALUES('identity','elahmed-engine'),('schema_version','1');").unwrap();
        c.execute_batch(include_str!("../migrations/0001_initial.sql"))
            .unwrap();
        c.execute(
            "INSERT INTO _engine_meta VALUES('profile_owner',?1)",
            [owner],
        )
        .unwrap();
        let mut e = Engine { connection: c };
        e.execute(purchase()).unwrap();
        let expected = e.snapshot().unwrap();
        drop(e);
        store
            .profile
            .cat
            .execute("UPDATE profile SET active=?1 WHERE singleton=1", [&old])
            .unwrap();
        store.profile.cat.execute("INSERT INTO activations(generation,reason,activated_utc) VALUES(?1,'fixture','2000-01-01T00:00:00Z')",[&old]).unwrap();
        drop(store);
        let original = fs::read(&path).unwrap();
        // Occupy the backup directory with a harmless sentinel. Migration must not proceed.
        let backups = root.join("backups");
        if backups.is_dir() {
            fs::rename(&backups, root.join("empty-backup-area")).unwrap();
        }
        fs::write(&backups, b"test obstacle").unwrap();
        assert!(Store::open(&root, OpenMode::Existing).is_err());
        assert_eq!(Profile::existing(&root).unwrap().active, old);
        assert_eq!(fs::read(&path).unwrap(), original);
        fs::rename(&backups, root.join("test-obstacle-retained")).unwrap();
        let mut upgraded = Store::open(&root, OpenMode::Existing).unwrap();
        assert_ne!(upgraded.profile.active, old);
        assert_eq!(fs::read(&path).unwrap(), original);
        assert_eq!(upgraded.engine().unwrap().snapshot().unwrap(), expected);
        let items = upgraded.list().unwrap();
        assert_eq!(items.len(), 1);
        let backup = serde_json::to_value(&items[0]).unwrap();
        assert_eq!(backup["reason"], "pre-migration");
        let old_backup = root.join("verify-old.sqlite");
        backup::restore_into(&root, &upgraded.profile.owner, &items[0].id, &old_backup).unwrap();
        let check = connection(&old_backup, false).unwrap();
        assert_eq!(database::inspect(&check).unwrap(), 1);
        drop(check);
        drop(upgraded);
        let mut reopened = Store::open(&root, OpenMode::Existing).unwrap();
        assert_eq!(reopened.list().unwrap().len(), 1);
        assert_eq!(reopened.engine().unwrap().snapshot().unwrap(), expected);
        drop(reopened);
        fs::remove_dir_all(root).unwrap();
    }
}
