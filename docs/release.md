# Releasing a version

One tag `vX.Y.Z` releases everything. Version française : [`release.fr.md`](release.fr.md).

```bash
pnpm release minor        # or patch, major, or a number: pnpm release 1.4.0
```

The script tags the latest commit of `origin/main` and pushes the tag. The GitHub workflow **Release** (`.github/workflows/release.yml`) then takes over:

| Job | What it does |
| --- | --- |
| `verify` | Refuses a tag that is not `vX.Y.Z` or does not point to a commit of `main`. Stops, before anything is deployed, if the [repository of the installers](#repository-of-the-installers) is not ready. |
| `image` | Builds the production image and pushes it to `ghcr.io/calepin-notes/calepin-note`, tagged `X.Y.Z`, `X.Y` and `latest`. |
| `deploy` | Connects to the server over SSH. There it checks out the tag and runs `scripts/deploy.sh`: backup, `docker compose pull`, restart, wait until the containers are healthy, then recreate Caddy so that it reads the `Caddyfile` of the release (a few seconds of downtime; if the server has its own proxy, carry the changes of the `Caddyfile` over to it yourself). It then checks `https://<domain>/health` and, if `SITE_DOMAIN` is set on the server, that the site answers an English and a French browser (`scripts/check-site.sh`). |
| `desktop` | Builds the installers with version `X.Y.Z`, one runner per system: two macOS `.dmg` (Apple silicon and Intel), Windows `-setup.exe`, Linux `.AppImage` and `.deb`, for the server `APP_URL`. Runs at the same time as `image` and `deploy`. |
| `release` | Publishes the release `vX.Y.Z` with the installers in the public repository `brand.downloadsRepository`, then the same one here, with notes written by `scripts/release_notes.mjs`: commits sorted by type and changelog entries added since the last published release. It only happens once the server runs the same version. Each installer is also published under a fixed name (`brand.desktopDownloads`, e.g. `Calepin-Notes-macOS.dmg`): the marketing site's buttons point to `releases/latest/download/<that name>`, so always to the latest version. When the packages are signed, `scripts/desktop_updates.mjs` adds `latest.json`, which installed apps read to update themselves. |

The marketing site (`site/`) is in the same image: the deployment updates it with the app.

Tests are not run again: the pull requests merged into `main` already passed them. The version number lives only in the tag. No commit is made, so `main` still changes through pull requests only.

## 1. Set-up (once)

### On the server

1. The server is installed as in [`deploy.md`](deploy.md), from a clone of the repository. Each deployment checks out the tag in that clone, so it must hold **no local change**, legal notice included: it goes through a pull request like everything else. The image is built by GitHub from `main`.
2. Create a deploy user, or reuse the one that installed the server. It must own the clone and belong to the `docker` group.
3. On your Mac, create an SSH key used only for deployment, without a passphrase, and allow it on the server:

   ```bash
   ssh-keygen -t ed25519 -f calepin-deploy -N '' -C calepin-deploy
   ssh-copy-id -i calepin-deploy.pub <user>@<server>
   ssh-keyscan -p 22 <server>           # server fingerprint, for DEPLOY_KNOWN_HOSTS
   ```

4. Image visibility: pushed by a workflow of a public repository, the image inherits its visibility (public). After the first release, check in the GitHub account's **Packages** that it is indeed public. If it is private, log the server in to the registry once with a (classic) token holding only `read:packages`:

   ```bash
   echo <token> | docker login ghcr.io -u <GitHub account> --password-stdin
   ```

### On GitHub

In **Settings › Secrets and variables › Actions**:

| Name | Kind | Value |
| --- | --- | --- |
| `DEPLOY_SSH_KEY` | secret | Content of the private key `calepin-deploy`. |
| `DEPLOY_KNOWN_HOSTS` | secret | Output of `ssh-keyscan`: the connection refuses any server whose fingerprint differs. |
| `DEPLOY_HOST` | variable | Name or address of the server. |
| `DEPLOY_USER` | variable | Deploy user. |
| `DEPLOY_PATH` | variable | Path of the clone on the server, e.g. `/home/calepin/calepin`. |
| `DEPLOY_PORT` | variable | SSH port, when it is not 22. |
| `APP_URL` | variable | Public address of the app, e.g. `https://app.calepinnotes.com`. Used for the `/health` check and as the server the `.dmg` is built for (empty: the domain of the brand file). |
| `IMAGE_PLATFORMS` | variable | Only for an ARM server: `linux/arm64`. The default is `linux/amd64`. |

Put the variables at **repository** level: the `desktop` job reads `APP_URL` without the environment. Put the two `DEPLOY_*` secrets in the `production` environment (**Settings › Environments**), not at repository level: it hands them to the `deploy` job only. Also set it up as follows, which is recommended, since otherwise anyone who can push to the repository can deploy by pushing a tag:

- **Required reviewers**: each deployment waits for your approval in the run's page. The image and the `.dmg` build in the meantime.
- **Deployment branches and tags** › *Selected branches and tags*, with the tag rule `v*.*.*`: no other workflow or branch can read the SSH key.

The first deployment moves the server from the image built on site to the registry's. `scripts/deploy.sh` adds `CALEPIN_IMAGE` and `CALEPIN_IMAGE_TAG` to `docker/.env.prod`, so a later manual `dc up -d` keeps the same image.

### Repository of the installers

The installers and the update feed are published in a public repository without any code, `Calepin-Notes/calepin-releases` (`brand.downloadsRepository`), so that this one can be private. Without it, the release stops at `verify`.

1. Create the repository, **public**, and put there the two files of [`docs/downloads-repository/`](downloads-repository/README.md): they are its home page and the install guide the release notes link to.
2. Copy the current release there, so that the site's buttons work as soon as the next version is deployed:

   ```bash
   gh release download v0.6.0 --repo Calepin-Notes/calepin-note --dir seed
   gh release create v0.6.0 seed/* --repo Calepin-Notes/calepin-releases --title v0.6.0 --notes "Installers of Calepin Notes 0.6.0."
   ```

3. Create a **fine-grained** token (GitHub › Settings › Developer settings): resource owner `Calepin-Notes`, this repository only, permission **Contents: Read and write**. Add it here, at **repository** level, as the secret `DOWNLOADS_REPO_TOKEN`. It expires: note the date, a release stops at `verify` once it has.

Apps up to 0.6.0 look for updates in the repository of the code. Before making it private, publish at least one release this way and give these apps time to update: one that misses it has to be reinstalled by hand. The server's clone and the image then need access too: a read-only [deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys) for `git fetch`, and the registry sign-in described above.

### Signing key of the updates

The desktop app only installs updates signed by you. Create the key once, on your computer, from the repository:

```bash
pnpm --filter desktop exec tauri signer generate -w ~/.tauri/calepin-notes.key
```

The command asks for a password and writes two files. Add, at **repository** level (the `desktop` job has no access to the `production` environment):

| Name | Type | Value |
| --- | --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | secret | Content of `~/.tauri/calepin-notes.key`. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | secret | The password you chose. |
| `DESKTOP_UPDATE_PUBLIC_KEY` | variable | Content of `~/.tauri/calepin-notes.key.pub`. |

**Keep a copy of the key and its password outside GitHub** (password manager). If you lose either, installed apps can no longer update: they have to be reinstalled by hand.

Without these settings the release is published as usual, but the apps do not update themselves. With only one of the two keys, the build stops. The first version published with the key is installed by hand; the next ones arrive on their own.

### Apple signature (macOS)

Without it, macOS blocks the first launch of the downloaded app ("Apple could not verify…"). It takes a paid account in the [Apple Developer Program](https://developer.apple.com/programs/); a free account cannot notarize. With an individual enrollment, the signature carries your legal name, which anyone can read in the app.

1. **Certificate**, on your Mac, as the *Account Holder*:
   - Keychain Access › Certificate Assistant › **Request a Certificate From a Certificate Authority**, saved to disk;
   - [Certificates, IDs & Profiles](https://developer.apple.com/account/resources/certificates/list) › **+** › **Developer ID Application**, with that file; download the `.cer` and open it;
   - Keychain Access › login › **My Certificates**: right-click "Developer ID Application: …" › Export, as a `.p12`, with a password;
   - copy it as base64: `openssl base64 -A -in certificate.p12 | pbcopy`.
2. **Notarization key**: [App Store Connect](https://appstoreconnect.apple.com/access/integrations/api) › Users and Access › Integrations › **team** keys, **Developer** role. Note the *Issuer ID* and the *Key ID*, then download the `.p8` (possible only once).
3. Add these five secrets at **repository** level:

| Name | Type | Value |
| --- | --- | --- |
| `APPLE_CERTIFICATE` | secret | The `.p12` as base64. |
| `APPLE_CERTIFICATE_PASSWORD` | secret | The password chosen when exporting. |
| `APPLE_API_ISSUER` | secret | The *Issuer ID*. |
| `APPLE_API_KEY` | secret | The *Key ID*. |
| `APPLE_API_PRIVATE_KEY` | secret | Content of the `.p8` file, `BEGIN` and `END` lines included. |

Keep a copy of the `.p12`, its password and the `.p8` outside GitHub (password manager).

Both `.dmg` are then signed and the app notarized; the `desktop` job then checks that macOS accepts it, otherwise the release stops. With none of these secrets, the signature stays ad hoc and the release is published as before. With only some of them, the build stops and names what is missing (`APPLE_API_KEY_PATH` stands for the `APPLE_API_PRIVATE_KEY` secret). Notarization usually takes a few minutes, sometimes much longer for a new account: if the job times out, run it again.

## 2. Releasing

1. Merge into `main` everything that should ship, with its changelog and its news: an entry in `web/src/whats_new/releases.ts`, numbered as the version to come, with its date and 2 to 5 short sentences in French and English, written for the users. The app announces it once after the update. An entry numbered higher than the version released stays hidden.
2. Run, from any branch:

   ```bash
   pnpm release patch        # 1.2.3 → 1.2.4: fixes (or fix)
   pnpm release minor        # 1.2.3 → 1.3.0: features (or feat)
   pnpm release major        # 1.2.3 → 2.0.0
   pnpm release 1.3.0        # a given number
   pnpm release patch --commit <sha>   # another commit of main than the latest
   pnpm release patch --dry-run        # shows the version and the notes, creates nothing
   ```

   The script fetches `origin`, works out the number and refuses:

   - a number that is not higher than the latest `vX.Y.Z` tag;
   - a tag that already exists;
   - a version without any commit since the previous one;
   - a legal notice that still holds `[to be completed]` placeholders. `--skip-legal-check` lifts this check for a server not yet open to the public;
   - a version without news: no entry newer than the latest tag. `--skip-whats-new` lifts this check for a release of fixes, which announces nothing.

   It then shows the commit and a preview of the notes, and asks for confirmation (`--yes` skips the question). Local commits that are not on `origin/main` are not released, and the script says so.
   `scripts/release.mjs` and `scripts/release_notes.mjs` are shared by several repositories. What is specific to this one (legal notice and news checks, language of the notes) is in `scripts/release_config.mjs`.
3. Follow the run in **Actions › Release**. Allow 15 to 30 minutes, mostly for the macOS build.
4. Share the release link, or `https://github.com/Calepin-Notes/calepin-releases/releases/latest`, with the [install guide](desktop-release.md#2-installing-the-app-send-this-to-testers) for testers.

You can test the `.dmg` on a Mac before releasing: `pnpm desktop:build` (see [`desktop-release.md`](desktop-release.md)).

## 3. When a job fails

- **`verify`**, on the repository of the installers: fix [its set-up](#repository-of-the-installers), then run the job again.
- **`verify`**, otherwise: the tag does not point to `main`. Delete it (`git push origin :refs/tags/vX.Y.Z && git tag -d vX.Y.Z`) and start again.
- **`image` or `desktop`** (transient failure): **Re-run failed jobs** on the same run. Nothing was deployed or published.
- **`deploy`**: `scripts/deploy.sh` stops if the containers do not become healthy within 5 minutes, and prints the command to go back to the previous version. The release is not published. On the server, look at `dc ps` and `dc logs app migrate caddy`. If the check of the site is what fails, the new version is already running: run `sh scripts/check-site.sh https://<SITE_DOMAIN>` again and look at `dc logs caddy site`.
- **`release`**: running the job again replaces the installers of the release instead of creating it again.

To fix a problem, open a pull request, then release a new version (`pnpm release patch`). A pushed tag is never moved.

## 4. Going back to an earlier version

On the server, from the clone:

```bash
git checkout --detach v1.2.3
sh scripts/deploy.sh ghcr.io/calepin-notes/calepin-note 1.2.3
```

Migrations already applied are **not undone**. If the faulty version changed the database in a way the older one does not understand, restore the backup taken just before the deployment ([`deploy.md` § 7](deploy.md#7-backups)).
