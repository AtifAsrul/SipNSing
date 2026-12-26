# Sip n Sing

A live queue for karaoke, acoustic sets and bands. Share the audience URL by QR code and open a staff desk at each station.

| Station | Page | Role with the included Firestore rules | Tasks |
| --- | --- | --- | --- |
| Audience | `/` | Public | Request a song, follow the lineup and check this browser’s latest request. |
| Registration | `/admin` | `host` | Enter walk-ins, approve requests, reorder acts and manage signups and event settings. |
| Front of house | `/tech` | `host` | Check stage notes, prepare tracks and update the current act. |
| Emcee and social | `/marketing` | `marketing` or `host` | Search performers, copy Instagram handles or captions and browse the event log. |

## Rehearse in one browser

Use Node 22.12 or later in the Node 22 series. From the repository root, run

```sh
npm ci
npm run dev:demo
```

Open the URL printed by Vite. The footer reads **Preview · Saved in this browser only**. Open **Registration** and enter the original Sip n Sing staff password. This unlocks all three desks in the demo. Open `/` in another tab at the same address. Choose **Request a song**, pause signups from registration with the form open, resume, submit and approve the request. Use **Reset demo** to restore the sample event.

Demo tabs share local storage within one browser profile and origin. A phone scanning a demo QR code gets its own lineup.

**Plain `npm run dev` connects to the real event by default.** For development, use demo mode or the emulators below.

## Run a show

1. **Set up registration.** In **Event setup**, choose karaoke only, karaoke plus acoustic, or all formats including bands (default). Set the event, organiser and audience message. Try a preset or change the page, stage, request button and live indicator under **Custom colours**. You can hide the logo and switch off the animated indicator. Check **Public preview**, then **Save event settings**. Download the QR code from the live site and test it on a phone.
2. **Review requests.** Use **Add walk-in** for manual entries. Select **Review** to confirm the performer, song, artist and backing choice. Staff can add a missing YouTube link later. Use the arrows to reorder acts and the three-dot menu to hold, edit or decline one. Estimates allow five minutes per act by default, including the current act. Set minutes to zero to hide estimates.
3. **Cue the stage.** At `/tech`, open and verify the track. Start and stop audio in YouTube. **Mark on stage** updates the public lineup. **Finish act** clears the stage for the next performer. If a second desk changes a request, review the updated details before retrying.
4. **Post from a phone.** The emcee feed shows the current and next acts plus up to three recently finished acts. Tap the handles to copy them together. **Copy caption** includes performer, song, artist and handles. If copying fails, select the displayed text. The event log searches loaded pages of 50 requests.
5. **Wrap up.** Select **Signups open** on the registration desk. Pause for a break or close for the night. Both block new requests and walk-ins while the lineup keeps moving. Guests with a form open can resume without retyping. Starting a new event archives requests in their last states and opens an empty lineup with default settings.

## Staff password and permissions

The default prompt checks the original shared password locally on HTTPS or localhost. The browser remembers the unlocked desks until **Sign out**. Demo and live sessions use separate storage keys.

Anyone who controls the browser can bypass a local check. The password alone grants no Firebase permissions. On a legacy installation that already allows unauthenticated staff operations, the shared password opens all desks. Such rules can expose performer details and allow unauthorised changes. Use the included rules for a live event.

With the included rules, the default flow asks for **Continue with Google** after unlocking if there is no signed-in staff account. To use a single password prompt with these rules, configure a dedicated Firebase account as described below. No Firestore rules are changed by a frontend build.

| Action | Request state | Public lineup |
| --- | --- | --- |
| Submit | `pending` | Awaiting approval, status on receipt only |
| Approve or return from hold | `queued` | Joins the end |
| Move up or down | `queued` | Swaps adjacent positions |
| Hold | `skipped` | Leaves the lineup until restored |
| Mark on stage | `playing` | Appears as the current act |
| Finish | `completed` | Leaves the stage |
| Decline a pending, queued or held request | `rejected` | Stays off the lineup |

