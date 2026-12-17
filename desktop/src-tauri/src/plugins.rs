//! Local plugins (SPEC §8.10, issue #210): folders `plugins/<id>/` of the
//! app's config directory, each with a `manifest.json` and an entry module.
//!
//! A plugin never runs without an explicit action of the user: turning it on
//! in the settings approves the fingerprint of its files at that moment
//! (kept here, in `plugins.json`); a plugin whose files changed since stays
//! off until approved again. The `userfiles` scheme (`user_files.rs`) only
//! serves the files of plugins the last scan found approved and unchanged
//! (the [`Gate`]), and each file only while its bytes still hash to what
//! that scan found. Not a security boundary against code already running in
//! the webview (it may call the commands it is granted): it keeps anything
//! from loading by accident.

use std::collections::{BTreeMap, HashMap};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, Runtime, State};

use crate::user_files;

/// Folder of the plugins, in the app's config directory.
pub const DIR: &str = "plugins";
const MANIFEST: &str = "manifest.json";
/// The approvals, next to the plugins' folder.
const APPROVALS: &str = "plugins.json";
/// Where an approvals file that cannot be read is set aside.
const APPROVALS_BACKUP: &str = "plugins.json.bak";
const DEFAULT_MAIN: &str = "main.js";
/// Bounds of a plugin's folder, beyond which it is not read at all.
const MAX_FILES: usize = 1_000;
const MAX_BYTES: u64 = 50 * 1024 * 1024;
const MAX_ID_LENGTH: usize = 64;

/// Why a folder is not a plugin the app can run.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Reason {
    ManifestMissing,
    ManifestUnreadable,
    InvalidId,
    IdMismatch,
    MissingField,
    InvalidPath,
    MainMissing,
    StylesMissing,
    InvalidVersion,
    Symlink,
    TooLarge,
    Unreadable,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawManifest {
    id: String,
    name: String,
    version: String,
    description: Option<String>,
    author: Option<String>,
    main: Option<String>,
    styles: Option<String>,
    min_app_version: Option<String>,
}

/// A checked manifest, as the SPA gets it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: Option<String>,
    pub author: Option<String>,
    pub main: String,
    pub styles: Option<String>,
    pub min_app_version: Option<String>,
}

/// One folder of `plugins/`, as the settings list it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    tag = "state",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum PluginEntry {
    /// Never approved, or turned off.
    Off {
        manifest: Manifest,
        fingerprint: String,
        #[serde(skip)]
        files: FileHashes,
    },
    /// Approved with its current files: it runs.
    On {
        manifest: Manifest,
        fingerprint: String,
        #[serde(skip)]
        files: FileHashes,
    },
    /// Approved, but its files changed since: it stays off.
    Changed {
        manifest: Manifest,
        fingerprint: String,
        #[serde(skip)]
        files: FileHashes,
    },
    /// Asks for a newer app.
    Incompatible {
        manifest: Manifest,
        app_version: String,
    },
    Invalid {
        folder: String,
        reason: Reason,
    },
}

impl PluginEntry {
    /// The manifest and the files of a plugin that runs.
    fn runs(&self) -> Option<(&Manifest, &FileHashes)> {
        match self {
            PluginEntry::On {
                manifest, files, ..
            } => Some((manifest, files)),
            _ => None,
        }
    }
}

/// Whether `id` may name a plugin: lower-case letters, digits and dashes.
pub fn is_plugin_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_ID_LENGTH
        && !id.starts_with('-')
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Whether a file is left out of the fingerprint and never served: dot
/// files and folders (`.DS_Store`, `.git`), which the system or tools add.
fn is_hidden(name: &str) -> bool {
    name.starts_with('.')
}

/// A path of the manifest: relative, inside the folder, `/` separated.
fn inside(dir: &Path, relative: &str) -> Result<PathBuf, Reason> {
    let path = Path::new(relative);
    let plain = !relative.is_empty()
        && !relative.contains('\\')
        && path.components().all(|part| match part {
            Component::Normal(name) => !is_hidden(&name.to_string_lossy()),
            _ => false,
        });
    if plain {
        Ok(dir.join(path))
    } else {
        Err(Reason::InvalidPath)
    }
}

fn required(value: String) -> Result<String, Reason> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        Err(Reason::MissingField)
    } else {
        Ok(trimmed.to_owned())
    }
}

fn optional(value: Option<String>) -> Option<String> {
    value
        .map(|text| text.trim().to_owned())
        .filter(|text| !text.is_empty())
}

