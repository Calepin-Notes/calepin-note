//! Icon in the system tray / menu bar (SPEC §8.10, issue #106): the app
//! keeps running when its window is closed and comes back at once.
//!
//! - a left click on the icon shows or hides the window (macOS, Windows;
//!   Linux through the StatusNotifierItem host, when the desktop has one);
//! - its menu: show/hide the window, new note, quit;
//! - closing the window hides it; quitting is the menu's (or Cmd+Q on macOS).

use std::sync::Mutex;

use tauri::image::Image;
use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow};

use crate::labels::{self, TrayLabels};

/// Label of the only window (`MAIN_WINDOW` in scripts/tauri_config.mjs).
pub const MAIN_WINDOW: &str = "main";

/// Event the SPA turns into its "New note" command (web/src/helpers/desktop_tray.ts).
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

/// What the menu shows: its labels and the action of the show/hide item.
struct MenuText {
    labels: TrayLabels,
    /// `None` until the item is first set, and after a change of language.
    toggle: Option<WindowAction>,
}

impl MenuText {
    /// Records that the show/hide item performs `action`; returns its new
    /// text, or `None` when it already says so.
    fn toggle_to(&mut self, action: WindowAction) -> Option<String> {
        if self.toggle == Some(action) {
            return None;
        }
        self.toggle = Some(action);
        Some(toggle_label(&self.labels, action).to_owned())
    }

    /// New labels: the show/hide item must be set again.
    fn relabel(&mut self, labels: TrayLabels) {
        self.labels = labels;
        self.toggle = None;
    }
}

/// The tray's menu items, kept to change their text (locale, window state).
///
/// The text lock is never held while a menu item changes: on macOS the
/// change runs on the main thread, which may be waiting for this lock.
pub struct TrayMenu<R: Runtime> {
    toggle: MenuItem<R>,
    new_note: MenuItem<R>,
    quit: MenuItem<R>,
    text: Mutex<MenuText>,
}

impl<R: Runtime> TrayMenu<R> {
    fn text(&self) -> std::sync::MutexGuard<'_, MenuText> {
        self.text
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn set_labels(&self, labels: TrayLabels) -> tauri::Result<()> {
        self.new_note.set_text(&labels.new_note)?;
        self.quit.set_text(&labels.quit)?;
        self.text().relabel(labels);
        Ok(())
    }

    /// Sets the show/hide item for `action`, unless it already says so.
    fn set_toggle(&self, action: WindowAction) -> tauri::Result<()> {
        // The guard is dropped at the end of this statement.
        let label = self.text().toggle_to(action);
        match label {
            Some(label) => self.toggle.set_text(label),
            None => Ok(()),
        }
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
    match tray_icon() {
        Ok(icon) => builder = builder.icon(icon),
        // Never expected (the file is embedded and tested): the app icon.
        Err(error) => {
            eprintln!("tray icon unreadable, using the app icon: {error}");
            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }
        }
    }
    let tray = builder.build(app)?;

    app.manage(TrayMenu {
        toggle,
        new_note,
        quit,
        text: Mutex::new(MenuText {
            labels,
            toggle: None,
        }),
    });
    refresh_toggle(app);
    Ok(tray)
}

/// The symbol of the logo kit (`png/calepin-notes-symbole.png`, copied as
/// is): no tile behind it, unlike the app icon, as it sits on the menu bar or
/// the taskbar.
const TRAY_ICON_PNG: &[u8] = include_bytes!("../icons/tray.png");

/// The tray icon: the kit's symbol centred on a transparent square, as
/// Windows and Linux draw tray icons square and would stretch it otherwise.
fn tray_icon() -> tauri::Result<Image<'static>> {
    let symbol = Image::from_bytes(TRAY_ICON_PNG)?;
    let (rgba, side) = pad_to_square(symbol.rgba(), symbol.width(), symbol.height());
    Ok(Image::new_owned(rgba, side, side))
}