## Check a change

```sh
npm test
npm run lint
npm run build
npm run build:demo
```

The regular build writes `dist/` and the standalone demo writes `dist-demo/`. For Firestore rules and concurrency tests, put a recent JDK on your PATH (tested with JDK 23) and open two PowerShell terminals in the repository root.

```powershell
# Terminal 1
npm --prefix functions ci
.\functions\node_modules\.bin\firebase.cmd emulators:start --only "firestore,auth" --project demo-sip-n-sing
```

```powershell
# Terminal 2
npm run test:emulator

# Optional interactive rehearsal
$env:VITE_USE_FIREBASE_EMULATORS = 'true'
npm run dev -- --host 127.0.0.1
```

The suite loads `firestore.rules` into a fresh local project on `127.0.0.1:8187`. It covers permissions, privacy, duplicate retries, stage restrictions, pause and close, simultaneous host actions, legacy publishing and archiving. Interactive rehearsal uses a separate `demo-sip-n-sing` project with Auth on `9197`. Create staff roles there separately. The emulator switch works only on `localhost` or `127.0.0.1` in development.

## First live rollout

Schedule the frontend and database changes together between events. The live project is `sip-n-sing-app`.

1. **Google access.** Enable Google sign-in in Firebase Authentication. Authorise `sip-n-sing.vercel.app` and any other hostnames used for sign-in. In the Firestore console, create `staff/{exact verified Google email}` per person. Set the string `role` to `host` or `marketing`. Marketing has read-only staff access.
2. **Optional Firebase password.** For a password-only deployment, enable Email/Password in Firebase Auth. Create a dedicated account and assign its role in `staffByUid/{uid}`. Set `VITE_STAFF_EMAIL` to its email before building. This public identifier switches the live prompt to Firebase sign-in in place of the local password check and Google flow. Everyone using that account shares one role. Use a new password and keep it out of source and all `VITE_*` variables. Leave the email unset for the original built-in password.
3. **Choose the build.** `VERCEL_ENV=preview` defaults to browser-only demo mode. `VITE_DEMO=true` also selects demo mode. `VITE_DEMO=false` opts previews into the configured Firebase project. Build production with demo mode off. Promoting an existing demo build preserves its local-only behaviour.
4. **Switch together.** Save the deployed rules and last working frontend. Stage the live build. Using an authorised Firebase CLI, run `firebase deploy --only firestore:rules --project sip-n-sing-app` and release the matching frontend. Refresh old tabs. Verify host and marketing access.
5. **Publish legacy acts.** If the original event has queued or playing acts, open **Existing event migration** in registration settings and choose **Publish existing lineup**. Check the order and current act on a signed-out phone. Rerun after any conflicting edit. Pending requests appear when approved.
6. **Optional Sheets mirror.** Set `SHEET_ID` in the Functions environment to override the existing spreadsheet. Grant its runtime service account editor access. Keep first-tab headers `Time`, `Name`, `Handle`, `Song` and `Artist`. Deploy both creation triggers in `functions/index.js` before rotating events. Verify a row and restrict sheet access to staff. The mirror records initial submissions, can miss or duplicate rows and skips later edits. Firestore is authoritative.

### Data and rollback

`settings/config` selects one active event. Missing settings default to open signups and event `original`. Full requests live under `requests` for the original event and `events/{eventId}/requests` thereafter. Both staff roles can read past events. When lending the system to another organiser, use a separate Firebase project if their data needs isolation.

The public page lists queued and playing acts from `events/{eventId}/lineup`. Anyone with a request ID can read its active-event receipt, containing performer, song, artist, status, creation time and ordering fields. Handles, setup notes and track links stay off these documents.

Before event rotation, roll back the saved rules and matched frontend together. After rotation, the old frontend only knows the original collection. Reconcile the active lineup first or retain a build that supports event IDs.
