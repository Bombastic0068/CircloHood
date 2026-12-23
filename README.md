# Circlo

[Open Circlo](https://circlo-neighbours.web.app/) and select **Explore as guest** for sample data. Use **Join Circlo** for a resident account.

Circlo helps people in one township find neighbours who enjoy the same things, start communities and meet in shared spaces. The screens use HTML, CSS and vanilla JavaScript. Firebase Authentication handles resident sign-in. Cloud Firestore stores profiles, communities, events, applications and reports.

## Try the demo

From this folder, start a local web server.

```sh
python3 -m http.server 4186 --bind 127.0.0.1 --directory dist
```

Open [the local site](http://127.0.0.1:4186/) and choose **Explore as guest**. Try joining Badminton Club, reserving a spot at Evening doubles and filtering People by Badminton. The demo uses fictional residents. Changes and demo accounts stay in browser storage. Use invented account details and a password you use nowhere else. Clear site data to reset the demo.

## Run Firebase locally

Use Node 22 or 24, npm and Java 21 or newer. No build step is required. Install the development tools and run the rule tests before starting the full set of emulators.

```sh
npm install
npm test
npm run emulate
```

Open [the Hosting emulator](http://127.0.0.1:5100/). This port connects to the emulated Auth and Firestore services for `demo-circlo`. The Auth emulator logs the verification link. In a separate terminal run the following command to approve the verified test account locally, replacing USER_UID with its emulator UID.

```sh
curl -X PATCH -H 'Authorization: Bearer owner' -H 'Content-Type: application/json' \
  --data '{"fields":{"approved":{"booleanValue":true}}}' \
  'http://127.0.0.1:8080/v1/projects/demo-circlo/databases/(default)/documents/applications/USER_UID?updateMask.fieldPaths=approved'
```

The tests clear **only the local demo database**. They cover registration, denied reads, profile ownership, group membership, concurrent reservations, overbooking, cancelled reservations, owner-only moderation, suspensions, report privacy and township settings.

To test email links in a browser, stop any running emulators, run `npx playwright install chromium` once and then run `npm run test:email`. The test uses fictional accounts with the Auth, Firestore and Hosting emulators. It checks resending, incomplete links, links without a mode or API key, password resets, administrator access and pending resident approval.

## Deploy to your own Firebase project

Use a dedicated Firebase project with a registered web app and the default Firestore database in Native mode. Circlo uses the Standard edition in Mumbai (`asia-south1`). Check the location in `firebase.json` and confirm the project ID before deploying. Deployment updates Hosting, email/password sign-in, Firestore rules and indexes.

```sh
npx firebase-tools login
npx firebase-tools deploy --only auth,firestore:rules,firestore:indexes,hosting --project YOUR_PROJECT_ID
```

The hosted app retrieves its public web configuration from `/__/firebase/init.json`. If this is unavailable, resident access fails closed. **Explore as guest** uses a separate set of fictional browser records. It cannot read or write resident data. Selecting **Join Circlo** on Firebase Hosting exits guest mode. The local demo also offers a separate browser-only signup for walkthroughs.

## Manage Circlo

Open [Circlo Admin](https://circlo-neighbours.web.app/admin/) or choose **Administrator sign-in** on the resident sign-in page. The public sign-in screen works on Firebase Hosting. The guest demo has no administrator access.

For your own deployment, create the document `adminAccess/primary` in the Firebase console. Set its `email` string to the designated owner's lowercase address. Keep that address out of public source files. Only a trusted project operator can change the document in the console. Review the address if the project changes hands. Changing project ownership does not update this document automatically.

1. Select **First time? Set up your login**. Enter the designated address, choose a unique Circlo password of at least 12 characters and select **Create login**. If you already have a Circlo account at that address, sign in with its password instead.
2. Open the verification link in your email, return to the dashboard tab and select **Check access**. Only the verified designated email can manage the township. The admin tab signs out on refresh or after 20 minutes of inactivity.
3. In **Residents**, check new applications against township records before approving them. Residents verify their email and select **Check status** to apply. After approval they select **Check status** again to create a profile. Suspending access hides a profile and blocks resident data access. Restoring access reverses this. The Firebase Authentication account remains intact.
4. Use **Communities** and **Events** to edit listings, inspect members, archive communities and cancel events. You can restore archived communities and cancelled events. **Reports** lets you review complaints, record a private note, resolve or dismiss a report and reopen it later.
5. Choose **Towers** to manage profile choices. Use **Settings** to update the township name, publish an announcement or pause new groups or events.

Before upgrading an older deployment with existing profiles or listings, review the `visible` field on documents in `users`, `communities` and `events`. Resident lists show only records with `visible` set to true. Keep suspended profiles and archived listings hidden.

## If an email link fails

If Firebase shows “The selected page mode is invalid”, go back to the original email. Right-click or press and hold the link and select **Copy Link**. Use **Link not working? Verify here** on the verification screen, or open [Circlo email help](https://circlo-neighbours.web.app/account/). Administrators can use [admin email help](https://circlo-neighbours.web.app/account/?from=admin). Paste the full link only into Circlo, choose **Check link**, confirm the displayed address is your own and select **Verify email**. Return to the original tab and select **Check access** for administrators or **Check status** for residents.

If the link expired, sign in to the existing account, choose **Resend link** or **Resend email** and use the newest message. For a password reset, use **Forgot password?** to request a fresh message. Never send an account link to someone else or put it in a support ticket.

Firebase still uses its default email destination. The [account page](dist/js/email-action.js) handles recovery on the Circlo site. It accepts links from this project's Hosting domains, checks the one-time code with Firebase and requires an explicit action. It never follows a pasted destination. For a separate deployment, use the `/account/` page on your own site.

## How the app fits together

- [Screen sketches](docs/screens.svg) cover the mobile flow. [Landing page](dist/index.html) and [pages](dist/pages) share [styles](dist/css/style.css) and [navigation](dist/js/ui.js).
- [Screen logic](dist/js/app.js) handles filters, forms, guest access and live updates. [Data adapters](dist/js/data.js) keep sample data separate from Firebase.
- [Access rules](firestore.rules) restrict reads to verified, approved accounts and profile writes to the owner. Profile fields exclude email and unit numbers. The tower list defaults to A through Z and can be changed in Circlo Admin.
- Each group or event has one organiser and a `members` array of resident IDs. The host takes the first spot. A transaction and a matching rule enforce event capacity. Only members can host linked events. All approved residents can attend.
- People search uses an `array-contains` query for a selected interest. This first version loads complete directory lists for small communities. Add pagination and measure read volume before expanding to a large township.

## Design and licensing

The app uses a local copy of Plus Jakarta Sans under the [SIL Open Font License](dist/assets/OFL.txt). The park scene was generated for Circlo. The mark, feature illustrations and interface icons are SVGs. See [LICENSE](LICENSE) for project code.