/// Reads and checks the manifest of the plugin in `dir`, named `folder`.
pub fn manifest(dir: &Path, folder: &str) -> Result<Manifest, Reason> {
    let text = std::fs::read_to_string(dir.join(MANIFEST)).map_err(|_| Reason::ManifestMissing)?;
    let raw: RawManifest = serde_json::from_str(&text).map_err(|_| Reason::ManifestUnreadable)?;
    if !is_plugin_id(&raw.id) {
        return Err(Reason::InvalidId);
    }
    if raw.id != folder {
        return Err(Reason::IdMismatch);
    }
    let main = raw.main.unwrap_or_else(|| DEFAULT_MAIN.to_owned());
    if !inside(dir, &main)?.is_file() {
        return Err(Reason::MainMissing);
    }
    let styles = optional(raw.styles);
    if let Some(styles) = &styles {
        if !inside(dir, styles)?.is_file() {
            return Err(Reason::StylesMissing);
        }
    }
    let min_app_version = optional(raw.min_app_version);
    if let Some(version) = &min_app_version {
        parse_version(version)?;
    }
    Ok(Manifest {
        id: raw.id,
        name: required(raw.name)?,
        version: required(raw.version)?,
        description: optional(raw.description),
        author: optional(raw.author),
        main,
        styles,
        min_app_version,
    })
}

/// `1`, `1.2` or `1.2.3`, numbers only.
fn parse_version(text: &str) -> Result<[u64; 3], Reason> {
    let parts: Vec<&str> = text.split('.').collect();
    if parts.is_empty() || parts.len() > 3 {
        return Err(Reason::InvalidVersion);
    }
    let mut version = [0; 3];
    for (slot, part) in version.iter_mut().zip(&parts) {
        let digits = !part.is_empty() && part.chars().all(|c| c.is_ascii_digit());
        *slot = if digits {
            part.parse().map_err(|_| Reason::InvalidVersion)?
        } else {
            return Err(Reason::InvalidVersion);
        };
    }
    Ok(version)
}

/// Whether a plugin asking for `min` runs on the app's `app` version.
pub fn compatible(min: Option<&str>, app: [u64; 3]) -> bool {
    match min.map(parse_version) {
        Some(Ok(min)) => min <= app,
        Some(Err(_)) => false,
        None => true,
    }
}

/// The files of a plugin (dot files aside), by path relative to its folder.
/// Their sizes are added up before any is read: a folder over the bound is
/// refused without loading it.
fn files(dir: &Path) -> Result<Vec<(String, PathBuf)>, Reason> {
    let mut found = Vec::new();
    let mut total = 0u64;
    let mut folders = vec![(String::new(), dir.to_path_buf())];
    while let Some((prefix, folder)) = folders.pop() {
        for entry in std::fs::read_dir(&folder).map_err(|_| Reason::Unreadable)? {
            let entry = entry.map_err(|_| Reason::Unreadable)?;
            let name = entry.file_name().to_string_lossy().into_owned();
            if is_hidden(&name) {
                continue;
            }
            let kind = entry.file_type().map_err(|_| Reason::Unreadable)?;
            let relative = format!("{prefix}{name}");
            if kind.is_symlink() {
                return Err(Reason::Symlink);
            }
            if kind.is_dir() {
                folders.push((format!("{relative}/"), entry.path()));
                continue;
            }
            // A pipe, a socket or a device would block or never end.
            if !kind.is_file() {
                return Err(Reason::Unreadable);
            }
            total += entry.metadata().map_err(|_| Reason::Unreadable)?.len();
            found.push((relative, entry.path()));
            if found.len() > MAX_FILES || total > MAX_BYTES {
                return Err(Reason::TooLarge);
            }
        }
    }
    found.sort();
    Ok(found)
}

/// SHA-256 of each file of a plugin, by path relative to its folder (`/`
/// separated): what the scheme checks a file against before serving it.
pub type FileHashes = BTreeMap<String, [u8; 32]>;

/// What a plugin's files hash to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Contents {
    /// What the user approves.
    pub fingerprint: String,
    pub files: FileHashes,
}

