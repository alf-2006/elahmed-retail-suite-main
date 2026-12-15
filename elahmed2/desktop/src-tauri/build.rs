fn main() {
    let commands = tauri_build::AppManifest::new().commands(&[
        "storage_status",
        "storage_retry",
        "execute",
        "snapshot",
        "customer_balance",
        "create_backup",
        "list_backups",
        "restore_backup",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("build Tauri app permissions and assets");
}
