# Momig for Android (Trusted Web Activity)

The Play Store app is a thin Android wrapper around https://momig.app, built with
[Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap), the same way as Bebig's. The web app is the product:
app updates ship by deploying the website. A new Android build is only needed when this config, the icons, or the
Android target API change.

- `twa-manifest.json`: the wrapper's config. **`packageId` (`app.momig`) is permanent once published.**
  Notifications are off, because Momig sends none.
- The Android project itself is generated in CI from this file (it isn't committed).
- `iconUrl` is `icon-splash-512.png`, used for the launch screen. It is sized to match Android 12's own launch screen,
  so the two read as one. The launcher icon comes from `maskableIconUrl`.
- `patch_launcher.py` adds the Chrome 152+ splash workaround (see the file). Remove it once
  [android-browser-helper#623](https://github.com/GoogleChrome/android-browser-helper/issues/623) is fixed.
- Targets API 36; runs on Android 7.0+.

## Upload key (once, before the first real build)

Create it on your own computer (needs a JDK for `keytool`). Use one strong password, and keep the file and password
somewhere safe, outside the repo.

```bash
keytool -genkeypair -v -keystore momig-upload.keystore -storetype PKCS12 -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=MVR Studios, C=FI"
base64 < momig-upload.keystore | tr -d '\n' > momig-upload.base64
```

Add both as repository secrets (Settings → Secrets and variables → Actions), then delete `momig-upload.base64`.

| Secret | Value |
| --- | --- |
| `ANDROID_UPLOAD_KEYSTORE_BASE64` | the contents of `momig-upload.base64` |
| `ANDROID_UPLOAD_KEYSTORE_PASSWORD` | the keystore password |

## Building

GitHub → Actions → **Android build** → *Run workflow*, enter the version name (e.g. `1.0.0`).
The version code is the workflow's run number, so it always goes up.
The run uploads `momig-<version>-<run>.aab` (for Play Console) and an `.apk` for a test phone.

Without the secrets, and on pull requests, it signs with a throwaway key and names the files `…-TEST-UNSIGNABLE…`.
Don't upload those to Play.

## Digital Asset Links

`public/.well-known/assetlinks.json` tells Android that momig.app trusts this app, so it opens full-screen without a
browser bar. The upload key and Play's app signing keys are listed. If a copy from Play still shows the bar, see point 3.
The copy from internal testing carried a key Play Console had not given us (`E3:3A…`, read from the phone with the APK Analyzer app on 7 Dec 2026).
It must list the SHA-256 fingerprint of every
key that signs installs:

1. the upload key (printed by the "Upload key" step of a signed run), for APKs installed straight from CI;
2. the Play App Signing key (Play Console → App integrity, after creating the app);
3. if a copy installed from Play still shows the bar, the key that copy actually carries (read it from the device).

Never remove a fingerprint.

```json
[{ "relation": ["delegate_permission/common.handle_all_urls"],
   "target": { "namespace": "android_app", "package_name": "app.momig",
               "sha256_cert_fingerprints": ["AA:BB:…"] } }]
```

## During Play review

Every merge to `main` goes live inside the reviewer's app straight away, so hold merges while a review is open, turn on
Managed publishing, and give the reviewer a test account with sample data that stays unchanged.
