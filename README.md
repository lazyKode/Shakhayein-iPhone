# Shakhayein — iPhone Family Tree

Private, offline iPhone family-tree app. Create people and relationships, track birthdays, save family notes, and export backups.

## Download an iPhone IPA

1. Open **Actions** → **Build Shakhayein iPhone IPA**.
2. Select **Run workflow** on the `main` branch.
3. Open the completed workflow run.
4. Download artifact **Shakhayein-iPhone-for-Windows** and extract it.
5. On Windows, open **Sideloadly**, connect your iPhone, and select `Shakhayein-unsigned.ipa`. Sideloadly signs the IPA with your Apple ID before installing.

This repository creates an **unsigned IPA**, not an Apple-signed or App Store distributable. Installing via Sideloadly requires signing and may require trusting the developer profile under iOS VPN & Device Management.

Data remains on device in WebKit local storage. Back up using the app's export option. Browser data from the Windows HTML version does not automatically migrate to the iPhone.

## Reminders
Allow notifications in iOS. The app schedules birthday-day annual notifications and one upcoming advance reminder per person. iOS has a limit on pending scheduled notifications; this app targets up to 60 total notifications. Advance reminders are one-time and should be refreshed by opening the app. For durable cross-year alerts, export birthdays to your phone calendar.

## Development
XcodeGen config is at `ios/project.yml`; app is SwiftUI plus bundled offline HTML in WKWebView. Builds via GitHub-hosted macOS runner. The first workflow run has not yet been verified.
