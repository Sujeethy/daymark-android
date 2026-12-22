# Daymark for Android

Plan a week, time a study session, keep a revision list and review where your time went. Set a smaller minimum for busy days without losing your regular target. The app uses a dark theme even when Android uses a light theme. Your history stays on your device.

[Download Daymark Tracker 2.3](https://github.com/Sujeethy/daymark-android/releases/download/v2.3/Daymark-Tracker.apk) · [All release files](https://github.com/Sujeethy/daymark-android/releases/tag/v2.3) · [Original 1.0 source](https://github.com/Sujeethy/daymark-android/tree/0d20c4dc438b8c24186898619d1a58f4db825f6c)

<p>
  <img src="docs/today.png" width="30%" alt="Daily routine list with sample progress">
  <img src="docs/timer.png" width="30%" alt="Study timer">
  <img src="docs/review.png" width="30%" alt="Evening review with sample progress">
</p>

## Plan a week and adjust it

On Plan, choose **Plan seven days**. Pick a daily window, weekdays, buffer, priorities and deadlines. Review fixed commitments and deferred timers before applying. Existing blocks are preserved. Repeat the saved preferences for new dates. Undo removes future blocks from the latest batch.

**Busy times** accepts manual entries or an optional read-only snapshot of the next eight days from visible Android calendars. The system dialog asks for calendar read access. The app stores busy ranges locally. It requests no event titles or descriptions, ignores all-day, free, canceled and declined events, and never edits calendars. Refresh after changes. Forget calendar times clears saved ranges. Revoke access in Android settings. A preview warns about days outside the snapshot.

Tap the suggested window on Today to adjust a shorter plan. The planner considers deadlines, priorities, existing work and pauses. On an accepted guided timer, the time window can cut the session short. Remaining work may be moved to an open slot. Confirm the times and use Refresh after changing your calendar.

Insights shows high-priority outcomes and proposes one experiment at a time based on the last 14 days. Trial results omit excluded dates and compare recorded completions. They cannot establish causality. Enter comparable weekly planning totals to measure reported time savings across four complete weeks. Unreported weeks are left blank.

## Finding your way around

The question mark in the header opens a quick tour. The sunrise illustration changes with local time. Select a day to see that date’s progress. Tap **Correct past progress** to change the recorded totals for an earlier day. A correction changes your daily metrics and leaves the original session log intact.

- Today suggests a starting point based on the schedule, current time, active session and pinned task. Use the plus in the header to add a routine.
- Plan lets you move a reminder for one date, pin the next task or build a session that fits the minutes you have. The suggested queue allocates time toward minimums in schedule order, then distributes the remaining minutes toward standard goals. It leaves the recurring goals and alarms in place.
- Focus records notes and distraction counts while a timer runs. Open Library → Session history to search completed and paused sessions recorded since version 2.0. The history includes only time measured by timers.
- Insights compares 7, 14 or 30 days with the preceding period. Tap a bar to inspect that day. Weekly goals run Monday through Sunday.
- Library holds your journal, learning plan and recall cards. Write your own prompt or create one from a topic. The first review is due tomorrow. A correct answer schedules another review in 3, 7, 14 or 30 days. An incorrect answer resets the interval to one day.

<p>
  <img src="docs/planner.png" width="30%" alt="Plan for a single day">
  <img src="docs/library.png" width="30%" alt="Library">
  <img src="docs/recall.png" width="30%" alt="Recall exercise">
</p>

## Coming back to a session

Pause a timer to keep your progress, remaining time and last note on Today. Timed breaks pause the work clock. After the break, tap Resume timer to continue. When a timer finishes, the saved session stays visible until you move on. A completed session can end with a five-minute break.

Use Skip for an unprotected routine to silence its remaining reminders for today. Restore it from the All list. Skipped work earns no credit. Late in the evening, after the last scheduled time and your review time, Today offers a review and a shortcut to tomorrow. A paused or explicitly selected task stays available.

<p>
  <img src="docs/paused.png" width="30%" alt="Returning to paused work">
  <img src="docs/receipt.png" width="30%" alt="Session saved">
  <img src="docs/late.png" width="30%" alt="Evening closeout">
</p>

## Finish without running a timer

On Today, tap **Mark done** for a check-in. For a timer, choose the total you actually completed or add exact minutes. The plus button on a counter adds one step, while Mark done fills the remaining target. **Undo** restores the amount before quick completion. Open a routine for more editing options. **Open** and **Done** filter the list.

While a timer is running, **Finish & save** lets you keep the time already spent and leave Focus. The minimum still counts toward consistency. Tap the star on Today for the last seven days of rewards. Completed routines earn 10 XP and bonus adds 5. Points are derived from your actual records, so toggling the same routine cannot earn duplicate points. Choose a personal reward and its cost from the star button. Redeeming it records a claim against all-time XP. Correcting or deleting past progress can reduce the available balance. Rewards are self-managed and have no cash value. Android's reduced-motion preference is respected when exposed by WebView.

## Read & enjoy

Choose a timer to receive reading credit, then choose reading minutes, break minutes and rounds. Each phase starts with a tap. Breaks never add reading time. When reading or enjoying finishes, Daymark plays a sound/vibration alert and shows an actionable notification plus a floating completion pop-up (when overlay access and Floating timer are on) so you can move to the next phase or add `+2 min` / `+5 min` extra time. The last reading round ends the mode. The next session remembers your durations. Ending early saves time already read.

<p>
  <img src="docs/rounds.png" width="30%" alt="Reading and break options">
  <img src="docs/break.png" width="30%" alt="Break timer">
  <img src="docs/rewards.png" width="30%" alt="Seven day rewards">
</p>

## Timer and alerts

- Allow notifications to see the ongoing timer and receive finish alerts. Tap the notification to return to Focus. Android controls notification appearance.
- In Settings, enable **Floating timer** and allow display over other apps to show a small draggable countdown when Daymark goes into the background. Swipe it to the screen edge, tap its arrow, hold it, or tap **Hide to edge** in the notification to tuck it into a slim translucent Quick Ball tab; tap or swipe the tab inward to peek again. Enable **Auto-hide floating timer** to tuck it automatically after 4 seconds. Tap the pill to return to Focus. The overlay is optional. Revoke display access in Android settings at any time. The countdown runs in a foreground service during active timers. Availability depends on the device and system restrictions.
- **Extra reminders** requests follow-ups at 15, 30 and 45 minutes while required routines with reminders are incomplete and idle. Android may delay or group alerts. Without this option, individual follow-up settings still apply.

## Choose an edition

| Capability | Tracker | Shield |
| --- | --- | --- |
| Schedules, counters, timers, reminders and reviews | Yes | Yes |
| Optional screen time and selected app totals | Yes | Yes |
| Android Accessibility service | Absent | Included |
| Automatic app and supported website blocking | No | Yes, with consent and setup |

**Scan for Tracker 2.3** on Android 9 or newer with a current Android System WebView.

<img src="docs/Daymark-Tracker-QR.png" width="240" alt="Download Tracker 2.3">

Open the downloaded APK and review the installation prompt. Keep Play Protect enabled. Google documents [installation restrictions on apps declaring Accessibility](https://developers.google.com/android/play-protect/warning-dev-guidance). If Android blocks Shield, Tracker omits that service entirely. No build is guaranteed to install on every phone. Both editions share an application ID and signing identity, so installing one replaces the other. Installing Tracker removes Shield enforcement.

## First use

1. Open Settings and choose **Manage routines**. Edit the six starter entries or start empty. Tap **+** to add a check-in, a quantity like 2,500 ml in steps of 250, or a focus timer. Choose weekdays and a local start time.
2. In Settings, allow notifications for reminders and evening reviews. Alarms & reminders access helps with precise scheduling. Android can defer alerts during idle periods. The review defaults to 9:30 PM. Optional follow-ups are scheduled 15 minutes after a start reminder.
3. Allow Usage access to estimate foreground time and unlocks. Recent usage data may be incomplete. In Tracker, open **Limits** to choose apps to measure separately. On supported phones, [Android Digital Wellbeing](https://support.google.com/android/answer/9346420) can pause apps on a separate schedule. It cannot follow a Daymark completion.
4. In Shield, select nonessential apps or website domains, review the Accessibility disclosure, grant access if appropriate and enable protection. Test with a one-minute strict routine first. Keep study and emergency resources available.

## Learning and consistency

- In the routine editor, choose a category, weekdays and optional start and end dates. Dates are inclusive. End one schedule on Sunday and start a new one on Monday to make an automatic transition.
- Set minimum, standard and bonus minutes. Meeting the minimum maintains the habit. Additional activities contribute to completion separately. Optional activities never cost consistency or block apps. You can start early or late.
- Open a timer's details to choose a topic, aim for the minimum, or record study time away from the phone. Shield requires timer progress through the selected unlock level. The timer can continue through the standard and bonus targets.
- Tap the learning card on Today to add a topic, search your list, change dates or mark work complete. Reviews are suggested on days 1, 3, 7, 14 and 30 after completion. Today suggests up to three. The Review tab has the whole list. A missed date never creates a new mandatory task.
- Insights separates habit consistency from learning minutes, completed topics, solved problems and revisions. In Evening review, record sleep, meals, distractions, rest and your first step for tomorrow. Enter only unplanned minutes. Screen time alone cannot tell whether you intended to use an app.

### Bring your own plan

Open **Settings → Import a plan file** and choose a [Daymark JSON plan](docs/example-plan.json) under 512 KB. Save the example locally before importing. Review the schedule before confirming. Finish active timers and blocks first. This changes the schedule and review time. Earlier days, existing topics and progress on matching problem slugs stay on the phone. Settings can restore the previous schedule. The plan file is a starting schedule, not a backup of history.

Plan durations are seconds in whole minutes for timers. Check-ins use a goal of 1. Weekdays run from 0 (Sunday) to 6 (Saturday). Times are local, dates use YYYY-MM-DD, and an empty date is open-ended. The optional workStart label marks a transition. Set start and until on individual schedules to define the actual change. The problems array can be empty. Problem links open in your external browser. Mark completion in Daymark manually.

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

For a private build, add `-PersonalPlan "path/to/plan.json"`. The build embeds the file in an APK under dist/Personal. Anyone who has that APK can extract the plan. Keep both files private. A fresh install applies the included plan. An upgrade prompts before switching.

The script runs aapt2, javac, D8, zipalign and apksigner. The signed files are written to dist. Your first build creates your own local signing identity under .tools. Protect daymark.p12 and daymark.pass and keep them out of Git. A locally generated identity cannot update a release signed with another key.

- src/Main.java contains the Android UI bridge and usage calculations. src/Plan.java and src/Reminders.java implement the schedule and alarms. src/Countdown.java hosts the ongoing notification and optional overlay. assets/flow.js handles completion, rewards and alternating sessions.
- assets contains the offline HTML, CSS and JavaScript interface rendered by Android WebView. assets/learning.js handles the roadmap, target levels, imports and weekly summaries. Data is stored as JSON in Android SharedPreferences. assets/mode.js and src/Shield.java provide the Shield controls and enforcement.
- tracker supplies an alternative manifest, Edition.java and mode.js. The Tracker build excludes Shield.java, the Accessibility metadata and the Shield UI module.

## Verification

Install Python Playwright and Chrome. Build both editions before running the following checks.

```powershell
python -m pip install playwright
python tests/ui.py Tracker
python tests/ui.py Shield
python tests/flow.py Tracker
python tests/flow.py Shield
python tests/studio.py Tracker
python tests/studio.py Shield
python tests/returning.py Tracker
python tests/returning.py Shield
python tests/advisor.py Tracker
python tests/advisor.py Shield
python tests/month.py Tracker
python tests/month.py Shield
```

The tests extract the packaged interface from each APK. They check the dark theme under a light system preference, small and wide layouts, persistence, timers, counters, editing, plan import and rollback, offline minutes, day rollover and edition-specific controls. Tracker tests also inspect its manifest and DEX for the excluded Accessibility service. Browser tests do not establish real-device permission behavior, delivery of overnight alerts, website detection or Play Protect acceptance.

The JVM schedule tests use the Android platform JAR, a desktop org.json JAR (tested with org.json:json:20240303), and JDK 17. With the SDK paths above and json.jar in .tools, run

```powershell
New-Item -ItemType Directory -Force build/javatest | Out-Null
$cp = ".tools/json.jar;$($paths.Platform);build/javatest"
javac --release 8 -encoding UTF-8 -cp $cp -d build/javatest src/Plan.java tests/PlanTest.java
java -cp $cp app.daymark.routine.PlanTest
```

The optional tests/emulator.ps1 expects Android emulator tools and the API 35 AOSP x86_64 system image installed under .tools. Manrope is distributed under the [SIL Open Font License](assets/OFL.txt).