/// Hashes every file of the plugin. The fingerprint covers each path, then
/// length and bytes, in path order: adding, removing, renaming or changing
/// a file changes it, a mere change of date does not.
pub fn contents(dir: &Path) -> Result<Contents, Reason> {
    let mut hash = Sha256::new();
    let mut hashes = FileHashes::new();
    let mut total = 0u64;
    for (relative, path) in files(dir)? {
        let bytes = std::fs::read(&path).map_err(|_| Reason::Unreadable)?;
        // A file may have grown since its size was read.
        total += bytes.len() as u64;
        if total > MAX_BYTES {
            return Err(Reason::TooLarge);
        }
        hash.update(relative.as_bytes());
        hash.update([0]);
        hash.update((bytes.len() as u64).to_le_bytes());
        hash.update(&bytes);
        hashes.insert(relative, Sha256::digest(&bytes).into());
    }
    Ok(Contents {
        fingerprint: hash
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect(),
        files: hashes,
    })
}

/// The fingerprints the user approved, by plugin id.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Approvals {
    #[serde(default)]
    pub approved: BTreeMap<String, String>,
}

impl Approvals {
    /// What is stored; a missing or broken file approves nothing. A broken
    /// one is set aside (`plugins.json.bak`) rather than overwritten by the
    /// next approval, so that it may still be repaired by hand.
    pub fn read(config_dir: &Path) -> Approvals {
        let path = config_dir.join(APPROVALS);
        let Ok(bytes) = std::fs::read(&path) else {
            return Approvals::default();
        };
        serde_json::from_slice(&bytes).unwrap_or_else(|error| {
            eprintln!("{APPROVALS} cannot be read, set aside as {APPROVALS_BACKUP}: {error}");
            if let Err(error) = std::fs::rename(&path, config_dir.join(APPROVALS_BACKUP)) {
                eprintln!("{APPROVALS} could not be set aside: {error}");
            }
            Approvals::default()
        })
    }

    /// Writes the file whole, through a temporary file renamed over it.
    pub fn write(&self, config_dir: &Path) -> Result<(), String> {
        std::fs::create_dir_all(config_dir).map_err(|error| error.to_string())?;
        let text = serde_json::to_string_pretty(self).map_err(|error| error.to_string())?;
        let temporary = config_dir.join(format!("{APPROVALS}.tmp"));
        std::fs::write(&temporary, text).map_err(|error| error.to_string())?;
        std::fs::rename(&temporary, config_dir.join(APPROVALS)).map_err(|error| error.to_string())
    }
}

/// The entry of one folder of `plugins/`.
pub fn entry(
    dir: &Path,
    folder: &str,
    app_version: [u64; 3],
    approvals: &Approvals,
) -> PluginEntry {
    let invalid = |reason| PluginEntry::Invalid {
        folder: folder.to_owned(),
        reason,
    };
    let manifest = match manifest(dir, folder) {
        Ok(manifest) => manifest,
        Err(reason) => return invalid(reason),
    };
    if !compatible(manifest.min_app_version.as_deref(), app_version) {
        let [major, minor, patch] = app_version;
        return PluginEntry::Incompatible {
            manifest,
            app_version: format!("{major}.{minor}.{patch}"),
        };
    }
    let Contents { fingerprint, files } = match contents(dir) {
        Ok(contents) => contents,
        Err(reason) => return invalid(reason),
    };
    match approvals.approved.get(&manifest.id) {
        Some(approved) if *approved == fingerprint => PluginEntry::On {
            manifest,
            fingerprint,
            files,
        },
        Some(_) => PluginEntry::Changed {
            manifest,
            fingerprint,
            files,
        },
        None => PluginEntry::Off {
            manifest,
            fingerprint,
            files,
        },
    }
}

/// Every folder of `plugins/` (dot folders and loose files aside), by name.
pub fn scan(config_dir: &Path, app_version: [u64; 3], approvals: &Approvals) -> Vec<PluginEntry> {
    let Ok(read) = std::fs::read_dir(config_dir.join(DIR)) else {
        return Vec::new();
    };
    let mut folders: Vec<(String, PathBuf)> = read
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .map(|entry| {
            (
                entry.file_name().to_string_lossy().into_owned(),
                entry.path(),
            )
        })
        .filter(|(name, _)| !is_hidden(name))
        .collect();
    folders.sort();
    folders
        .iter()
        .map(|(name, path)| entry(path, name, app_version, approvals))
        .collect()
}

/// A plugin the scheme serves: its folder and its files as approved.
struct Opened {
    dir: PathBuf,
    files: FileHashes,
}

/// The plugins the scheme serves: approved and unchanged at the last scan,
/// each file only while it still hashes to what that scan found.
#[derive(Default)]
pub struct Gate(Mutex<HashMap<String, Opened>>);

