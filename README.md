# Al-Kiswah ★ — Smartphone-first PWA starter

This is an installable web app designed for two Android phones. It uses Firebase Google Authentication, Cloud Firestore and Cloud Storage. It is **source code**, not a hosted/live app and not an APK yet.

## What is included
- Responsive app shell and installable PWA manifest/service worker
- Google sign-in
- Create a private shared space by entering the partner's Google email
- Shared task list with assignee, priority, due date, repeat field, notes, completion and deletion
- Shared shopping list
- Monthly task completion summary
- Shared file/photo upload UI (Firebase Storage)
- Firestore and Storage rules starter

## Important limitations in this starter
- The owner creates a shared space and shares the generated invitation code with the partner. The partner must sign in with the exact Google email entered by the owner, then enter that code to join.
- Repeat is stored as task metadata; automatic generation of recurring task instances is not implemented yet.
- Task comments, push notifications to both partners, and a full audit/activity feed are not implemented yet.
- Monthly report is based on tasks created in the current month, not a historical analytics ledger.
- Firestore rules allow all workspace members to edit shared content, matching the requested equal-access model. Review rules before production.
- The Storage rules require Firestore cross-service rules support and should be tested in the Firebase console. Do not upload sensitive identity or financial documents until access rules have been reviewed.

## Setup (phone browser is possible, but a laptop is easier)
1. Create a Firebase project at https://console.firebase.google.com/.
2. Add a **Web app** in Project settings and copy its Firebase config.
3. Enable Authentication → Sign-in method → Google.
4. Create a Cloud Firestore database.
5. Enable Storage.
6. Paste your config values into `firebaseConfig` in `app.js`.
7. Publish `firestore.rules` in Firestore → Rules. Publish `storage.rules` in Storage → Rules.
8. Host this folder on an HTTPS static host. The app requires HTTPS (or localhost) for service workers and PWA installation.
9. Open the HTTPS URL in Chrome on both Android phones. Sign in and use Chrome menu → Add to Home screen / Install app.

## Smartphone-only build route
Use Replit's mobile app or browser to create a web project, then upload/import these files and deploy it. Replit describes its phone workflow for building and deploying web apps here: https://replit.com/products/mobile. You will still need to configure Firebase from a browser.

## Firebase config
Replace the placeholder values in `app.js`:
- apiKey
- authDomain
- projectId
- storageBucket
- messagingSenderId
- appId

Firebase web config is not a server secret, but database and storage security rules are essential. Never share service-account private keys.

## Before real use
Complete partner invitation/linking, comments, recurrence engine, push notification setup, deletion/retention controls, and test the security rules with two separate Google accounts. Then test on both phones.
