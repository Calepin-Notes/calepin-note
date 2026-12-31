//! Silent updates (issue #116). While the app runs, it looks for a newer
//! version in the feed of the GitHub releases (`latest.json`, written by
//! scripts/desktop_updates.mjs at the root of the repository) and downloads
//! it. It is installed when the user quits: nothing is asked and nothing
//! interrupts them. If the app never got to quit properly (computer turned
//! off, crash), the next launch installs it, then starts again.
//!
//! - Only the builds of the release workflow carry the feed and its public
//!   key (`plugins.updater`, scripts/tauri_config.mjs): a local build, or one
//!   for another server, never replaces itself.
//! - Every package is signed; the updater checks the signature, and the
//!   version it was signed for, when it is downloaded and again when it is
//!   installed.
//! - Only where it needs no password: a `.deb` belongs to the system, an app
//!   in a folder the user cannot write to stays as it is.
//! - Each download is installed once at most: its files are deleted before
//!   the attempt, so a failing update cannot stop the app from starting.
//!
//! A `.deb` only learns that a newer version is out (issue #284): the same
//! feed is read, nothing is downloaded, and the SPA shows the version with a
//! link to the package ([`available_package`], [`PACKAGE_EVENT`]).

use std::error::Error;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use serde_json::Value;
use tauri::utils::config::BundleType;
use tauri::{AppHandle, Emitter, Manager, Runtime, State};
use tauri_plugin_updater::UpdaterExt;

use crate::tray;

/// Key of the generated configuration (`plugins.updater`), absent from the
/// builds that do not update themselves.
const CONFIG: &str = "updater";

/// Leaves the launch and the first sync alone.
const FIRST_CHECK: Duration = Duration::from_secs(30);

/// The app may run for days behind its tray icon.
const CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);

/// A server that does not answer; the download itself has no limit.
const CHECK_TIMEOUT: Duration = Duration::from_secs(30);

/// Tells the main window that a newer package is out
/// (web/src/helpers/desktop_update.ts).
pub const PACKAGE_EVENT: &str = "updates:package-available";

type Result<T> = std::result::Result<T, Box<dyn Error + Send + Sync>>;

/// A downloaded update, kept on disk until it is installed.
#[derive(Debug, PartialEq)]
struct Staged {
    /// The feed's answer it came from, as the updater restores it.
    manifest: Value,
    package: Vec<u8>,
}

/// The folder of the downloaded update, in the app's cache.
struct Staging {
    dir: PathBuf,
}

impl Staging {
    fn new(dir: PathBuf) -> Self {
        Self { dir }
    }

    fn package(&self) -> PathBuf {
        self.dir.join("package")
    }

    fn manifest(&self) -> PathBuf {
        self.dir.join("manifest.json")
    }

    /// Replaces what was staged. The manifest is written last: without it,
    /// an interrupted write counts as no update.
    fn store(&self, staged: &Staged) -> Result<()> {
        self.clear()?;
        std::fs::create_dir_all(&self.dir)?;
        std::fs::write(self.package(), &staged.package)?;
        std::fs::write(self.manifest(), serde_json::to_vec(&staged.manifest)?)?;
        Ok(())
    }

