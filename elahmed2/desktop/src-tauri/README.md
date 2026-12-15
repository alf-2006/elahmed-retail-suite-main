# El-Ahmed native desktop shell

This directory contains the Tauri 2 native shell for the Rust-first desktop
application. The frontend is loaded from `../dist` (or the configured local Vite
dev URL), while all domain state crosses the typed commands in `src/lib.rs`.

## Data lifecycle

Every **new app launch** creates a new directory under the operating system
 temporary directory and opens `ledger.sqlite` inside it. The guard attempts cleanup on a normal exit; an abrupt stop can leave the disposable directory behind. The main window title visibly says
`Disposable sandbox (new data each launch)` so this behavior is not mistaken
for durable user storage. The native shell never accepts a database path,
legacy path, SQL string, or arbitrary file operation from the renderer.

## Native API

Only the local `main` window can invoke these commands:

- `execute({ req: Command }) -> Receipt | { code, message }`
- `snapshot() -> Snapshot | { code, message }`
- `customer_balance({ customer }) -> integer | { code, message }`

The local capability grants only the three named application commands; no filesystem, shell, SQL, or legacy
permissions are exposed. The CSP and app configuration keep the renderer on
its packaged/local surface. `custom-protocol` is available for release builds.

## Smoke testing

Build from the Rust workspace with the parent-selected command:

```sh
cargo build -p elahmed-desktop --features custom-protocol
```

For end-to-end native coverage, launch the Tauri app with the built frontend
and drive the actual WebKit window through `tauri-driver`/WebKitWebDriver.
Do not substitute a simulated browser run. The current Linux environment is
the exercised target; Windows NSIS/offline-WebView2 configuration is present
but Windows packaging is not exercised here.
