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

/// The first of the system's preferred languages the app speaks
/// (`fr-FR` → `fr`), else the default locale. Same rule as the SPA's
/// `pickLocale` (web/src/helpers/locale.ts).
pub fn pick_locale<I, S>(preferred: I) -> &'static str
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    preferred
        .into_iter()
        .find_map(|language| {
            let primary = language
                .as_ref()
                .split(['-', '_'])
                .next()
                .unwrap_or_default()
                .to_lowercase();
            LOCALE_FILES
                .iter()
                .find(|(code, _)| *code == primary)
                .map(|(code, _)| *code)
        })
        .unwrap_or(LOCALE_FILES[0].0)
}

/// Locale of the tray menu at launch, from the system's languages.
pub fn system_locale() -> &'static str {
    pick_locale(sys_locale::get_locales())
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
    fn pick_locale_takes_the_first_supported_language() {
        assert_eq!(pick_locale(["de-DE", "fr-FR", "en-US"]), "fr");
        assert_eq!(pick_locale(["en_GB", "fr"]), "en");
        assert_eq!(pick_locale(["FR-ca"]), "fr");
    }

    #[test]
    fn pick_locale_falls_back_to_the_default_locale() {
        assert_eq!(pick_locale(["de", "it"]), "en");
        assert_eq!(pick_locale(Vec::<String>::new()), "en");
    }
}
