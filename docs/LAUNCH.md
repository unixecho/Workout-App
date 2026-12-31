# Launch checklist

Everything here needs an account, a payment or a decision only the owner can
make. In order. ✋ = nothing works for real users until it is done.

## 1. Connect the live site to the new database ✋

Done on 2026-12-31: a new Supabase project (`tnrtegvwcbdrqeawzdvl`, Frankfurt,
free) with migrations 0001 → 0022, guest sign-in, account linking, the return
addresses and the address for reminders.

**Left, because it moves secret keys:** on the PC, run
`node scripts/connect-live.mjs` in this repository (after `npm ci`) and approve
the Vercel sign-in. It reads the keys from the signed-in Supabase tool, makes
the reminder (VAPID) keys, stores all seven values in the Vercel project `repup`
and redeploys. It shows no keys. `--dry` only checks, and changes nothing.

Return addresses in Supabase → Authentication → URL Configuration: the live
address + `/auth/callback`, `com.repup.app://auth/callback`, and
`com.repup.app://auth/callback?next=*` (the apps return with `?next=`; without
it sign-in inside the app fails).

Optional: save the database password as the GitHub secret `SUPABASE_DB_PASSWORD`.
Nothing uses it today.

## 2. Google sign-in

The owner deleted the old Google client (2026-12-31). The new one needs type
**Web application**, name RepUp, and one redirect address:
`https://tnrtegvwcbdrqeawzdvl.supabase.co/auth/v1/callback`. No iOS or Android
client: the apps sign in through the phone's browser and use this one too.
Left, because it shows a secret:

1. Google Cloud → Google Auth Platform → Clients → **Create**, copy ID and secret.
2. Supabase → Authentication → Sign In / Providers → Google: switch it on, paste
   the client ID and the secret, Save.
3. Google Auth Platform → Audience says **Testing**: only the listed test users
   can sign in. To open it to everyone, complete the Branding page, then press
   **Publish app**.

## 3. Legal

- Fill in name, email, country and address in `src/lib/legal/details.ts`.
- Have a lawyer read `/legal/privacy` and `/legal/terms`, then set `reviewed: true`.
  Until then the pages say "draft" and stay out of search engines.
- Decide the minimum age (13 now; some EU countries want 16 without a parent).

## 4. On your own phone

The apps have their own screens inside, and get their data from the live site.
So **step 1 comes first**; before it the app only says "No connection".

**Android, free, a few minutes:** on the phone, signed in to GitHub, open the
repository → Actions → *Mobile apps* → the newest green run → download
`RepUp-android-test`, unzip, open the `.apk`, allow the install. A later test
app installs over it; if Android refuses, remove the old one first.

**iPhone, needs the Apple Developer Program (yearly fee), no Mac:**
1. Join at developer.apple.com.
2. App Store Connect → Apps → **+** → New App: iOS, name, bundle id
   `com.repup.app` (register it first under developer.apple.com → Identifiers
   if it is not in the list), SKU `repup`.
3. App Store Connect → Users and Access → Integrations → App Store Connect API
   → create a key with the **Admin** role. It downloads once; keep it safe.
4. GitHub → repository → Settings → Secrets and variables → Actions → add:

| Secret | Value |
| --- | --- |
| `APPSTORE_KEY_BASE64` | the `.p8` file as base64 (`base64 -i AuthKey_….p8`) |
| `APPSTORE_KEY_ID` | the key's ID |
| `APPSTORE_ISSUER_ID` | the Issuer ID above the list of keys |
| `APPLE_TEAM_ID` | developer.apple.com → Membership |

5. GitHub → Actions → *Mobile apps* → Run workflow on `main`. Then App Store
   Connect → TestFlight → add yourself as an internal tester and install with
   the TestFlight app. This upload has never run yet: the first time may need
   a fix.

Never paste these keys in a chat or in the code.

## 5. In the stores

Texts, answers to the forms and the reviewer's note: [store/LISTING.md](../store/LISTING.md).
Pictures: `store/`. The app id `com.repup.app` is decided and can never change
after the first upload. The name "RepUp" must be free in both stores.

**Google:** Play Console account (one fee). New personal accounts must run a
closed test with real testers first; the Play Console shows the current rule.
Create a signing key, back it up somewhere safe, and add the GitHub secrets
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`. A run on `main` then makes `RepUp-play-store`: upload it.

**Apple** wants Sign in with Apple next to Google. In the developer site create
a Services ID and key, enter them in Supabase → Providers → Apple, then set
`NEXT_PUBLIC_APPLE_SIGN_IN=1` in Vercel. The app picks it up by itself. Do this
before sending the app for review; testing on your own phone works without it.

**Will Apple accept it?** Nobody can promise that. The usual reason to refuse
an app like this is "it is only a website" (guideline 4.2). This one has its own
screens, trains without reception, and has reminders, haptics and sharing.

**New versions:** a change to a screen reaches phones with the next store
version; a change on the server at once. Raise the version in
`android/app/build.gradle` (`versionName`) and in the Xcode project
(`MARKETING_VERSION`). **Own domain:** set it in Vercel and as the GitHub
variable `APP_API_URL`, and keep the old address working for older apps.

Afterwards set `NEXT_PUBLIC_APP_STORE_URL` and `NEXT_PUBLIC_PLAY_STORE_URL` in
Vercel; the download buttons appear by themselves.

## 6. Before many people arrive

- Google sign-in: publish it (step 2.3).
- The alarm: watch the repository on GitHub (Watch → Custom → Issues) to get an
  e-mail. GitHub stops the hourly and daily runs after 60 days without a commit;
  the Actions page then shows a button to turn them on again.
- Supabase → Authentication → Attack Protection: a CAPTCHA for anonymous
  sign-ins needs a small code change first; ask for it if fake guests show up.
- Supabase plan: the free one pauses unused projects and has no backups.
- A trainer reads the exercise texts, the Hebrew ones above all
  (`src/lib/i18n/exercises.he.ts`), and the 3D mistakes.
