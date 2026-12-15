# Sip n Sing

Music Society’s live karaoke and acoustic queue. Guests use the public lineup, hosts run the stage at `/admin`, and the tagging team uses `/marketing`.

## Revamp plan and acceptance checks

| Stage | Change | Check |
| --- | --- | --- |
| Control signups | Give the host one reversible switch. Check the current event and open state at submission and in Firestore rules. | Close with a singer’s form open. A new submission must fail, an existing receipt must still resolve, and approved acts must still be playable. Reopen and submit again. |
| Performer experience | Put the current act, ordered set list and signup availability first on mobile. Remember the latest request on the same device. Keep acoustic, original, karaoke and no-track choices explicit. | Submit an acoustic request and refresh. Watch its receipt progress through approval, stage and completion. Estimate five minutes per song. |
| Host workflow | Append approvals, swap adjacent positions, hold and restore performers, and serialize stage transitions. Preserve old requests and manual queue orders. | Approve two requests at once, move an act, then start different acts from two desks. Exactly one may take the stage from the same starting state. |
| Event operations | Separate host and marketing roles, page through history, and archive an event before opening the next one. Load staff code and history on demand. | A marketing user can read the feed and copy handles. Only hosts can change the queue. The old event remains readable to staff after rotation. |
| Rollout | Rehearse against an isolated database. Coordinate production rules and frontend promotion between events. | Verify production host sign-in, public lineup and role access before using the switch at an event. |

## Running locally

Install dependencies with `npm ci` and start the app with `npm run dev`. The default configuration points at the real event. For a rehearsal, start the emulators first and use these PowerShell commands in a second terminal.

```powershell
# Terminal 1
npx firebase-tools@14.26.0 emulators:start --only "firestore,auth" --project demo-sip-n-sing

# Terminal 2
$env:VITE_USE_FIREBASE_EMULATORS = 'true'
npm run dev -- --host 127.0.0.1
```

Run `npm test`, `npm run lint` and `npm run build`. With Firestore running on 127.0.0.1:8187, run `npm run test:emulator` for permissions, close/reopen, idempotent submission, host concurrency and archive coverage. The suite loads checked-in rules into its own local demo project.

## Host guide

- **Close signups** in the host desk when taking the last requests. Guests immediately see the closed message once connected. Pending approvals, the current act and the rest of the lineup keep working. **Reopen signups** accepts requests again.
- **Review & approve** adds a request at the tail. Paste an optional YouTube URL. Acoustic acts can choose their own backing arrangement. **Open track** gives the host explicit control over audio playback.
- **Start act** completes the previous performance and puts the selected act on stage. **Finish act** clears the stage. **Hold** takes someone out of line and **Return to lineup** appends them when ready.
- **Event setup** includes the three themes and the new-event form. Starting an event archives the current one and opens an empty lineup with the supplied event and society names. Archived requests retain their last status. Staff can view them in **History** or **Event log**.

## Production rollout

1. In Firebase Authentication for `sip-n-sing-app`, enable Google sign-in and authorize the production hostname `sip-n-sing.vercel.app`. A preview used for staff sign-in also needs an authorized hostname.
2. In Firestore, create `staff/{exact verified Google email}` for each designated staff member with a string field `role` equal to `host` or `marketing`. Use the project console or an authorized administrative identity. Staff have no client-side permission to assign roles.
3. Take a copy of the currently deployed rules for rollback. Stage the frontend build, verify the designated host account, then deploy `firebase deploy --only firestore:rules --project sip-n-sing-app` and promote the matching Vercel build in the same maintenance window. Old host tabs use the previous sign-in mechanism and need a refresh.
4. The current event uses existing `requests` documents and `settings/config`. A missing switch defaults to open. New events use `events/{eventId}/requests`. No migration or deletion of the current lineup is needed. Random request IDs act as bearer receipts for the active event. Approved and playing request documents are publicly readable, including any optional handle and setup notes.
5. If using the Google Sheets mirror, grant the function’s runtime service account editor access to the existing sheet, retain the existing column headers, and deploy both backup triggers before starting a new event. Verify a rehearsal row in the intended sheet. Firestore is the source of truth. The Sheets append is best effort and can duplicate a row if an event is delivered more than once.
6. For a rollback before an event switch, restore the matched Vercel build and saved rules together. After switching events, the previous frontend only knows the original collection. Keep the new event model in place or explicitly reconcile which lineup hosts should use before rolling back.
