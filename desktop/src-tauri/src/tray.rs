//! Icon in the system tray / menu bar (SPEC §8.10, issue #106): the app
//! keeps running when its window is closed and comes back at once.
//!
//! - a left click on the icon shows or hides the window (macOS, Windows;
//!   Linux through the StatusNotifierItem host, when the desktop has one);
//! - its menu: show/hide the window, new note, quit;
//! - closing the window hides it; quitting is the menu's (or Cmd+Q on macOS).

use std::sync::Mutex;

use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow};

use crate::labels::{self, TrayLabels};

/// Label of the only window (`MAIN_WINDOW` in scripts/tauri_config.mjs).
pub const MAIN_WINDOW: &str = "main";

/// Event the SPA turns into its "New note" command (web/src/desktop/tray.ts).
pub const NEW_NOTE_EVENT: &str = "tray:new-note";

const TRAY_ID: &str = "main";
const MENU_TOGGLE: &str = "tray.toggle";
const MENU_NEW_NOTE: &str = "tray.new-note";
const MENU_QUIT: &str = "tray.quit";

/// What showing or hiding the window does, given its state.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowAction {
    Show,
    Hide,
}

/// A window on screen is hidden; a hidden or minimized one is brought back.
pub fn toggle_action(visible: bool, minimized: bool) -> WindowAction {
    if visible && !minimized {
        WindowAction::Hide
    } else {
        WindowAction::Show
    }
}

/// Text of the show/hide item: the action a click on it performs.
pub fn toggle_label(labels: &TrayLabels, action: WindowAction) -> &str {
    match action {
        WindowAction::Show => &labels.show,
        WindowAction::Hide => &labels.hide,
    }
}

/// The tray's menu items, kept to change their text (locale, window state).
pub struct TrayMenu<R: Runtime> {
    toggle: MenuItem<R>,
    new_note: MenuItem<R>,
    quit: MenuItem<R>,
    labels: Mutex<TrayLabels>,
}

impl<R: Runtime> TrayMenu<R> {
    fn set_labels(&self, labels: TrayLabels) -> tauri::Result<()> {
        self.new_note.set_text(&labels.new_note)?;
        self.quit.set_text(&labels.quit)?;
        *self.labels.lock().expect("tray labels lock poisoned") = labels;
        Ok(())
    }

    fn set_toggle(&self, action: WindowAction) -> tauri::Result<()> {
        let labels = self.labels.lock().expect("tray labels lock poisoned");
        self.toggle.set_text(toggle_label(&labels, action))
    }
}

/// Creates the tray icon and its menu, in the system's language until the
/// SPA says which one it shows.
pub fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<TrayIcon<R>> {
    let labels = labels::tray_labels(labels::system_locale());
    let toggle = MenuItem::with_id(app, MENU_TOGGLE, &labels.hide, true, None::<&str>)?;
    let new_note = MenuItem::with_id(app, MENU_NEW_NOTE, &labels.new_note, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, MENU_QUIT, &labels.quit, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&toggle, &new_note, &separator, &quit])?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip(&app.package_info().name)
        // The left click toggles the window; the menu is on the right click.
        .show_menu_on_left_click(false)
        .on_menu_event(on_menu_event)
        .on_tray_icon_event(|tray, event| on_icon_event(tray.app_handle(), event));
    // The application icon of the logo kit (src-tauri/icons), as is.
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    let tray = builder.build(app)?;

    app.manage(TrayMenu {
        toggle,
        new_note,
        quit,
        labels: Mutex::new(labels),
    });
    refresh_toggle(app);
    Ok(tray)
}

fn on_menu_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    match event.id().as_ref() {
        MENU_TOGGLE => toggle_window(app),
        MENU_NEW_NOTE => new_note(app),
        MENU_QUIT => app.exit(0),
        _ => {}
    }
}

fn on_icon_event<R: Runtime>(app: &AppHandle<R>, event: TrayIconEvent) {
    // One action per click: on the release, as Linux reports only that one.
    if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
    } = event
    {
        toggle_window(app);
    }
}

fn main_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(MAIN_WINDOW)
}

fn current_action<R: Runtime>(window: &WebviewWindow<R>) -> WindowAction {
    toggle_action(
        window.is_visible().unwrap_or(false),
        window.is_minimized().unwrap_or(false),
    )
}

/// Shows the window if it is hidden or minimized, hides it otherwise.
pub fn toggle_window<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = main_window(app) else {
        return;
    };
    match current_action(&window) {
        WindowAction::Show => show_window(app),
        WindowAction::Hide => hide_window(app),
    }
}

/// Brings the window back in front, with the keyboard focus.
pub fn show_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = main_window(app) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    refresh_toggle(app);
}

/// Hides the window; the app keeps running behind the tray icon.
pub fn hide_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = main_window(app) {
        let _ = window.hide();
    }
    refresh_toggle(app);
}

/// Shows the window and asks the SPA for a new note (in the main window until
/// the separate quick-note window, issue #107).
fn new_note<R: Runtime>(app: &AppHandle<R>) {
    show_window(app);
    let _ = app.emit_to(MAIN_WINDOW, NEW_NOTE_EVENT, ());
}

/// Puts the show/hide item in line with the window's state.
pub fn refresh_toggle<R: Runtime>(app: &AppHandle<R>) {
    let (Some(menu), Some(window)) = (app.try_state::<TrayMenu<R>>(), main_window(app)) else {
        return;
    };
    let _ = menu.set_toggle(current_action(&window));
}

/// The SPA's language changed (or it just started): the tray menu follows.
#[tauri::command]
pub fn set_tray_locale<R: Runtime>(app: AppHandle<R>, locale: String) -> Result<(), String> {
    if !labels::is_locale(&locale) {
        return Err(format!("unknown locale: {locale}"));
    }
    let Some(menu) = app.try_state::<TrayMenu<R>>() else {
        // No tray on this desktop: nothing to translate.
        return Ok(());
    };
    menu.set_labels(labels::tray_labels(&locale))
        .map_err(|error| error.to_string())?;
    refresh_toggle(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_on_screen_is_hidden() {
        assert_eq!(toggle_action(true, false), WindowAction::Hide);
    }

    #[test]
    fn a_hidden_window_is_shown() {
        assert_eq!(toggle_action(false, false), WindowAction::Show);
    }

    #[test]
    fn a_minimized_window_is_shown() {
        assert_eq!(toggle_action(true, true), WindowAction::Show);
        assert_eq!(toggle_action(false, true), WindowAction::Show);
    }

    #[test]
    fn the_toggle_item_names_the_action_it_performs() {
        let labels = labels::tray_labels("en");
        assert_eq!(toggle_label(&labels, WindowAction::Show), labels.show);
        assert_eq!(toggle_label(&labels, WindowAction::Hide), labels.hide);
    }
}
