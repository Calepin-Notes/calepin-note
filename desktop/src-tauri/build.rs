fn main() {
    // Declaring the app's own commands makes them go through the
    // capabilities like plugin commands: `allow-set-tray-locale` is granted
    // to the main window in scripts/tauri_config.mjs.
    let attributes = tauri_build::Attributes::new()
        .app_manifest(tauri_build::AppManifest::new().commands(&["set_tray_locale"]));
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
