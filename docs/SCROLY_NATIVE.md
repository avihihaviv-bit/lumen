# Scroll to Learn: native integration design

The web app implements `ScrolyPlatformAdapter` (`src/lib/scroly/platform.ts`) with honest capabilities:

| Capability | Web | Android (native) | iOS (native) |
|---|---|---|---|
| Detect that TikTok is in the foreground | ✗ | ✓ (UsageStatsManager, approximate) | ✗ (no app identity exposed) |
| Measure per-app usage automatically | ✗ | ✓ | Thresholds only (DeviceActivity) |
| Reminders while the app is closed | ✗ (Web Push could add this) | ✓ (notifications, WorkManager) | ✓ (DeviceActivity monitor extension → local notification) |
| Draw over other apps | ✗ | Possible (`SYSTEM_ALERT_WINDOW`), **not recommended** | ✗ (Shield screens only, via ManagedSettings) |

## Android

- **Permission:** `PACKAGE_USAGE_STATS`. The user must grant it manually under Settings → Apps → Special access → Usage access. Explain clearly why before sending them there.
- **Detection:** `UsageStatsManager.queryEvents()` polled from a WorkManager job (or a short-lived foreground service while the user opted in). Filter `ACTIVITY_RESUMED` / `ACTIVITY_PAUSED` events for the packages the user selects (TikTok: `com.zhiliaoapp.musically`, `com.ss.android.ugc.trill`) and accumulate session time.
- **Reminder:** when continuous usage exceeds the user's interval and the time is outside quiet hours, post a normal notification ("time for a learning break?") with a deep link to `/scroly?break=1` in the PWA or native shell.
- **Avoid:** overlays (`SYSTEM_ALERT_WINDOW`) and Accessibility Services. Both are intrusive, policy-sensitive on Google Play, and unnecessary for this feature.
- **Sync:** POST daily per-app minutes to a future `/api/scroly/usage` endpoint, which would fill the existing `scroll_logs` table (replacing self-reporting).

## iOS

- **Frameworks:** FamilyControls (authorization via `AuthorizationCenter.requestAuthorization(for: .individual)`), DeviceActivity, ManagedSettings and ManagedSettingsUI.
- **Entitlement:** `com.apple.developer.family-controls` must be requested from Apple and approved before App Store distribution.
- **Flow:** the user picks apps with `FamilyActivityPicker`. The app receives opaque tokens and never sees app names or raw usage. Schedule a `DeviceActivityMonitor` with an event threshold (for example 20 minutes). In the extension's `eventDidReachThreshold`, post a local notification and/or apply a ManagedSettings shield whose custom `ShieldConfiguration` offers "Take a 1-minute learning break".
- **Limits:** no exact per-app minutes leave the device, so the in-app report remains partly self-reported. A `DeviceActivityReport` extension can display usage on-device only.

## Principles

- Ask for the minimum permissions, explain each one before requesting it, and keep the feature fully optional.
- Quiet hours and the reminder interval come from `preferences.scroly` and are shared across platforms.
- Learning breaks reuse the same server actions (`getBreakActivity`, `completeBreak`) with the daily XP cap.
