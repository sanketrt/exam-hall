# Exam Hall Android app

A Capacitor shell around the website in the folder above. `npm run sync` copies the site into `www/` and updates `android/`.

GitHub Actions (`.github/workflows/android.yml`) builds a signed APK on every push to `main` that changes the game, and publishes it as the latest release. The website's download button reads that release.

## Signing key

The release key is kept outside the repo, in `~/.config/exam-hall/` (key file plus `signing.txt` with the passwords). Back both up somewhere safe: every update must be signed with the same key, or phones refuse to install it over the old version.

CI reads it from four repository secrets: `ANDROID_KEYSTORE_B64` (the key file, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
