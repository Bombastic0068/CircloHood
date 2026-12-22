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

The tests clear **only the local demo database**. They cover registration, denied reads, profile ownership, group membership, concurrent reservations, overbooking, cancelled reservations and report privacy.

## Deploy to your own Firebase project

Use a dedicated Firebase project with a registered web app and the default Firestore database in Native mode. Circlo uses the Standard edition in Mumbai (`asia-south1`). Check the location in `firebase.json` and confirm the project ID before deploying. The deployment publishes the website, email/password sign-in settings and Firestore rules.

```sh
npx firebase-tools login
npx firebase-tools deploy --only auth,firestore:rules,hosting --project YOUR_PROJECT_ID
```

The hosted app retrieves its public web configuration from `/__/firebase/init.json`. If this is unavailable, resident access fails closed. **Explore as guest** uses a separate set of fictional browser records. It cannot read or write resident data. Selecting **Join Circlo** on Firebase Hosting exits guest mode. The local demo also offers a separate browser-only signup for walkthroughs.

## Approve residents and handle reports

1. A resident signs up, verifies the email link, then selects **Check status**. Circlo creates `applications/{uid}` with the verified email and `approved` set to false.
2. A trusted administrator checks that address against the township’s own resident records. If confirmed, edit that application in the Firestore console. Change the Boolean field `approved` to true. Only grant Firebase console access to trusted administrators.
3. The resident selects **Check status** again and completes their profile. Set approval back to false to revoke access. Remove obsolete public profiles separately when a resident leaves.
4. Review the `reports` collection in the console. Use the type and target ID to locate the reported record. Residents cannot list or read reports. Monitor this collection manually.

## How the app fits together

- [Screen sketches](docs/screens.svg) cover the mobile flow. [Landing page](dist/index.html) and [pages](dist/pages) share [styles](dist/css/style.css) and [navigation](dist/js/ui.js).
- [Screen logic](dist/js/app.js) handles filters, forms, guest access and live updates. [Data adapters](dist/js/data.js) keep sample data separate from Firebase.
- [Access rules](firestore.rules) restrict reads to verified, approved accounts and profile writes to the owner. Profile fields exclude email and unit numbers. The sample tower list runs from A to Z. Adapt both the UI and rule validation to the actual township.
- Each group or event has one organiser and a `members` array of resident IDs. The host takes the first spot. A transaction and a matching rule enforce event capacity. Only members can host linked events. All approved residents can attend.
- People search uses an `array-contains` query for a selected interest. This first version loads complete directory lists for small communities. Add pagination and measure read volume before expanding to a large township.

## Design and licensing

The app uses a local copy of Plus Jakarta Sans under the [SIL Open Font License](dist/assets/OFL.txt). The park scene was generated for Circlo. The mark, feature illustrations and interface icons are SVGs. See [LICENSE](LICENSE) for project code.
