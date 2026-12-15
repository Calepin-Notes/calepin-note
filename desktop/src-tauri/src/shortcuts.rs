//! System-wide shortcuts (SPEC §8.10, issue #105), active even when the app
//! is in the background or its window hidden:
//!
//! - Cmd/Ctrl+Shift+Space shows or hides the main window;
//! - Cmd/Ctrl+Alt+Shift+N opens a quick note: a new note in its own window
//!   (note_window.rs, issue #186), the main window left as it is.
//!
//! Registered from Rust only: the webview gets no `global-shortcut:*`
//! permission (scripts/tauri_config.mjs). A shortcut another app already
//! holds is skipped, the app runs without it, and the tray menu shows only
//! the shortcuts that work.

use std::str::FromStr;

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutEvent, ShortcutState};

use crate::note_window;
use crate::tray::{self, WindowAction};

/// What a global shortcut does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GlobalAction {
    ToggleWindow,
    QuickNote,
}

impl GlobalAction {
    pub const ALL: [GlobalAction; 2] = [GlobalAction::ToggleWindow, GlobalAction::QuickNote];

    /// Default key combination, in the plugin's accelerator syntax (also the
    /// menu's: the tray shows it next to its item).
    ///
    /// Chosen to stay clear of the system's, the SPA's own shortcuts
    /// (`mod+alt+n` is its "New note", web/src/commands/app_commands.ts) and
    /// Cmd/Ctrl+Shift+N (new note window, issue #107).
    pub fn accelerator(self) -> &'static str {
        match self {
            GlobalAction::ToggleWindow => "CommandOrControl+Shift+Space",
            GlobalAction::QuickNote => "CommandOrControl+Alt+Shift+N",
        }
    }

    pub fn shortcut(self) -> Shortcut {
        Shortcut::from_str(self.accelerator()).expect("default global shortcut is malformed")
    }

    /// The action of a shortcut the plugin reports, if it is one of ours.
    pub fn of(shortcut: &Shortcut) -> Option<GlobalAction> {
        Self::ALL
            .into_iter()
            .find(|action| action.shortcut().id() == shortcut.id())
    }
}

/// The action to run for a key event: once per key press, never on the
/// release (the plugin reports both).
pub fn action_for(shortcut: &Shortcut, state: ShortcutState) -> Option<GlobalAction> {
    match state {
        ShortcutState::Pressed => GlobalAction::of(shortcut),
        ShortcutState::Released => None,
    }
}

/// What a pressed shortcut does to the app's windows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Effect {
    /// Show or hide the main window ([`toggle_action`]).
    ToggleMainWindow,
    /// Open a note in its own window; `None`: a new note.
    OpenNoteWindow(Option<String>),
}

/// The effect of an action. The quick note is a new note in a window of its
/// own, never the main window, which stays shown or hidden as it was.
pub fn effect(action: GlobalAction) -> Effect {
    match action {
        GlobalAction::ToggleWindow => Effect::ToggleMainWindow,
        GlobalAction::QuickNote => Effect::OpenNoteWindow(None),
    }
}

/// What the show/hide shortcut does. Unlike the tray icon, whose click takes
/// the focus away, the shortcut is pressed from any app: a window that is
/// visible but behind another app's is brought to the front, not hidden.
pub fn toggle_action(visible: bool, minimized: bool, focused: bool) -> WindowAction {
    if visible && !minimized && focused {
        WindowAction::Hide
    } else {
        WindowAction::Show
    }
}

/// Installs the plugin and registers every default shortcut. Never fails:
/// what cannot be registered is reported and skipped. Returns the actions
/// whose shortcut works.
pub fn register<R: Runtime>(app: &AppHandle<R>) -> Vec<GlobalAction> {
    let plugin = tauri_plugin_global_shortcut::Builder::new()
        .with_handler(on_shortcut)
        .build();
    if let Err(error) = app.plugin(plugin) {
        eprintln!("no global shortcuts on this system: {error}");
        return Vec::new();
    }
    let registered = register_each(GlobalAction::ALL, |action| {
        app.global_shortcut()
            .register(action.shortcut())
            .map_err(|error| error.to_string())
    });
    let working = |action: GlobalAction| registered.contains(&action).then(|| action.accelerator());
    tray::show_shortcuts(
        app,
        working(GlobalAction::ToggleWindow),
        working(GlobalAction::QuickNote),
    );
    registered
}

/// Registers each action with `register_one`, going on after a failure (a
/// shortcut held by another app). Returns the actions registered.
pub fn register_each<I, F>(actions: I, mut register_one: F) -> Vec<GlobalAction>
where
    I: IntoIterator<Item = GlobalAction>,
    F: FnMut(GlobalAction) -> Result<(), String>,
{
    actions
        .into_iter()
        .filter(|action| match register_one(*action) {
            Ok(()) => true,
            Err(error) => {
                eprintln!(
                    "global shortcut {} unavailable (held by another app?): {error}",
                    action.accelerator()
                );
                false
            }
        })
        .collect()
}

