# Daymark for Android

Build a weekly routine, run a study timer, track screen time and see what you left unfinished each evening. The app uses a dark theme even when Android uses a light theme. Your history stays on your device.

[Download Daymark Tracker 1.1](https://github.com/Sujeethy/daymark-android/releases/download/v1.1/Daymark-Tracker.apk) · [All release files](https://github.com/Sujeethy/daymark-android/releases/tag/v1.1) · [Original 1.0 source](https://github.com/Sujeethy/daymark-android/tree/0d20c4dc438b8c24186898619d1a58f4db825f6c)

<p>
  <img src="docs/today.png" width="30%" alt="Daily routine list with sample progress">
  <img src="docs/timer.png" width="30%" alt="Study timer">
  <img src="docs/review.png" width="30%" alt="Evening review with sample progress">
</p>

## Choose an edition

| Capability | Tracker | Shield |
| --- | --- | --- |
| Schedules, counters, timers, reminders and reviews | Yes | Yes |
| Optional screen time and selected app totals | Yes | Yes |
| Android Accessibility service | Absent | Included |
| Automatic app and supported website blocking | No | Yes, with consent and setup |

**Scan for Tracker 1.1** on Android 9 or newer with a current Android System WebView.

<img src="docs/Daymark-Tracker-QR.png" width="240" alt="Download Tracker 1.1">

Open the downloaded APK and review the installation prompt. Keep Play Protect enabled. Google documents [installation restrictions on apps declaring Accessibility](https://developers.google.com/android/play-protect/warning-dev-guidance). If Android blocks Shield, Tracker omits that service entirely. No build is guaranteed to install on every phone. Both editions share an application ID and signing identity, so installing one replaces the other. Installing Tracker removes Shield enforcement.

## First use

1. Open Settings and choose **Manage routines**. Edit the six starter entries or start empty. Tap **+** to add a check-in, a quantity like 2,500 ml in steps of 250, or a focus timer. Choose weekdays and a local start time.
2. In Settings, allow notifications for reminders and evening reviews. Alarms & reminders access helps with precise scheduling. Android can defer alerts during idle periods. The review defaults to 9:30 PM. Optional follow-ups are scheduled 15 minutes after a start reminder.
3. Allow Usage access to estimate foreground time and unlocks. Recent usage data may be incomplete. In Tracker, open **Limits** to choose apps to measure separately. On supported phones, [Android Digital Wellbeing](https://support.google.com/android/answer/9346420) can pause apps on a separate schedule. It cannot follow a Daymark completion.
4. In Shield, select nonessential apps or website domains, review the Accessibility disclosure, grant access if appropriate and enable protection. Test with a one-minute strict routine first. Keep study and emergency resources available.

## How focus works

One timer runs at a time. The timer measures elapsed time, including screen-off time. Daymark cannot verify what you studied. The date selector opens previous and future schedules. The evening review shows incomplete goals, remaining timed minutes and time in selected apps. Save a first step to see it the next day.

Shield starts protecting strict routines when due or started early. Pausing a timer keeps its block. All currently due protected goals must be met to release the block. The schedule resets at local midnight. A 20-second emergency exit records a reason and releases currently active blocks for the day.

During a block the Accessibility service checks the foreground package and visible address bars in supported versions of Chrome, Brave, Edge and Firefox. A match returns you Home. You may briefly see the app. Browser UI changes, private tabs, embedded browsers and hidden address bars can prevent detection. OS settings, home and calling remain accessible where identifiable. This is a personal focus tool. You control permissions and can stop or uninstall the app.

## Privacy

Neither edition requests Internet access. Routine data and preferences are stored in private app storage. Shield checks addresses locally and does not record visited URLs. Uninstalling or clearing storage erases your history. The screenshots above use test data.

## Build from source

Use PowerShell 7, JDK 17, Android SDK Platform 35 and Build Tools 35.0.0. For a standard Windows SDK installation with JAVA_HOME configured, run the following from the repository root.

```powershell
$sdk = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
$paths = @{
    Jdk = $env:JAVA_HOME
    Tools = "$sdk/build-tools/35.0.0"
    Platform = "$sdk/platforms/android-35/android.jar"
}
./build.ps1 -Edition Tracker @paths
./build.ps1 -Edition Shield @paths
```

The script runs aapt2, javac, D8, zipalign and apksigner. The signed files are written to dist. Your first build creates your own local signing identity under .tools. Protect daymark.p12 and daymark.pass and keep them out of Git. A locally generated identity cannot update a release signed with another key.

- src/Main.java contains the Android UI bridge and usage calculations. src/Plan.java and src/Reminders.java implement the schedule and alarms.
- assets contains the shared local interface, dark styling, illustration and font. assets/mode.js and src/Shield.java provide the Shield controls and enforcement.
- tracker supplies an alternative manifest, Edition.java and mode.js. The Tracker build excludes Shield.java, the Accessibility metadata and the Shield UI module.

## Verification

Install Python Playwright and Chrome. Build both editions before running the following checks.

```powershell
python -m pip install playwright
python tests/ui.py Tracker
python tests/ui.py Shield
```

The tests extract the packaged interface from each APK. They check the dark theme under a light system preference, small and wide layouts, persistence, timers, counters, editing, day rollover and edition-specific controls. Tracker tests also inspect its manifest and DEX for the excluded Accessibility service. Browser tests do not establish real-device permission behavior, delivery of overnight alerts, website detection or Play Protect acceptance.

The optional tests/emulator.ps1 expects Android emulator tools and the API 35 AOSP x86_64 system image installed under .tools. Manrope is distributed under the [SIL Open Font License](assets/OFL.txt).
