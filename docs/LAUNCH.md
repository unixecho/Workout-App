# Launch checklist

Everything here needs an account, a payment or a decision only the owner can
make. In order. ✋ = nothing works for real users until it is done.

## 1. Put the new version live ✋

The order matters: the new code works with the old database, but the old code
does not work with the new database.

1. ~~Merge the branch into `main`~~ Done 2026-12-31, live on Vercel.
   **Now wake the database:** it did not answer that day. Supabase → RepUp
   project; if it says *paused*, press Restore and wait until it is green.
   If it can't be restored, stop and ask: it needs a new project.
2. Supabase → RepUp project (Frankfurt) → **SQL Editor**. Paste and run, one
   at a time, in this order: `supabase/migrations/0018_security_hardening.sql`,
   `0019_coach.sql`, `0020_nudge_scheduler.sql`, `0021_experience.sql`. Each
   can be run twice safely.
3. Supabase → Authentication → Sign In / Providers: turn on **Allow anonymous
   sign-ins** and **Allow manual linking**. This is what lets people start
   without an account and keep everything when they make one.
4. Supabase → Authentication → URL Configuration → Redirect URLs: add
   `com.repup.app://auth/callback` (sign-in inside the apps).

Until step 2 the holes it closes are open: anyone signed in can add themselves
as a friend, give themselves badges and streaks, or list every user.

## 2. Turn on reminders

Vercel → Project → Settings → Environment Variables, then redeploy:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | the live address, `https://…`, no slash at the end |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | run `npx web-push generate-vapid-keys` once; keep the private one private |
| `VAPID_SUBJECT` | `mailto:` + your contact address |

Then once in the Supabase SQL Editor, with the live address:
`select vault.create_secret('https://YOUR-DOMAIN', 'repup_app_url');`

The iPhone and Android apps schedule their own reminders and need none of this;
it is for people who use the website.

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

- Google sign-in: publish the consent screen in Google Cloud.
- Supabase → Authentication → Attack Protection: a CAPTCHA for anonymous
  sign-ins needs a small code change first; ask for it if fake guests show up.
- Supabase plan: the free one pauses unused projects and has no backups.
- A trainer reads the exercise texts, the Hebrew ones above all
  (`src/lib/i18n/exercises.he.ts`), and the 3D mistakes.
