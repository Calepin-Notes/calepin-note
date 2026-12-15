mod labels;
mod note_window;
#[cfg(desktop)]
mod shortcuts;
mod tray;

use std::sync::atomic::{AtomicBool, Ordering};

#[cfg(target_os = "macos")]
use tauri::RunEvent;
use tauri::{Manager, WindowEvent};

/// Whether the tray icon exists: without it, closing the window must quit,
/// or the app would run with no way back to it.
static HAS_TRAY: AtomicBool = AtomicBool::new(false);

/// The web SPA in a native window, with an icon in the system tray and
/// system-wide shortcuts (registered natively, none granted to the webview);
/// a note may open in a window of its own (`note_window`).
/// Everything the webview may ask of the native side is listed in the
/// capability of the generated configuration (see `scripts/tauri_config.mjs`):
/// HTTP requests to the server, opening links in the system browser and
/// the language of the tray menu and opening a note window.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // First plugin, as its docs require: a second launch (the window may be
    // hidden behind the tray icon, or there may be no tray icon to click)
    // brings this instance's window back and exits.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        tray::show_window(app);
    }));
    let app = builder
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            tray::set_tray_locale,
            note_window::open_note_window
        ])
        .setup(|app| {
            match tray::create(app.handle()) {
                Ok(_) => HAS_TRAY.store(true, Ordering::Relaxed),
                Err(error) => eprintln!("no tray icon, closing the window quits: {error}"),
            }
            // After the tray: its menu shows the shortcuts that work.
            #[cfg(desktop)]
            shortcuts::register(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            // A note window closes for good, like any window: the app and
            // the main window stay as they are.
            if window.label() != tray::MAIN_WINDOW {
                return;
            }
            match event {
                // Closing the window keeps the app running behind its tray icon.
                WindowEvent::CloseRequested { api, .. } if HAS_TRAY.load(Ordering::Relaxed) => {
                    api.prevent_close();
                    tray::hide_window(window.app_handle());
                }
                // Shown, hidden or minimized by the system (Cmd+H, taskbar…);
                // the item's text only changes when the action does.
                WindowEvent::Focused(_) | WindowEvent::Resized(_) => {
                    tray::refresh_toggle(window.app_handle());
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building the application");

    app.run(|app, event| {
        // macOS: a click on the Dock icon brings the hidden window back.
        #[cfg(target_os = "macos")]
        if let RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } = event
        {
            tray::show_window(app);
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app, event);
    });
}
