mod assistant_keys;
#[cfg(desktop)]
mod deep_link;
#[cfg(target_os = "linux")]
mod file_drop;
mod keychain;
#[cfg(desktop)]
mod labels;
#[cfg(desktop)]
mod local_api;
#[cfg(desktop)]
mod note_window;
#[cfg(any(mobile, test))]
mod outbox_backup;
#[cfg(desktop)]
mod plugins;
mod provider_api;
mod server_api;
mod session_jar;
#[cfg(desktop)]
mod shortcuts;
#[cfg(desktop)]
mod tray;
#[cfg(desktop)]
mod updates;
#[cfg(desktop)]
mod user_files;

#[cfg(desktop)]
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::webview::PageLoadEvent;
use tauri::{Manager, RunEvent, WindowEvent};

/// Whether the tray icon exists: without it, closing the window must quit,
/// or the app would run with no way back to it.
#[cfg(desktop)]
static HAS_TRAY: AtomicBool = AtomicBool::new(false);

/// The web SPA in a native window, with an icon in the system tray and
/// system-wide shortcuts (registered natively, none granted to the webview);
/// a note may open in a window of its own (`note_window`).
/// Everything the webview may ask of the native side is listed in the
/// capability of the generated configuration (see `scripts/tauri_config.mjs`):
/// requests to the server (`server_api`), the local HTTP server for scripts
/// (`local_api`, main window only), opening links in the system browser and
/// the language of the tray menu, opening a note window and taking the note
/// a `calepin://note/<id>` link opened (`deep_link`), and the AI
/// assistant's provider keys in the keychain (`assistant_keys`) and its
/// calls to the provider (`provider_api`), and the user's own `init.js` and
/// `styles.css` (`user_files`, served through a scheme of the app's own) and
/// its local plugins (`plugins`, approved one by one), and, on Linux, the
/// files the user drops on a window (`file_drop`).
///
/// The phone app (SPEC §8.10 ter, issue #97) is the same crate without what
/// is `#[cfg(desktop)]`: it keeps the requests to the server and to the AI
/// provider, the keychain and the links opened in the browser. It adds a
/// copy of the changes not sent yet, in a file (`outbox_backup`).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // First plugin, as its docs require: a second launch (the window may be
    // hidden behind the tray icon, or there may be no tray icon to click)
    // brings this instance's window back and exits.
    // With its `deep-link` feature, a second launch's `calepin://` link
    // reaches the deep-link plugin (Windows, Linux) before this runs.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_window(app);
        }))
        .plugin(tauri_plugin_deep_link::init())
        // The user's `init.js` and `styles.css` (issue #209), read off the
        // webview's thread.
        .register_asynchronous_uri_scheme_protocol(
            user_files::SCHEME,
            |ctx, request, responder| {
                let app = ctx.app_handle().clone();
                std::thread::spawn(move || {
                    let gate = app.state::<plugins::Gate>();
                    let response = match user_files::dir(&app) {
                        Ok(dir) => user_files::respond(&dir, &gate, &request),
                        Err(error) => {
                            eprintln!("no folder for the user's files: {error}");
                            user_files::not_found()
                        }
                    };
                    responder.respond(response);
                });
            },
        );
    let app = builder
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            #[cfg(desktop)]
            tray::set_tray_locale,
            #[cfg(desktop)]
            note_window::open_note_window,
            #[cfg(desktop)]
            deep_link::take_deep_link_note,
            #[cfg(desktop)]
            updates::available_package,
            server_api::api_fetch,
            server_api::api_fetch_cancel,
            provider_api::assistant_fetch,
            provider_api::set_assistant_provider,
            #[cfg(desktop)]
            local_api::local_api_start,
            #[cfg(desktop)]
            local_api::local_api_stop,
            #[cfg(desktop)]
            local_api::local_api_respond,
            #[cfg(desktop)]
            local_api::local_api_token,
            #[cfg(desktop)]
            local_api::local_api_new_token,
            assistant_keys::assistant_keys_load,
            assistant_keys::assistant_keys_save,
            assistant_keys::assistant_keys_clear,
            #[cfg(mobile)]
            outbox_backup::outbox_backup_load,
            #[cfg(mobile)]
            outbox_backup::outbox_backup_save,
            #[cfg(mobile)]
            outbox_backup::outbox_backup_clear,
            #[cfg(mobile)]
            outbox_backup::outbox_backup_load_image,
            #[cfg(mobile)]
            outbox_backup::outbox_backup_save_image,
            #[cfg(mobile)]
            outbox_backup::outbox_backup_prune_images,
            #[cfg(desktop)]
            user_files::user_files_info,
            #[cfg(desktop)]
            user_files::user_files_open_dir,
            #[cfg(desktop)]
            plugins::plugins_list,
            #[cfg(desktop)]
            plugins::plugins_approve,
            #[cfg(desktop)]
            plugins::plugins_revoke,
            #[cfg(desktop)]
            plugins::plugins_open_dir,
            #[cfg(target_os = "linux")]
            file_drop::take_dropped_files,
            #[cfg(target_os = "linux")]
            file_drop::read_dropped_file
        ])
        // A page that reloads (or leaves) gives up its requests, the
        // real-time stream included: nothing would read their bodies.
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                if let Some(api) = webview.try_state::<server_api::ServerApi>() {
                    api.cancel_webview(webview.label());
                }
                // Its SPA declares the AI provider again (issue #205).
                if let Some(provider) = webview.try_state::<provider_api::ProviderBase>() {
                    provider.forget(webview.label());
                }
                #[cfg(target_os = "linux")]
                if let Some(dropped) = webview.try_state::<file_drop::DroppedFiles>() {
                    dropped.forget(webview.label());
                }
                // The main window answers the local server's requests: it
                // starts the server again once its SPA is mounted.
                #[cfg(desktop)]
                if webview.label() == tray::MAIN_WINDOW {
                    if let Some(local) = webview.try_state::<local_api::LocalApi>() {
                        local.stop();
                    }
                }
            }
        })
        .setup(|app| {
            // First: an update left by the last run starts the app again.
            #[cfg(desktop)]
            if let Err(error) = updates::start(app.handle()) {
                eprintln!("no automatic update: {error}");
            }
            // Earlier versions kept the session cookie in a plain file.
            #[cfg(desktop)]
            if let Ok(cache_dir) = app.path().app_cache_dir() {
                server_api::remove_legacy_cookie_file(&cache_dir);
            }
            app.manage(server_api(app.handle())?);
            #[cfg(desktop)]
            app.manage(local_api::LocalApi::new(keychain::system_store(
                &app.config().identifier,
                local_api::TOKEN_ACCOUNT,
            )));
            assistant_keys::manage(app.handle());
            #[cfg(mobile)]
            outbox_backup::manage(app.handle())?;
            app.manage(provider_api::ProviderBase::default());
            #[cfg(desktop)]
            app.manage(plugins::Gate::default());
            #[cfg(target_os = "linux")]
            {
                app.manage(file_drop::DroppedFiles::default());
                if let Some(window) = app.get_webview_window(tray::MAIN_WINDOW) {
                    file_drop::watch(&window);
                }
            }
            #[cfg(desktop)]
            match tray::create(app.handle()) {
                Ok(_) => HAS_TRAY.store(true, Ordering::Relaxed),
                Err(error) => eprintln!("no tray icon, closing the window quits: {error}"),
            }
            // After the tray: its menu shows the shortcuts that work.
            #[cfg(desktop)]
            shortcuts::register(app.handle());
            #[cfg(desktop)]
            listen_to_note_links(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // A closed window gives up its requests (note windows included),
            // its AI provider base (issue #205) and the files dropped on it.
            if let WindowEvent::Destroyed = event {
                if let Some(api) = window.try_state::<server_api::ServerApi>() {
                    api.cancel_webview(window.label());
                }
                if let Some(provider) = window.try_state::<provider_api::ProviderBase>() {
                    provider.forget(window.label());
                }
                #[cfg(target_os = "linux")]
                if let Some(dropped) = window.try_state::<file_drop::DroppedFiles>() {
                    dropped.forget(window.label());
                }
            }
            // A phone ends a suspended app without telling it: the cookies
            // are saved now rather than on exit.
            #[cfg(mobile)]
            if let WindowEvent::Suspended = event {
                if let Some(api) = window.try_state::<server_api::ServerApi>() {
                    api.flush();
                }
            }
            #[cfg(desktop)]
            on_main_window_event(window, event);
        })
        .build(tauri::generate_context!())
        .expect("error while building the application");

    app.run(|app, event| match event {
        // The session cookie's expiry moved with each answer: saved once more.
        RunEvent::Exit => {
            if let Some(api) = app.try_state::<server_api::ServerApi>() {
                api.flush();
            }
            #[cfg(desktop)]
            if let Some(local) = app.try_state::<local_api::LocalApi>() {
                local.stop();
            }
            // Last: on Windows it ends the process.
            #[cfg(desktop)]
            updates::install_on_exit(app);
        }
        // macOS: a click on the Dock icon brings the hidden window back.
        #[cfg(target_os = "macos")]
        RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } => tray::show_window(app),
        _ => {}
    });
}

