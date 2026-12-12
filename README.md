# Ragebait Maestro

An offline, Chinese-language social-feed strategy game. Runs in a browser, as a Windows desktop app, or in the Capacitor Android wrapper.

## Play

After GitHub Pages is enabled for this repository, the live web build is available at:

https://shoufves.github.io/Ragevait_Maestro/

The Pages workflow publishes the dist/ output on every push to main.

## Build

- npm ci
- npm run build
- npm test
- npm run make (Windows installer and portable app)
- npm run android:debug (Android debug APK)

Releases are built from v* tags. The iOS Release asset is unsigned because it is built without an Apple distribution certificate. Installing an iOS app requires signing with an Apple development/distribution identity and a provisioning profile.