fn on_shortcut<R: Runtime>(app: &AppHandle<R>, shortcut: &Shortcut, event: ShortcutEvent) {
    match action_for(shortcut, event.state()).map(effect) {
        Some(Effect::ToggleMainWindow) => toggle_window(app),
        // Through `request`: this handler is synchronous, where creating a
        // window deadlocks on Windows (note_window::open).
        Some(Effect::OpenNoteWindow(note_id)) => note_window::request(app, note_id),
        None => {}
    }
}

fn toggle_window<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window(tray::MAIN_WINDOW) else {
        return;
    };
    let action = toggle_action(
        window.is_visible().unwrap_or(false),
        window.is_minimized().unwrap_or(false),
        window.is_focused().unwrap_or(false),
    );
    match action {
        WindowAction::Show => tray::show_window(app),
        WindowAction::Hide => tray::hide_window(app),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri_plugin_global_shortcut::{Code, Modifiers};

    #[test]
    fn every_default_shortcut_parses() {
        for action in GlobalAction::ALL {
            let parsed = Shortcut::from_str(action.accelerator());

            assert!(parsed.is_ok(), "{}", action.accelerator());
        }
    }

    #[test]
    fn the_default_shortcuts_are_distinct() {
        assert_ne!(
            GlobalAction::ToggleWindow.shortcut().id(),
            GlobalAction::QuickNote.shortcut().id()
        );
    }

    #[test]
    fn the_shortcuts_stay_clear_of_the_new_note_window_and_the_new_note_command() {
        let primary = if cfg!(target_os = "macos") {
            Modifiers::SUPER
        } else {
            Modifiers::CONTROL
        };
        // Cmd/Ctrl+Shift+N: the separate note window (issue #107).
        let note_window = Shortcut::new(Some(primary | Modifiers::SHIFT), Code::KeyN);
        // Cmd/Ctrl+Alt+N: the SPA's own "New note" shortcut.
        let new_note = Shortcut::new(Some(primary | Modifiers::ALT), Code::KeyN);

        for action in GlobalAction::ALL {
            assert_ne!(action.shortcut().id(), note_window.id(), "{action:?}");
            assert_ne!(action.shortcut().id(), new_note.id(), "{action:?}");
        }
    }

    #[test]
    fn a_default_shortcut_maps_to_its_action() {
        for action in GlobalAction::ALL {
            assert_eq!(GlobalAction::of(&action.shortcut()), Some(action));
        }
    }

    #[test]
    fn another_shortcut_maps_to_no_action() {
        let other = Shortcut::new(Some(Modifiers::CONTROL), Code::KeyQ);

        assert_eq!(GlobalAction::of(&other), None);
    }

    #[test]
    fn the_action_runs_on_the_key_press_only() {
        let shortcut = GlobalAction::QuickNote.shortcut();

        assert_eq!(
            action_for(&shortcut, ShortcutState::Pressed),
            Some(GlobalAction::QuickNote)
        );
        assert_eq!(action_for(&shortcut, ShortcutState::Released), None);
    }

    #[test]
    fn the_quick_note_opens_a_new_note_in_its_own_window() {
        assert_eq!(
            effect(GlobalAction::QuickNote),
            Effect::OpenNoteWindow(None)
        );
    }

    #[test]
    fn the_show_hide_shortcut_toggles_the_main_window() {
        assert_eq!(effect(GlobalAction::ToggleWindow), Effect::ToggleMainWindow);
    }

    #[test]
    fn the_focused_window_is_hidden() {
        assert_eq!(toggle_action(true, false, true), WindowAction::Hide);
    }

    #[test]
    fn a_window_behind_another_app_is_brought_to_the_front() {
        assert_eq!(toggle_action(true, false, false), WindowAction::Show);
    }

    #[test]
    fn a_hidden_or_minimized_window_is_shown() {
        assert_eq!(toggle_action(false, false, false), WindowAction::Show);
        assert_eq!(toggle_action(true, true, false), WindowAction::Show);
        assert_eq!(toggle_action(true, true, true), WindowAction::Show);
    }

    #[test]
    fn a_shortcut_held_by_another_app_is_skipped_and_the_others_registered() {
        let registered = register_each(GlobalAction::ALL, |action| match action {
            GlobalAction::ToggleWindow => Err("already registered".to_owned()),
            GlobalAction::QuickNote => Ok(()),
        });

        assert_eq!(registered, vec![GlobalAction::QuickNote]);
    }

    #[test]
    fn every_shortcut_is_registered_when_all_are_free() {
        let registered = register_each(GlobalAction::ALL, |_| Ok(()));

        assert_eq!(registered, GlobalAction::ALL.to_vec());
    }
}