    fn clear(&self) -> Result<()> {
        match std::fs::remove_dir_all(&self.dir) {
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }

    fn read_manifest(&self) -> Option<Value> {
        let bytes = std::fs::read(self.manifest()).ok()?;
        serde_json::from_slice(&bytes).ok()
    }

    /// Whether this answer of the feed is the one already downloaded. The
    /// whole answer is compared: a release published again has other
    /// signatures.
    fn holds(&self, manifest: &Value) -> bool {
        self.package().is_file() && self.read_manifest().as_ref() == Some(manifest)
    }

    /// The staged update, deleted from the disk: it is tried once.
    fn take(&self) -> Result<Option<Staged>> {
        let manifest = self.read_manifest();
        let package = std::fs::read(self.package()).ok();
        self.clear()?;
        Ok(manifest
            .zip(package)
            .map(|(manifest, package)| Staged { manifest, package }))
    }
}

/// The kinds of installation the updater replaces without a password.
fn is_replaceable(bundle: Option<BundleType>) -> bool {
    matches!(
        bundle,
        Some(BundleType::App | BundleType::Nsis | BundleType::AppImage)
    )
}

/// The kind of installation only its user can update, told when to do it.
fn is_told(bundle: Option<BundleType>) -> bool {
    matches!(bundle, Some(BundleType::Deb))
}

/// The newer version a `.deb` was told about; always empty in the copies
/// that update themselves, and in the builds without a feed.
#[derive(Default)]
pub struct AvailablePackage(Mutex<Option<String>>);

impl AvailablePackage {
    /// Whether `version` was not known yet.
    fn put(&self, version: &str) -> bool {
        let mut known = self.0.lock().unwrap_or_else(|poison| poison.into_inner());
        if known.as_deref() == Some(version) {
            return false;
        }
        *known = Some(version.to_owned());
        true
    }

    fn get(&self) -> Option<String> {
        self.0
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .clone()
    }
}

/// The version of the newer package, for the main window's notice.
#[tauri::command]
pub fn available_package(package: State<'_, AvailablePackage>) -> Option<String> {
    package.get()
}

/// What an update replaces: the `.app` bundle on macOS, the AppImage on
/// Linux; `None` on Windows, where the installer does the work.
fn installed_path<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    #[cfg(target_os = "linux")]
    return app.env().appimage.map(PathBuf::from);
    #[cfg(target_os = "macos")]
    {
        // <name>.app/Contents/MacOS/<program>
        let _ = app;
        let program = std::env::current_exe().ok()?;
        return program.ancestors().nth(3).map(Path::to_path_buf);
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos")))]
    {
        let _ = app;
        None
    }
}

/// Whether the user may move `path` and put another in its place. Not so
/// for an app another account installed, or one macOS runs from a read-only
/// copy (opened from the disk image): the updater would ask for a password.
#[cfg(unix)]
fn can_replace(path: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;

    let writable = |path: &Path| {
        std::ffi::CString::new(path.as_os_str().as_bytes()).is_ok_and(|path| {
            // SAFETY: a valid, NUL-terminated path, only read by the call.
            unsafe { libc::access(path.as_ptr(), libc::W_OK) == 0 }
        })
    };
    writable(path) && path.parent().is_some_and(writable)
}

/// The installer is the user's own, in their own folders.
#[cfg(not(unix))]
fn can_replace(_path: &Path) -> bool {
    true
}

/// The system is shutting down or the user signing out: an installer started
/// now could be stopped halfway.
fn session_is_ending() -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SHUTTINGDOWN};
        // SAFETY: no argument to get wrong, reads a system setting.
        return unsafe { GetSystemMetrics(SM_SHUTTINGDOWN) != 0 };
    }
    #[cfg(not(windows))]
    false
}

/// Whether this copy of the app, built with a feed, updates itself.
fn is_enabled<R: Runtime>(app: &AppHandle<R>) -> bool {
    is_replaceable(tauri::utils::platform::bundle_type())
        && installed_path(app).is_none_or(|path| can_replace(&path))
}

/// At launch: installs the update the last run left behind (the app then
/// starts again and this does not return), else starts looking for updates.
pub fn start<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    app.manage(AvailablePackage::default());
    if !app.config().plugins.0.contains_key(CONFIG) {
        return Ok(());
    }
    if is_told(tauri::utils::platform::bundle_type()) {
        app.plugin(tauri_plugin_updater::Builder::new().build())?;
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(FIRST_CHECK).await;
            loop {
                // Offline, or no answer: asked again later, nothing is shown.
                if let Err(error) = look_for_package(&app).await {
                    eprintln!("no newer package found: {error}");
                }
                tokio::time::sleep(CHECK_INTERVAL).await;
            }
        });
        return Ok(());
    }
    if !is_enabled(app) {
        return Ok(());
    }
    app.plugin(tauri_plugin_updater::Builder::new().build())?;
    app.manage(Staging::new(app.path().app_cache_dir()?.join("updates")));
    match install_staged(app, After::Restart) {
        Ok(true) => app.restart(),
        Ok(false) => {}
        Err(error) => eprintln!("update not installed: {error}"),
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        loop {
            if let Err(error) = download(&app).await {
                eprintln!("no update downloaded: {error}");
            }
            tokio::time::sleep(CHECK_INTERVAL).await;
        }
    });
    Ok(())
}