impl Gate {
    /// Follows a scan: exactly the plugins that run.
    pub fn refresh(&self, plugins_dir: &Path, entries: &[PluginEntry]) {
        let open = entries
            .iter()
            .filter_map(PluginEntry::runs)
            .map(|(manifest, files)| {
                let opened = Opened {
                    dir: plugins_dir.join(&manifest.id),
                    files: files.clone(),
                };
                (manifest.id.clone(), opened)
            })
            .collect();
        if let Ok(mut gate) = self.0.lock() {
            *gate = open;
        }
    }

    pub fn open(&self, id: &str, dir: PathBuf, files: FileHashes) {
        if let Ok(mut gate) = self.0.lock() {
            gate.insert(id.to_owned(), Opened { dir, files });
        }
    }

    pub fn close(&self, id: &str) {
        if let Ok(mut gate) = self.0.lock() {
            gate.remove(id);
        }
    }

    /// The folder of an open plugin and the hash its file `relative` had
    /// when approved: none for a closed plugin or a file it did not have.
    pub fn expected(&self, id: &str, relative: &str) -> Option<(PathBuf, [u8; 32])> {
        let gate = self.0.lock().ok()?;
        let opened = gate.get(id)?;
        Some((opened.dir.clone(), *opened.files.get(relative)?))
    }
}

/// Approves a plugin with `fingerprint`, only if that is still the one of
/// its files: the user approves what the settings showed.
pub fn approve(
    config_dir: &Path,
    id: &str,
    fingerprint: &str,
    app_version: [u64; 3],
) -> Result<PluginEntry, String> {
    if !is_plugin_id(id) {
        return Err("invalid_id".to_owned());
    }
    let mut approvals = Approvals::read(config_dir);
    let dir = config_dir.join(DIR).join(id);
    match entry(&dir, id, app_version, &approvals) {
        PluginEntry::Off {
            manifest,
            fingerprint: current,
            files,
        }
        | PluginEntry::Changed {
            manifest,
            fingerprint: current,
            files,
        }
        | PluginEntry::On {
            manifest,
            fingerprint: current,
            files,
        } => {
            if current != fingerprint {
                return Err("changed".to_owned());
            }
            approvals.approved.insert(id.to_owned(), current.clone());
            approvals.write(config_dir)?;
            Ok(PluginEntry::On {
                manifest,
                fingerprint: current,
                files,
            })
        }
        PluginEntry::Invalid { .. } => Err("invalid".to_owned()),
        PluginEntry::Incompatible { .. } => Err("incompatible".to_owned()),
    }
}

/// Forgets a plugin's approval: it no longer runs.
pub fn revoke(config_dir: &Path, id: &str) -> Result<(), String> {
    let mut approvals = Approvals::read(config_dir);
    if approvals.approved.remove(id).is_some() {
        approvals.write(config_dir)?;
    }
    Ok(())
}

fn app_version<R: Runtime>(app: &AppHandle<R>) -> [u64; 3] {
    let version = &app.package_info().version;
    [version.major, version.minor, version.patch]
}

/// Runs `work` on a thread for blocking work: hashing a plugin's files
/// (up to 50 MB each) must not hold the main thread, which a command without
/// `async` runs on.
async fn off_main_thread<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

/// Every plugin found, with its state; the scheme then serves those that run.
#[tauri::command]
pub async fn plugins_list<R: Runtime>(app: AppHandle<R>) -> Result<Vec<PluginEntry>, String> {
    off_main_thread(move || {
        let config_dir = user_files::dir(&app)?;
        let entries = scan(
            &config_dir,
            app_version(&app),
            &Approvals::read(&config_dir),
        );
        app.state::<Gate>().refresh(&config_dir.join(DIR), &entries);
        Ok(entries)
    })
    .await
}

#[tauri::command]
pub async fn plugins_approve<R: Runtime>(
    app: AppHandle<R>,
    id: String,
    fingerprint: String,
) -> Result<PluginEntry, String> {
    off_main_thread(move || {
        let config_dir = user_files::dir(&app)?;
        let entry = approve(&config_dir, &id, &fingerprint, app_version(&app))?;
        if let Some((_, files)) = entry.runs() {
            app.state::<Gate>()
                .open(&id, config_dir.join(DIR).join(&id), files.clone());
        }
        Ok(entry)
    })
    .await
}

#[tauri::command]
pub fn plugins_revoke<R: Runtime>(
    app: AppHandle<R>,
    gate: State<'_, Gate>,
    id: String,
) -> Result<(), String> {
    revoke(&user_files::dir(&app)?, &id)?;
    gate.close(&id);
    Ok(())
}

