use elahmed_engine::{
    lifecycle::{BackupInfo, OpenMode, Store},
    Command, Engine, Fault as EngineFault, Receipt, Snapshot,
};
use serde::Serialize;
use std::fs;
#[cfg(windows)]
use std::path::{Component, Prefix};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Manager, State, WebviewWindow};

const MAIN_WINDOW_LABEL: &str = "main";
const TITLE: &str = "El-Ahmed Desktop — Disposable sandbox (new data each launch)";

#[derive(Debug, Serialize)]
pub struct ApiFault {
    pub code: String,
    pub message: String,
}

impl ApiFault {
    fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
}

impl From<EngineFault> for ApiFault {
    fn from(error: EngineFault) -> Self {
        Self {
            message: if error.code == "database" {
                "The database operation could not be completed.".into()
            } else {
                error.message
            },
            code: error.code,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct StorageStatus {
    mode: String,
    ready: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
    initialized: bool,
    busy: bool,
}

impl StorageStatus {
    fn ready(mode: &str) -> Self {
        Self {
            mode: mode.into(),
            ready: true,
            code: None,
            message: None,
            initialized: true,
            busy: false,
        }
    }

    fn blocked(mode: &str, error: &ApiFault) -> Self {
        Self {
            mode: mode.into(),
            ready: false,
            code: Some(error.code.clone()),
            message: Some(error.message.clone()),
            initialized: false,
            busy: false,
        }
    }
}

#[derive(Clone, Debug)]
struct StorageConfig {
    mode: String,
    root: PathBuf,
    create: bool,
    persistent: bool,
}

struct AppState {
    store: Mutex<Option<Store>>,
    status: Mutex<StorageStatus>,
    config: StorageConfig,
    busy: AtomicBool,
}

struct BusyGuard<'a>(&'a AtomicBool);

impl<'a> BusyGuard<'a> {
    fn acquire(flag: &'a AtomicBool) -> Result<Self, ApiFault> {
        flag.compare_exchange(false, true, Ordering::Acquire, Ordering::Relaxed)
            .map(|_| Self(flag))
            .map_err(|_| {
                ApiFault::new("storage_busy", "a storage operation is already in progress")
            })
    }
}

impl Drop for BusyGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

fn cli_value(name: &str) -> Option<String> {
    let prefix = format!("{name}=");
    std::env::args()
        .skip(1)
        .find_map(|arg| arg.strip_prefix(&prefix).map(str::to_owned))
}

fn cli_mode() -> Result<String, ApiFault> {
    let mut values = Vec::new();
    for arg in std::env::args().skip(1) {
        if let Some(value) = arg.strip_prefix("--db-mode=") {
            values.push(value.to_owned());
        } else if arg == "--db-mode" {
            return Err(ApiFault::new(
                "invalid_db_mode",
                "--db-mode must be provided once as --db-mode=test, development, or production",
            ));
        }
    }
    match values.as_slice() {
        [] => Ok("test".into()),
        [value] => Ok(value.clone()),
        _ => Err(ApiFault::new(
            "invalid_db_mode",
            "--db-mode may be provided only once",
        )),
    }
}

fn has_flag(name: &str) -> Result<bool, ApiFault> {
    let count = std::env::args().skip(1).filter(|arg| arg == name).count();
    if count > 1 {
        return Err(ApiFault::new(
            "invalid_cli",
            format!("{name} may be provided only once"),
        ));
    }
    Ok(count == 1)
}

fn unique_test_root() -> Result<PathBuf, ApiFault> {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| ApiFault::new("storage_path", error.to_string()))?
        .as_nanos();
    Ok(std::env::temp_dir().join(format!(
        "elahmed-desktop-test-{}-{timestamp}",
        std::process::id()
    )))
}

fn path_has_reparse_or_symlink(path: &Path) -> bool {
    let mut current = PathBuf::new();
    for component in path.components() {
        current.push(component);
        match fs::symlink_metadata(&current) {
            Ok(metadata) => {
                if metadata.file_type().is_symlink() {
                    return true;
                }
                #[cfg(windows)]
                {
                    use std::os::windows::fs::MetadataExt;
                    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
                    if metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
                        return true;
                    }
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(_) => return true,
        }
    }
    false
}

fn is_windows_network_path(path: &Path) -> bool {
    #[cfg(windows)]
    {
        matches!(path.components().next(), Some(Component::Prefix(prefix)) if matches!(prefix.kind(), Prefix::UNC(..) | Prefix::VerbatimUNC(..)))
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        false
    }
}

fn nearest_existing(path: &Path) -> Option<PathBuf> {
    let mut current = path.to_owned();
    loop {
        if current.exists() {
            return Some(current);
        }
        if !current.pop() {
            return None;
        }
    }
}

fn is_under(path: &Path, parent: &Path) -> bool {
    let Some(path) = nearest_existing(path).and_then(|p| fs::canonicalize(p).ok()) else {
        return false;
    };
    let Some(parent) = nearest_existing(parent).and_then(|p| fs::canonicalize(p).ok()) else {
        return false;
    };
    path.starts_with(parent)
}

fn validate_persistent_root(root: &Path, app: &tauri::AppHandle) -> Result<(), ApiFault> {
    let temp = std::env::temp_dir();
    if is_under(root, &temp) {
        return Err(ApiFault::new(
            "storage_path_unsafe",
            "persistent storage cannot be located under a temporary directory",
        ));
    }
    if is_windows_network_path(root) || path_has_reparse_or_symlink(root) {
        return Err(ApiFault::new(
            "storage_path_unsafe",
            "persistent storage cannot use a network or reparse-point path",
        ));
    }
    #[cfg(windows)]
    {
        if let Ok(roaming) = app.path().app_data_dir() {
            if is_under(root, &roaming) {
                return Err(ApiFault::new(
                    "storage_path_unsafe",
                    "persistent storage cannot use roaming application data",
                ));
            }
        }
    }
    #[cfg(not(windows))]
    let _ = app;
    Ok(())
}

fn parse_config(app: &tauri::AppHandle) -> Result<StorageConfig, ApiFault> {
    let mode = cli_mode()?;
    if mode == "production" && !cfg!(feature = "custom-protocol") {
        return Err(ApiFault::new(
            "packaged_only",
            "production storage requires the packaged application",
        ));
    }
    let create = has_flag("--initialize-store")?;
    match mode.as_str() {
        "test" => Ok(StorageConfig {
            mode,
            root: unique_test_root()?,
            create: true,
            persistent: false,
        }),
        "development" | "production" => {
            let local = app
                .path()
                .app_local_data_dir()
                .map_err(|error| ApiFault::new("storage_path", error.to_string()))?;
            let root = local.join(&mode);
            validate_persistent_root(&root, app)?;
            if create {
                if let Some(parent) = root.parent() {
                    fs::create_dir_all(parent)
                        .map_err(|error| ApiFault::new("storage_path", error.to_string()))?;
                }
            }
            Ok(StorageConfig {
                mode,
                root,
                create,
                persistent: true,
            })
        }
        other => Err(ApiFault::new(
            "invalid_db_mode",
            format!("unsupported --db-mode={other}; use test, development, or production"),
        )),
    }
}

fn open_store(config: &StorageConfig) -> Result<Store, ApiFault> {
    let mode = if config.create {
        OpenMode::Create
    } else {
        OpenMode::Existing
    };
    Store::open(&config.root, mode).map_err(ApiFault::from)
}

fn install_ready(state: &AppState, store: Store) -> Result<(), ApiFault> {
    *state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage state is unavailable"))? = Some(store);
    let mut status = state
        .status
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage status is unavailable"))?;
    *status = StorageStatus::ready(&state.config.mode);
    Ok(())
}

fn blocked_fault(state: &AppState) -> ApiFault {
    state
        .status
        .lock()
        .ok()
        .and_then(|status| {
            status
                .code
                .as_ref()
                .zip(status.message.as_ref())
                .map(|(code, message)| ApiFault::new(code.clone(), message.clone()))
        })
        .unwrap_or_else(|| ApiFault::new("storage_not_ready", "native storage is not ready"))
}

fn local_origin(url: &tauri::Url) -> bool {
    let packaged =
        (url.scheme() == "tauri" && url.host_str() == Some("localhost") && url.port().is_none())
            || (matches!(url.scheme(), "https" | "http")
                && url.host_str() == Some("tauri.localhost")
                && url.port().is_none());
    let development = cfg!(all(debug_assertions, not(feature = "custom-protocol")))
        && url.scheme() == "http"
        && url.host_str() == Some("localhost")
        && url.port() == Some(1420);
    packaged || development
}

fn ensure_main_window(window: &WebviewWindow) -> Result<(), ApiFault> {
    let url = window.url().map_err(|_| {
        ApiFault::new(
            "forbidden_window",
            "native commands are available only to the local main window",
        )
    })?;
    if window.label() == MAIN_WINDOW_LABEL && local_origin(&url) {
        Ok(())
    } else {
        Err(ApiFault::new(
            "forbidden_window",
            "native commands are available only to the local main window",
        ))
    }
}

fn with_engine<T>(
    state: &State<'_, AppState>,
    operation: impl FnOnce(&mut Engine) -> Result<T, EngineFault>,
) -> Result<T, ApiFault> {
    if state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage state is unavailable"))?
        .is_none()
    {
        return Err(blocked_fault(state));
    }
    let mut store_guard = state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage state is unavailable"))?;
    let store = store_guard.as_mut().ok_or_else(|| blocked_fault(state))?;
    let engine = store.engine().map_err(ApiFault::from)?;
    operation(engine).map_err(ApiFault::from)
}

#[tauri::command]
fn storage_status(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<StorageStatus, ApiFault> {
    ensure_main_window(&window)?;
    let mut status = state
        .status
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage status is unavailable"))?
        .clone();
    status.busy = state.busy.load(Ordering::Acquire);
    Ok(status)
}

#[tauri::command]
fn storage_retry(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<StorageStatus, ApiFault> {
    ensure_main_window(&window)?;
    let _busy = BusyGuard::acquire(&state.busy)?;
    if !state.config.persistent && !state.config.create {
        return Err(blocked_fault(&state));
    }
    if state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "storage unavailable"))?
        .is_some()
    {
        drop(_busy);
        return storage_status(window, state);
    }
    let result = open_store(&state.config);
    drop(_busy);
    match result {
        Ok(store) => {
            install_ready(&state, store)?;
            storage_status(window, state)
        }
        Err(error) => {
            let mut status = state
                .status
                .lock()
                .map_err(|_| ApiFault::new("state", "native storage status is unavailable"))?;
            *status = StorageStatus::blocked(&state.config.mode, &error);
            Err(error)
        }
    }
}

#[tauri::command]
fn execute(
    window: WebviewWindow,
    state: State<'_, AppState>,
    req: Command,
) -> Result<Receipt, ApiFault> {
    ensure_main_window(&window)?;
    let _busy = BusyGuard::acquire(&state.busy)?;
    with_engine(&state, |engine| engine.execute(req))
}

#[tauri::command]
fn snapshot(window: WebviewWindow, state: State<'_, AppState>) -> Result<Snapshot, ApiFault> {
    ensure_main_window(&window)?;
    with_engine(&state, |engine| engine.snapshot())
}

#[tauri::command]
fn customer_balance(
    window: WebviewWindow,
    state: State<'_, AppState>,
    customer: String,
) -> Result<i64, ApiFault> {
    ensure_main_window(&window)?;
    with_engine(&state, |engine| engine.customer_balance(&customer))
}

#[tauri::command]
fn create_backup(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<BackupInfo, ApiFault> {
    ensure_main_window(&window)?;
    let _busy = BusyGuard::acquire(&state.busy)?;
    let mut guard = state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage state is unavailable"))?;
    let store = guard.as_mut().ok_or_else(|| blocked_fault(&state))?;
    store.backup().map_err(ApiFault::from)
}

#[tauri::command]
fn list_backups(
    window: WebviewWindow,
    state: State<'_, AppState>,
) -> Result<Vec<BackupInfo>, ApiFault> {
    ensure_main_window(&window)?;
    let blocked_active = state
        .status
        .lock()
        .ok()
        .and_then(|status| status.code.clone())
        == Some("active_unavailable".into());
    if blocked_active {
        return Store::recovery_list(&state.config.root).map_err(ApiFault::from);
    }
    let mut guard = state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage state is unavailable"))?;
    let store = guard.as_mut().ok_or_else(|| blocked_fault(&state))?;
    store.list().map_err(ApiFault::from)
}

#[tauri::command]
fn restore_backup(
    window: WebviewWindow,
    state: State<'_, AppState>,
    id: String,
) -> Result<StorageStatus, ApiFault> {
    ensure_main_window(&window)?;
    if id.trim().is_empty() {
        return Err(ApiFault::new(
            "invalid_backup_id",
            "a backup id is required",
        ));
    }
    let _busy = BusyGuard::acquire(&state.busy)?;
    let blocked_active = state
        .status
        .lock()
        .ok()
        .and_then(|status| status.code.clone())
        == Some("active_unavailable".into());
    if blocked_active {
        let store = Store::recover(&state.config.root, &id).map_err(ApiFault::from)?;
        install_ready(&state, store)?;
        drop(_busy);
        return storage_status(window, state);
    }
    let mut guard = state
        .store
        .lock()
        .map_err(|_| ApiFault::new("state", "native storage state is unavailable"))?;
    let store = guard.as_mut().ok_or_else(|| blocked_fault(&state))?;
    if let Err(fault) = store.restore(&id) {
        let error = ApiFault::from(fault);
        if error.code == "restart_required" {
            *state
                .status
                .lock()
                .map_err(|_| ApiFault::new("state", "storage unavailable"))? =
                StorageStatus::blocked(&state.config.mode, &error);
        }
        return Err(error);
    }
    drop(guard);
    drop(_busy);
    storage_status(window, state)
}

fn initialize_state(app: &tauri::AppHandle) -> AppState {
    let fallback_mode = cli_value("--db-mode").unwrap_or_else(|| "test".into());
    let (config, parse_error) = match parse_config(app) {
        Ok(config) => (config, None),
        Err(error) => (
            StorageConfig {
                mode: fallback_mode,
                root: PathBuf::new(),
                create: false,
                persistent: false,
            },
            Some(error),
        ),
    };
    let opened = parse_error.map_or_else(|| open_store(&config), Err);
    let status = match &opened {
        Ok(_) => StorageStatus::ready(&config.mode),
        Err(error) => StorageStatus::blocked(&config.mode, error),
    };
    AppState {
        store: Mutex::new(opened.ok()),
        status: Mutex::new(status),
        config,
        busy: AtomicBool::new(false),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri::plugin::Builder::<tauri::Wry, ()>::new("local-navigation")
                .on_navigation(|_, url| local_origin(url))
                .build(),
        )
        .setup(|app| {
            let state = initialize_state(app.handle());
            let title = match state.config.mode.as_str() {
                "production" => "الأحمد 2 — مخزن دائم (مسار الإنتاج)",
                "development" => "الأحمد 2 — مخزن تطوير مستقل",
                "test" => TITLE,
                _ => "الأحمد 2 — التخزين محجوب",
            };
            app.manage(state);
            if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                window.set_title(title)?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage_status,
            storage_retry,
            execute,
            snapshot,
            customer_balance,
            create_backup,
            list_backups,
            restore_backup
        ])
        .run(tauri::generate_context!())
        .expect("error while running El-Ahmed Desktop");
}

#[cfg(test)]
mod window_policy_tests {
    use super::local_origin;
    use tauri::Url;

    #[test]
    fn permits_only_the_local_app_origins() {
        for origin in [
            "tauri://localhost/index.html",
            "http://tauri.localhost/index.html",
            "https://tauri.localhost/index.html",
        ] {
            assert!(local_origin(&Url::parse(origin).unwrap()), "{origin}");
        }
        for origin in [
            "https://example.org/",
            "file:///tmp/receipt",
            "http://localhost:8080/",
        ] {
            assert!(!local_origin(&Url::parse(origin).unwrap()), "{origin}");
        }
        assert_eq!(
            local_origin(&Url::parse("http://localhost:1420/").unwrap()),
            cfg!(all(debug_assertions, not(feature = "custom-protocol")))
        );
    }
}
