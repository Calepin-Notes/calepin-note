//! Text of the tray menu. It comes from the SPA's own locale files
//! (`web/src/locales/<locale>/desktop.json`), embedded at compile time: the
//! translations live in one place for the web and the native side.

use serde::Deserialize;

/// The locales of the app, the default one first (as in
/// `shared/src/entities.ts`), each with its `desktop.json`.
const LOCALE_FILES: [(&str, &str); 2] = [
    (
        "en",
        include_str!("../../../web/src/locales/en/desktop.json"),
    ),
    (
        "fr",
        include_str!("../../../web/src/locales/fr/desktop.json"),
    ),
];

/// Labels of the tray menu in one language.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    pub show: String,
    pub hide: String,
    pub new_note: String,
    pub quit: String,
}

#[derive(Deserialize)]
struct LocaleFile {
    desktop: DesktopMessages,
}

#[derive(Deserialize)]
struct DesktopMessages {
    tray: TrayLabels,
}

/// Whether `locale` is one of the app's locales (`fr`, `en`).
pub fn is_locale(locale: &str) -> bool {
    LOCALE_FILES.iter().any(|(code, _)| *code == locale)
}

/// The tray labels of `locale`, or of the default locale when it is not one
/// of the app's.
pub fn tray_labels(locale: &str) -> TrayLabels {
    let (_, file) = LOCALE_FILES
        .iter()
        .find(|(code, _)| *code == locale)
        .unwrap_or(&LOCALE_FILES[0]);
    let parsed: LocaleFile =
        serde_json::from_str(file).expect("desktop.json of a locale is malformed");
    parsed.desktop.tray
}

/// The tray labels at launch: the default locale's, whatever the system's
/// languages, until the SPA says which language it shows.
pub fn initial_tray_labels() -> TrayLabels {
    tray_labels(LOCALE_FILES[0].0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_locale_file_has_non_empty_tray_labels() {
        for (code, _) in LOCALE_FILES {
            let labels = tray_labels(code);
            for text in [&labels.show, &labels.hide, &labels.new_note, &labels.quit] {
                assert!(!text.trim().is_empty(), "empty tray label in {code}");
            }
        }
    }

    #[test]
    fn labels_follow_the_locale() {
        assert_eq!(tray_labels("fr").quit, "Quitter");
        assert_eq!(tray_labels("en").quit, "Quit");
    }

    #[test]
    fn an_unknown_locale_gets_the_default_labels() {
        assert_eq!(tray_labels("de"), tray_labels("en"));
    }

    #[test]
    fn is_locale_accepts_only_the_app_locales() {
        assert!(is_locale("fr"));
        assert!(is_locale("en"));
        assert!(!is_locale("de"));
        assert!(!is_locale("fr-FR"));
    }

    #[test]
    fn the_tray_starts_in_english() {
        assert_eq!(initial_tray_labels(), tray_labels("en"));
    }
}