/// When the user quits, once the rest is saved: on Windows the installer
/// starts and this does not return.
pub fn install_on_exit<R: Runtime>(app: &AppHandle<R>) {
    // Not managed: this copy does not update itself.
    if app.try_state::<Staging>().is_none() || session_is_ending() {
        return;
    }
    if let Err(error) = install_staged(app, After::Quit) {
        eprintln!("update not installed: {error}");
    }
}

/// Downloads the latest version, unless it is this one or already there.
async fn download<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    let updater = app.updater_builder().timeout(CHECK_TIMEOUT).build()?;
    let Some(update) = updater.check().await? else {
        return Ok(());
    };
    let staging = app.state::<Staging>();
    if staging.holds(&update.raw_json) {
        return Ok(());
    }
    let package = update.download(|_, _| {}, || {}).await?;
    staging.store(&Staged {
        manifest: update.raw_json,
        package,
    })
}

/// Tells the main window when a version newer than this one is out. The
/// feed has no entry for the `.deb`: the updater then answers with the
/// AppImage's, of which only the version is used.
async fn look_for_package<R: Runtime>(app: &AppHandle<R>) -> Result<()> {
    let updater = app.updater_builder().timeout(CHECK_TIMEOUT).build()?;
    let Some(update) = updater.check().await? else {
        return Ok(());
    };
    if app.state::<AvailablePackage>().put(&update.version) {
        app.emit_to(tray::MAIN_WINDOW, PACKAGE_EVENT, ())?;
    }
    Ok(())
}

/// What follows the installation.
#[derive(Clone, Copy, PartialEq, Eq)]
enum After {
    Quit,
    Restart,
}