/// The main window: closing it hides it, and the tray menu follows its state.
#[cfg(desktop)]
fn on_main_window_event(window: &tauri::Window, event: &WindowEvent) {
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
}

/// Key of the generated configuration (`plugins.server.origin`, written by
/// scripts/tauri_config.mjs) naming the server the app is built for.
const SERVER_CONFIG: &str = "server";

/// The client of the server named in the configuration, its cookies in the
/// system's secret store under the app's identifier.
fn server_api(app: &tauri::AppHandle) -> Result<server_api::ServerApi, String> {
    let config = app.config();
    let origin = config
        .plugins
        .0
        .get(SERVER_CONFIG)
        .and_then(|server| server.get("origin"))
        .and_then(|origin| origin.as_str())
        .ok_or("no server origin in the configuration")?;
    let info = app.package_info();
    let user_agent = format!("{}/{}", info.name, info.version);
    server_api::ServerApi::new(
        origin,
        &user_agent,
        keychain::system_store(&config.identifier, session_jar::SESSION_ACCOUNT),
    )
}

/// `calepin://note/<id>` links (src/deep_link.rs): the one that started the
/// app (Windows, Linux) and every later one (all systems; macOS delivers
/// even the first one this way, once the app runs).
#[cfg(desktop)]
fn listen_to_note_links(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri_plugin_deep_link::DeepLinkExt;

    let scheme = deep_link::configured_scheme(app.config().plugins.0.get(deep_link::CONFIG))
        .ok_or("no URL scheme in the configuration")?
        .to_owned();
    app.manage(deep_link::PendingNote::default());
    // macOS registers the scheme from the bundle's Info.plist alone; a Linux
    // install (and a Windows development run) registers it at run time.
    #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
    if let Err(error) = app.deep_link().register_all() {
        eprintln!("URL scheme not registered: {error}");
    }
    let handle = app.handle().clone();
    let listened = scheme.clone();
    app.deep_link().on_open_url(move |event| {
        deep_link::open(&handle, &event.urls(), &listened);
    });
    if let Some(urls) = app.deep_link().get_current()? {
        deep_link::open(app.handle(), &urls, &scheme);
    }
    Ok(())
}
