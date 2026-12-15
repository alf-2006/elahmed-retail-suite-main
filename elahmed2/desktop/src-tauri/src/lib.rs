use elahmed_engine::{Command, Engine, Fault as EngineFault, Receipt, Snapshot};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Manager, State, WebviewWindow};

const MAIN_WINDOW_LABEL: &str = "main";

/// Errors crossing the native boundary are deliberately limited to a stable,
/// structured code/message pair. The renderer never receives a database path
/// or an opaque Rust error payload.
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

struct DisposableDirectory {
    path: PathBuf,
}

impl Drop for DisposableDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

struct AppState {
    engine: Mutex<Engine>,
    // Keeping this guard in state makes the database lifetime explicit and
    // removes the entire per-launch sandbox when the native process exits.
    _sandbox: DisposableDirectory,
}

fn new_sandbox() -> Result<DisposableDirectory, ApiFault> {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| ApiFault::new("sandbox", error.to_string()))?
        .as_nanos();
    let path = std::env::temp_dir().join(format!(
        "elahmed-desktop-{}-{}",
        std::process::id(),
        timestamp
    ));
    let mut builder = fs::DirBuilder::new();
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder
        .create(&path)
        .map_err(|error| ApiFault::new("sandbox", error.to_string()))?;
    Ok(DisposableDirectory { path })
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
    if window.label() == MAIN_WINDOW_LABEL && window.url().is_ok_and(|url| local_origin(&url)) {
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
    let mut engine = state
        .engine
        .lock()
        .map_err(|_| ApiFault::new("state", "native engine state is unavailable"))?;
    operation(&mut engine).map_err(ApiFault::from)
}

#[tauri::command]
fn execute(
    window: WebviewWindow,
    state: State<'_, AppState>,
    req: Command,
) -> Result<Receipt, ApiFault> {
    ensure_main_window(&window)?;
    with_engine(&state, |engine| engine.execute(req))
}

#[tauri::command]
fn snapshot(window: WebviewWindow, state: State<'_, AppState>) -> Result<Snapshot, ApiFault> {
    ensure_main_window(&window)?;
    let engine = state
        .engine
        .lock()
        .map_err(|_| ApiFault::new("state", "native engine state is unavailable"))?;
    engine.snapshot().map_err(ApiFault::from)
}

#[tauri::command]
fn customer_balance(
    window: WebviewWindow,
    state: State<'_, AppState>,
    customer: String,
) -> Result<i64, ApiFault> {
    ensure_main_window(&window)?;
    let engine = state
        .engine
        .lock()
        .map_err(|_| ApiFault::new("state", "native engine state is unavailable"))?;
    engine.customer_balance(&customer).map_err(ApiFault::from)
}

fn initialize_state() -> Result<AppState, ApiFault> {
    let sandbox = new_sandbox()?;
    let database_path = sandbox.path.join("ledger.sqlite");
    let engine = Engine::open(Path::new(&database_path)).map_err(ApiFault::from)?;
    Ok(AppState {
        engine: Mutex::new(engine),
        _sandbox: sandbox,
    })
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
            let state = initialize_state().map_err(|error| {
                std::io::Error::other(format!("{}: {}", error.code, error.message))
            })?;
            app.manage(state);

            // The configured window is intentionally the only application
            // surface. The title is also the visible UI marker that a fresh
            // disposable database is created for every new app launch.
            if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
                window.set_title("El-Ahmed Desktop — Disposable sandbox (new data each launch)")?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            execute,
            snapshot,
            customer_balance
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
