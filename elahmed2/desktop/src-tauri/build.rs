fn main() {
    let commands =
        tauri_build::AppManifest::new().commands(&["execute", "snapshot", "customer_balance"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("build Tauri app permissions and assets");
}