/// Centres an RGBA image on a transparent square canvas, without scaling it.
/// Returns the pixels and the side of the square.
pub fn pad_to_square(rgba: &[u8], width: u32, height: u32) -> (Vec<u8>, u32) {
    let side = width.max(height);
    let (left, top) = ((side - width) / 2, (side - height) / 2);
    let mut canvas = vec![0u8; (side as usize) * (side as usize) * 4];
    let row = width as usize * 4;
    for y in 0..height as usize {
        let from = y * row;
        let to = ((y + top as usize) * side as usize + left as usize) * 4;
        canvas[to..to + row].copy_from_slice(&rgba[from..from + row]);
    }
    (canvas, side)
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

/// Shows the window and asks the SPA for a new note, in the main window
/// (`note_window::request` would open it in a window of its own). Also the
/// quick-note global shortcut's (shortcuts.rs).
pub fn new_note<R: Runtime>(app: &AppHandle<R>) {
    show_window(app);
    let _ = app.emit_to(MAIN_WINDOW, NEW_NOTE_EVENT, ());
}

/// Shows the global shortcuts next to the items doing the same, for those
/// registered (`None`: no shortcut, held by another app).
pub fn show_shortcuts<R: Runtime>(
    app: &AppHandle<R>,
    toggle: Option<&str>,
    new_note: Option<&str>,
) {
    let Some(menu) = app.try_state::<TrayMenu<R>>() else {
        return;
    };
    let _ = menu.toggle.set_accelerator(toggle);
    let _ = menu.new_note.set_accelerator(new_note);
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
    fn a_wide_image_is_centred_vertically_on_a_square() {
        // 2×1 on a 2×2 square: the odd remainder (one transparent row)
        // goes below.
        let rgba = [1, 2, 3, 255, 4, 5, 6, 255];

        let (canvas, side) = pad_to_square(&rgba, 2, 1);

        assert_eq!(side, 2);
        assert_eq!(&canvas[0..8], &rgba);
        assert_eq!(&canvas[8..16], &[0; 8]);
    }

    #[test]
    fn a_tall_image_is_centred_horizontally_on_a_square() {
        // 1×3: one transparent column on each side.
        let rgba = [9, 9, 9, 255].repeat(3);

        let (canvas, side) = pad_to_square(&rgba, 1, 3);

        assert_eq!(side, 3);
        for y in 0..3 {
            let line = &canvas[y * 12..y * 12 + 12];
            assert_eq!(line, &[0, 0, 0, 0, 9, 9, 9, 255, 0, 0, 0, 0]);
        }
    }

    #[test]
    fn a_square_image_is_unchanged() {
        let rgba = [7u8; 16];

        assert_eq!(pad_to_square(&rgba, 2, 2), (rgba.to_vec(), 2));
    }

    #[test]
    fn the_tray_icon_is_the_kit_symbol_on_a_square() {
        let symbol = Image::from_bytes(TRAY_ICON_PNG).expect("tray.png decodes");

        let icon = tray_icon().expect("tray icon builds");

        assert_eq!(icon.width(), icon.height());
        assert_eq!(icon.width(), symbol.width().max(symbol.height()));
    }

    fn menu_text(locale: &str) -> MenuText {
        MenuText {
            labels: labels::tray_labels(locale),
            toggle: None,
        }
    }

    #[test]
    fn the_toggle_item_is_set_the_first_time() {
        let mut text = menu_text("en");

        let label = text.toggle_to(WindowAction::Hide);

        assert_eq!(label.as_deref(), Some("Hide window"));
    }

    #[test]
    fn the_toggle_item_is_left_alone_while_the_action_is_the_same() {
        let mut text = menu_text("en");
        text.toggle_to(WindowAction::Hide);

        assert_eq!(text.toggle_to(WindowAction::Hide), None);
    }

    #[test]
    fn the_toggle_item_changes_with_the_action() {
        let mut text = menu_text("en");
        text.toggle_to(WindowAction::Hide);

        assert_eq!(
            text.toggle_to(WindowAction::Show).as_deref(),
            Some("Show window")
        );
    }

    #[test]
    fn new_labels_set_the_toggle_item_again() {
        let mut text = menu_text("en");
        text.toggle_to(WindowAction::Hide);

        text.relabel(labels::tray_labels("fr"));

        assert_eq!(
            text.toggle_to(WindowAction::Hide).as_deref(),
            Some("Masquer la fenêtre")
        );
    }

    #[test]
    fn the_toggle_item_names_the_action_it_performs() {
        let labels = labels::tray_labels("en");
        assert_eq!(toggle_label(&labels, WindowAction::Show), labels.show);
        assert_eq!(toggle_label(&labels, WindowAction::Hide), labels.hide);
    }
}