/// Opens the plugins' folder in the system's file manager, created first.
#[tauri::command]
pub fn plugins_open_dir<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    user_files::open(&app, &user_files::dir(&app)?.join(DIR))
}

#[cfg(test)]
mod tests {
    use super::*;

    const APP: [u64; 3] = [0, 1, 0];

    fn fingerprint(dir: &Path) -> Result<String, Reason> {
        contents(dir).map(|contents| contents.fingerprint)
    }

    impl Gate {
        fn dir(&self, id: &str) -> Option<PathBuf> {
            Some(self.0.lock().ok()?.get(id)?.dir.clone())
        }
    }

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("plugins-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// A config directory holding one plugin `id` with `manifest` and `files`.
    fn config_with(name: &str, id: &str, manifest: &str, files: &[(&str, &str)]) -> PathBuf {
        let config = folder(name);
        let plugin = config.join(DIR).join(id);
        std::fs::create_dir_all(&plugin).unwrap();
        std::fs::write(plugin.join(MANIFEST), manifest).unwrap();
        for (path, text) in files {
            let file = plugin.join(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(file, text).unwrap();
        }
        config
    }

    fn basic(name: &str) -> PathBuf {
        config_with(
            name,
            "word-count",
            r#"{"id":"word-count","name":"Word count","version":"1.0.0"}"#,
            &[("main.js", "export default () => {}")],
        )
    }

    fn plugin_dir(config: &Path) -> PathBuf {
        config.join(DIR).join("word-count")
    }

    fn reason(config: &Path, id: &str) -> Option<Reason> {
        match scan(config, APP, &Approvals::default()).remove(0) {
            PluginEntry::Invalid { reason, folder } => {
                assert_eq!(folder, id);
                Some(reason)
            }
            _ => None,
        }
    }

    #[test]
    fn a_complete_manifest_is_read() {
        let config = config_with(
            "full",
            "tools",
            r#"{"id":"tools","name":" Tools ","version":"2.1.0","description":"Handy","author":"Jane",
                "main":"src/index.js","styles":"look.css","minAppVersion":"0.1"}"#,
            &[("src/index.js", ""), ("look.css", "")],
        );

        let found = manifest(&config.join(DIR).join("tools"), "tools").unwrap();

        assert_eq!(
            found,
            Manifest {
                id: "tools".into(),
                name: "Tools".into(),
                version: "2.1.0".into(),
                description: Some("Handy".into()),
                author: Some("Jane".into()),
                main: "src/index.js".into(),
                styles: Some("look.css".into()),
                min_app_version: Some("0.1".into()),
            }
        );
    }

    #[test]
    fn main_defaults_to_main_js() {
        let config = basic("default-main");

        assert_eq!(
            manifest(&plugin_dir(&config), "word-count").unwrap().main,
            "main.js"
        );
    }

    #[test]
    fn a_folder_without_manifest_is_invalid() {
        let config = folder("no-manifest");
        std::fs::create_dir_all(config.join(DIR).join("empty")).unwrap();

        assert_eq!(reason(&config, "empty"), Some(Reason::ManifestMissing));
    }

    #[test]
    fn a_broken_manifest_is_invalid() {
        let config = config_with("broken", "x", "{oops", &[]);

        assert_eq!(reason(&config, "x"), Some(Reason::ManifestUnreadable));
    }

    #[test]
    fn the_id_must_be_plain_and_match_the_folder() {
        let bad_id = config_with(
            "bad-id",
            "Bad",
            r#"{"id":"Bad","name":"n","version":"1"}"#,
            &[],
        );
        let other = config_with(
            "other-id",
            "a",
            r#"{"id":"b","name":"n","version":"1"}"#,
            &[],
        );

        assert_eq!(reason(&bad_id, "Bad"), Some(Reason::InvalidId));
        assert_eq!(reason(&other, "a"), Some(Reason::IdMismatch));
    }

    #[test]
    fn name_and_version_are_required() {
        let config = config_with(
            "blank-name",
            "p",
            r#"{"id":"p","name":"  ","version":"1"}"#,
            &[("main.js", "")],
        );

        assert_eq!(reason(&config, "p"), Some(Reason::MissingField));
    }

    #[test]
    fn paths_must_stay_inside_the_folder() {
        for main in [
            "../x.js",
            "/etc/passwd",
            "a\\\\b.js",
            ".hidden.js",
            "./main.js",
            "",
        ] {
            let config = config_with(
                "paths",
                "p",
                &format!(r#"{{"id":"p","name":"n","version":"1","main":"{main}"}}"#),
                &[("main.js", "")],
            );
            assert_eq!(reason(&config, "p"), Some(Reason::InvalidPath), "{main}");
        }
    }

    #[test]
    fn main_and_styles_must_exist() {
        let no_main = config_with(
            "no-main",
            "p",
            r#"{"id":"p","name":"n","version":"1"}"#,
            &[],
        );
        let no_styles = config_with(
            "no-styles",
            "p",
            r#"{"id":"p","name":"n","version":"1","styles":"s.css"}"#,
            &[("main.js", "")],
        );

        assert_eq!(reason(&no_main, "p"), Some(Reason::MainMissing));
        assert_eq!(reason(&no_styles, "p"), Some(Reason::StylesMissing));
    }

    #[test]
    fn a_malformed_min_app_version_is_invalid() {
        let config = config_with(
            "bad-version",
            "p",
            r#"{"id":"p","name":"n","version":"1","minAppVersion":"1.x"}"#,
            &[("main.js", "")],
        );

        assert_eq!(reason(&config, "p"), Some(Reason::InvalidVersion));
    }

    #[test]
    fn compares_versions_part_by_part() {
        assert!(compatible(None, [0, 1, 0]));
        assert!(compatible(Some("0.1"), [0, 1, 0]));
        assert!(compatible(Some("0.9.9"), [0, 10, 0]));
        assert!(!compatible(Some("1"), [0, 99, 0]));
        assert!(!compatible(Some("0.1.1"), [0, 1, 0]));
        assert!(!compatible(Some("1.2.3.4"), [9, 9, 9]));
    }

    #[test]
    fn a_plugin_for_a_newer_app_is_incompatible() {
        let config = config_with(
            "newer",
            "p",
            r#"{"id":"p","name":"n","version":"1","minAppVersion":"9"}"#,
            &[("main.js", "")],
        );

        let found = scan(&config, APP, &Approvals::default());

        assert!(
            matches!(&found[0], PluginEntry::Incompatible { app_version, .. } if app_version == "0.1.0")
        );
    }

    #[test]
    fn the_fingerprint_follows_the_files() {
        let config = basic("fingerprint");
        let dir = plugin_dir(&config);
        let first = fingerprint(&dir).unwrap();

        std::fs::write(dir.join("main.js"), "export default () => 1").unwrap();
        let edited = fingerprint(&dir).unwrap();
        std::fs::write(dir.join("extra.js"), "").unwrap();
        let added = fingerprint(&dir).unwrap();
        std::fs::rename(dir.join("extra.js"), dir.join("other.js")).unwrap();
        let renamed = fingerprint(&dir).unwrap();
        std::fs::remove_file(dir.join("other.js")).unwrap();
        let removed = fingerprint(&dir).unwrap();

        assert_ne!(first, edited);
        assert_ne!(edited, added);
        assert_ne!(added, renamed);
        assert_eq!(removed, edited);
        assert_eq!(first.len(), 64);
    }

    #[test]
    fn the_fingerprint_ignores_dot_files() {
        let config = basic("dot-files");
        let dir = plugin_dir(&config);
        let before = fingerprint(&dir).unwrap();

        std::fs::write(dir.join(".DS_Store"), "finder").unwrap();
        std::fs::create_dir_all(dir.join(".git")).unwrap();
        std::fs::write(dir.join(".git").join("HEAD"), "ref").unwrap();

        assert_eq!(fingerprint(&dir).unwrap(), before);
    }

    #[test]
    fn the_fingerprint_tells_a_file_in_a_folder_from_one_at_the_root() {
        let config = basic("nested");
        let dir = plugin_dir(&config);
        std::fs::create_dir_all(dir.join("a")).unwrap();
        std::fs::write(dir.join("a").join("b.js"), "x").unwrap();
        let nested = fingerprint(&dir).unwrap();
        std::fs::remove_dir_all(dir.join("a")).unwrap();
        std::fs::write(dir.join("ab.js"), "x").unwrap();

        assert_ne!(fingerprint(&dir).unwrap(), nested);
    }

    #[cfg(unix)]
    #[test]
    fn a_symbolic_link_is_refused() {
        let config = basic("symlink");
        std::os::unix::fs::symlink("/etc/hosts", plugin_dir(&config).join("hosts")).unwrap();

        assert_eq!(fingerprint(&plugin_dir(&config)), Err(Reason::Symlink));
        assert_eq!(reason(&config, "word-count"), Some(Reason::Symlink));
    }

    #[test]
    fn too_many_files_are_refused() {
        let config = basic("many");
        let dir = plugin_dir(&config);
        for n in 0..=MAX_FILES {
            std::fs::write(dir.join(format!("f{n}.js")), "").unwrap();
        }

        assert_eq!(fingerprint(&dir), Err(Reason::TooLarge));
    }

    #[test]
    fn approvals_read_nothing_from_a_missing_or_broken_file() {
        let config = folder("approvals");
        assert_eq!(Approvals::read(&config), Approvals::default());

        std::fs::write(config.join(APPROVALS), "{oops").unwrap();

        assert_eq!(Approvals::read(&config), Approvals::default());
    }

    #[test]
    fn approvals_are_written_and_read_back() {
        let config = folder("approvals-write");
        let mut approvals = Approvals::default();
        approvals.approved.insert("p".into(), "abc".into());

        approvals.write(&config).unwrap();

        assert_eq!(Approvals::read(&config), approvals);
        assert!(!config.join(format!("{APPROVALS}.tmp")).exists());
    }

    #[test]
    fn a_plugin_is_off_until_approved_then_on() {
        let config = basic("states");
        let Some(PluginEntry::Off { fingerprint, .. }) =
            scan(&config, APP, &Approvals::default()).pop()
        else {
            panic!("off expected");
        };

        let approved = approve(&config, "word-count", &fingerprint, APP).unwrap();

        assert!(matches!(approved, PluginEntry::On { .. }));
        assert!(matches!(
            scan(&config, APP, &Approvals::read(&config))[0],
            PluginEntry::On { .. }
        ));
    }

    #[test]
    fn a_changed_plugin_stays_off() {
        let config = basic("changed");
        let fingerprint = fingerprint(&plugin_dir(&config)).unwrap();
        approve(&config, "word-count", &fingerprint, APP).unwrap();

        std::fs::write(plugin_dir(&config).join("main.js"), "alert(1)").unwrap();

        assert!(matches!(
            scan(&config, APP, &Approvals::read(&config))[0],
            PluginEntry::Changed { .. }
        ));
    }

    #[test]
    fn approving_a_stale_fingerprint_is_refused() {
        let config = basic("stale");
        let seen = fingerprint(&plugin_dir(&config)).unwrap();
        std::fs::write(plugin_dir(&config).join("main.js"), "changed").unwrap();

        assert_eq!(
            approve(&config, "word-count", &seen, APP),
            Err("changed".into())
        );
        assert_eq!(Approvals::read(&config), Approvals::default());
    }

    #[test]
    fn approving_an_invalid_or_unknown_plugin_is_refused() {
        let config = folder("unknown");

        assert_eq!(approve(&config, "nope", "x", APP), Err("invalid".into()));
        assert_eq!(approve(&config, "../x", "x", APP), Err("invalid_id".into()));
    }

    #[test]
    fn revoking_turns_a_plugin_off() {
        let config = basic("revoke");
        let fingerprint = fingerprint(&plugin_dir(&config)).unwrap();
        approve(&config, "word-count", &fingerprint, APP).unwrap();

        revoke(&config, "word-count").unwrap();

        assert!(matches!(
            scan(&config, APP, &Approvals::read(&config))[0],
            PluginEntry::Off { .. }
        ));
    }

    #[test]
    fn a_scan_lists_folders_by_name_and_skips_files_and_dot_folders() {
        let config = basic("scan");
        std::fs::create_dir_all(config.join(DIR).join("aaa")).unwrap();
        std::fs::create_dir_all(config.join(DIR).join(".trash")).unwrap();
        std::fs::write(config.join(DIR).join("notes.txt"), "").unwrap();

        let found = scan(&config, APP, &Approvals::default());

        assert_eq!(found.len(), 2);
        assert!(matches!(&found[0], PluginEntry::Invalid { folder, .. } if folder == "aaa"));
        assert!(matches!(&found[1], PluginEntry::Off { .. }));
    }

    #[test]
    fn no_plugins_folder_means_no_plugin() {
        assert!(scan(&folder("none"), APP, &Approvals::default()).is_empty());
    }

    #[test]
    fn the_gate_opens_exactly_the_plugins_that_run() {
        let config = basic("gate");
        let gate = Gate::default();
        gate.open("stale", PathBuf::from("/old"), FileHashes::new());

        gate.refresh(
            &config.join(DIR),
            &scan(&config, APP, &Approvals::default()),
        );
        assert_eq!(gate.dir("word-count"), None);
        assert_eq!(gate.dir("stale"), None);

        let fingerprint = fingerprint(&plugin_dir(&config)).unwrap();
        approve(&config, "word-count", &fingerprint, APP).unwrap();
        gate.refresh(
            &config.join(DIR),
            &scan(&config, APP, &Approvals::read(&config)),
        );

        assert_eq!(gate.dir("word-count"), Some(plugin_dir(&config)));
        let main: [u8; 32] = Sha256::digest(b"export default () => {}").into();
        assert_eq!(
            gate.expected("word-count", "main.js"),
            Some((plugin_dir(&config), main))
        );
        assert_eq!(gate.expected("word-count", "other.js"), None);
    }

    #[test]
    fn the_contents_hold_each_file_s_hash_by_relative_path() {
        let config = basic("contents");
        let dir = plugin_dir(&config);
        std::fs::create_dir_all(dir.join("lib")).unwrap();
        std::fs::write(dir.join("lib").join("a.js"), "a").unwrap();

        let found = contents(&dir).unwrap();

        assert_eq!(
            found.files.keys().collect::<Vec<_>>(),
            ["lib/a.js", "main.js", "manifest.json"]
        );
        let a: [u8; 32] = Sha256::digest(b"a").into();
        assert_eq!(found.files["lib/a.js"], a);
        assert_eq!(found.fingerprint, fingerprint(&dir).unwrap());
    }

    #[test]
    fn a_folder_too_heavy_is_refused_before_it_is_read() {
        let config = basic("heavy");
        // Sparse: no disk space taken, and never read.
        std::fs::File::create(plugin_dir(&config).join("big.bin"))
            .unwrap()
            .set_len(MAX_BYTES + 1)
            .unwrap();

        assert_eq!(fingerprint(&plugin_dir(&config)), Err(Reason::TooLarge));
    }

    #[cfg(unix)]
    #[test]
    fn a_file_that_is_not_a_regular_one_is_refused() {
        let config = basic("fifo");
        let pipe = plugin_dir(&config).join("pipe");
        let made = std::process::Command::new("mkfifo")
            .arg(&pipe)
            .status()
            .unwrap();
        assert!(made.success());

        assert_eq!(fingerprint(&plugin_dir(&config)), Err(Reason::Unreadable));
    }

    #[test]
    fn a_broken_approvals_file_is_set_aside_not_overwritten() {
        let config = folder("approvals-broken");
        std::fs::write(config.join(APPROVALS), "{oops").unwrap();

        let read = Approvals::read(&config);

        assert_eq!(read, Approvals::default());
        assert!(!config.join(APPROVALS).exists());
        assert_eq!(
            std::fs::read_to_string(config.join(APPROVALS_BACKUP)).unwrap(),
            "{oops"
        );
    }

    #[test]
    fn an_approval_answers_with_the_files_it_approved() {
        let config = basic("approve-files");
        let seen = contents(&plugin_dir(&config)).unwrap();

        let approved = approve(&config, "word-count", &seen.fingerprint, APP).unwrap();

        assert_eq!(approved.runs().map(|(_, files)| files), Some(&seen.files));
    }

    #[test]
    fn an_entry_is_sent_to_the_spa_in_camel_case_with_its_state() {
        let config = basic("json");
        let found = scan(&config, APP, &Approvals::default()).remove(0);

        let json = serde_json::to_value(found).unwrap();

        assert_eq!(json["state"], "off");
        assert_eq!(json["manifest"]["minAppVersion"], serde_json::Value::Null);
        assert_eq!(json["fingerprint"].as_str().map(str::len), Some(64));
        let incompatible = serde_json::to_value(PluginEntry::Incompatible {
            manifest: manifest(&plugin_dir(&config), "word-count").unwrap(),
            app_version: "0.1.0".into(),
        })
        .unwrap();
        assert_eq!(incompatible["appVersion"], "0.1.0");
        let invalid = serde_json::to_value(PluginEntry::Invalid {
            folder: "x".into(),
            reason: Reason::IdMismatch,
        })
        .unwrap();
        assert_eq!(invalid["reason"], "id_mismatch");
    }

    #[test]
    fn the_example_plugins_are_valid() {
        let examples = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/plugins");
        let app = parse_version(env!("CARGO_PKG_VERSION")).unwrap();

        for id in ["highlight", "note-stats"] {
            let dir = examples.join(id);
            let found = manifest(&dir, id).unwrap_or_else(|reason| panic!("{id}: {reason:?}"));
            assert!(
                compatible(found.min_app_version.as_deref(), app),
                "{id}: incompatible"
            );
            assert!(contents(&dir).is_ok(), "{id}: unreadable");
        }
    }
}