/// Installs the staged update; `false` when there is none, or when it is no
/// newer than the app. On Windows the installer replaces this process.
fn install_staged<R: Runtime>(app: &AppHandle<R>, after: After) -> Result<bool> {
    let Some(staged) = app.state::<Staging>().take()? else {
        return Ok(false);
    };
    let mut updater = app.updater_builder();
    // The configured mode shows a progress bar (Windows), which explains the
    // wait at launch; nobody waits for it after quitting.
    if after == After::Quit {
        updater = updater.installer_arg("/S");
    }
    let Some(update) = updater.build()?.restore_update(staged.manifest)? else {
        return Ok(false);
    };
    update
        .restart_after_install(after == After::Restart)
        .install(&staged.package)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A staging folder of its own for each test, deleted afterwards.
    struct TestDir(PathBuf);

    impl TestDir {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("updates-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn staging(&self) -> Staging {
            Staging::new(self.0.join("updates"))
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn staged(version: &str) -> Staged {
        Staged {
            manifest: json!({ "version": version }),
            package: version.as_bytes().to_vec(),
        }
    }

    #[test]
    fn nothing_is_staged_at_first() {
        let dir = TestDir::new("empty");

        assert_eq!(dir.staging().take().unwrap(), None);
    }

    #[test]
    fn a_staged_update_is_taken_once() {
        let dir = TestDir::new("once");
        dir.staging().store(&staged("1.0.0")).unwrap();

        assert_eq!(dir.staging().take().unwrap(), Some(staged("1.0.0")));
        assert_eq!(dir.staging().take().unwrap(), None);
    }

    #[test]
    fn a_newer_update_replaces_the_staged_one() {
        let dir = TestDir::new("newer");
        dir.staging().store(&staged("1.0.0")).unwrap();

        dir.staging().store(&staged("1.1.0")).unwrap();

        assert_eq!(dir.staging().take().unwrap(), Some(staged("1.1.0")));
    }

    #[test]
    fn a_download_cut_before_its_manifest_is_dropped() {
        let dir = TestDir::new("cut");
        dir.staging().store(&staged("1.0.0")).unwrap();
        std::fs::remove_file(dir.staging().manifest()).unwrap();

        assert_eq!(dir.staging().take().unwrap(), None);
        assert!(!dir.staging().package().exists());
    }

    #[test]
    fn an_unreadable_manifest_is_dropped() {
        let dir = TestDir::new("unreadable");
        dir.staging().store(&staged("1.0.0")).unwrap();
        std::fs::write(dir.staging().manifest(), "{").unwrap();

        assert_eq!(dir.staging().take().unwrap(), None);
        assert!(!dir.staging().package().exists());
    }

    #[test]
    fn the_same_release_is_not_downloaded_twice() {
        let dir = TestDir::new("same");
        dir.staging().store(&staged("1.0.0")).unwrap();

        assert!(dir.staging().holds(&json!({ "version": "1.0.0" })));
        assert!(!dir.staging().holds(&json!({ "version": "1.1.0" })));
        assert!(!dir
            .staging()
            .holds(&json!({ "version": "1.0.0", "platforms": {} })));
    }

    #[test]
    fn a_release_without_its_package_is_downloaded_again() {
        let dir = TestDir::new("no-package");
        dir.staging().store(&staged("1.0.0")).unwrap();
        std::fs::remove_file(dir.staging().package()).unwrap();

        assert!(!dir.staging().holds(&json!({ "version": "1.0.0" })));
    }

    #[test]
    fn only_the_installations_of_the_user_are_replaced() {
        assert!(is_replaceable(Some(BundleType::App)));
        assert!(is_replaceable(Some(BundleType::Nsis)));
        assert!(is_replaceable(Some(BundleType::AppImage)));
        // The package manager's, with a password.
        assert!(!is_replaceable(Some(BundleType::Deb)));
        // Run from the build folder.
        assert!(!is_replaceable(None));
    }

    #[test]
    fn only_a_deb_is_told_about_a_newer_version() {
        assert!(is_told(Some(BundleType::Deb)));
        for bundle in [
            Some(BundleType::App),
            Some(BundleType::Nsis),
            Some(BundleType::AppImage),
            None,
        ] {
            assert!(!is_told(bundle.clone()), "{bundle:?}");
        }
    }

    #[test]
    fn no_package_is_available_at_first() {
        assert_eq!(AvailablePackage::default().get(), None);
    }

    #[test]
    fn a_version_is_new_once() {
        let package = AvailablePackage::default();

        assert!(package.put("1.1.0"));
        assert!(!package.put("1.1.0"));
        assert_eq!(package.get(), Some("1.1.0".to_owned()));
    }

    #[test]
    fn a_later_version_replaces_the_one_known() {
        let package = AvailablePackage::default();
        package.put("1.1.0");

        assert!(package.put("1.2.0"));
        assert_eq!(package.get(), Some("1.2.0".to_owned()));
    }

    #[cfg(unix)]
    #[test]
    fn an_app_the_user_owns_can_be_replaced() {
        let dir = TestDir::new("own");
        let app = dir.0.join("app");
        std::fs::write(&app, "").unwrap();

        assert!(can_replace(&app));
    }

    #[cfg(unix)]
    #[test]
    fn a_missing_app_cannot_be_replaced() {
        let dir = TestDir::new("missing");

        assert!(!can_replace(&dir.0.join("gone")));
    }

    #[cfg(unix)]
    #[test]
    fn an_app_in_a_read_only_folder_cannot_be_replaced() {
        use std::os::unix::fs::PermissionsExt;

        // SAFETY: no argument, reads the user of the process.
        if unsafe { libc::geteuid() } == 0 {
            // Nothing is read-only for root.
            return;
        }
        let dir = TestDir::new("read-only");
        let app = dir.0.join("app");
        std::fs::write(&app, "").unwrap();
        let mode = |mode| {
            std::fs::set_permissions(&dir.0, std::fs::Permissions::from_mode(mode)).unwrap();
        };
        mode(0o555);

        let replaceable = can_replace(&app);

        mode(0o755);
        assert!(!replaceable);
    }
}
