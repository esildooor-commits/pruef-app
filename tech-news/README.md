# Tech-Ticker (Test-App)

Android-Nachrichten-App zu KI, Halbleitern, Rechenzentren, Technologie und Automatisierung.
GitHub Actions baut bei jeder Änderung in diesem Ordner eine APK und legt sie im Zweig `tech-news-apk-ausgabe` ab.

- Quellen ändern: `app/assets/feeds.js`
- Lokal bauen: `ANDROID_HOME=... ./build.sh`

`test.keystore` ist ein öffentlich sichtbarer Testschlüssel. Er sorgt nur dafür, dass Updates über die alte Version installiert werden können. Für eine Veröffentlichung braucht die App einen eigenen, geheimen Schlüssel.
