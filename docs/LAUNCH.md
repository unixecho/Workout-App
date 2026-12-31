# Launch checklist

Everything here needs an account, a payment or a decision only the owner can
make. In order. ✋ = nothing works for real users until it is done.

## 1. Put the new version live ✋

The order matters: the new code works with the old database, but the old code
does not work with the new database.

1. Merge the branch into `main` and wait for Vercel to show **Ready**.
2. Supabase → RepUp project (Frankfurt) → **SQL Editor**. Paste and run, one
   at a time: `supabase/migrations/0018_security_hardening.sql`,
   `0019_coach.sql`, `0020_nudge_scheduler.sql`. Each can be run twice safely.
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

## 4. Stores

**Decide before the first upload; they can never change after it:** the app id
`com.repup.app`. The name "RepUp" must also be free in both stores.

Accounts: Apple Developer Program (yearly fee) and Google Play Console (one
fee). New personal Google accounts must run a closed test with real testers
before going public; check the current rule in the Play Console.

**Apple requires** Sign in with Apple next to Google. In the Apple Developer
site create a Services ID and key, enter them in Supabase → Providers → Apple,
then set `NEXT_PUBLIC_APPLE_SIGN_IN=1` in Vercel.

**Own domain:** set it in Vercel, then in GitHub → Settings → Variables add
`CAP_SERVER_URL` with it, so the apps open it. Do this before the first upload.

**Android:** GitHub → Actions → *Mobile apps* → latest run → download
`RepUp-android-test` and open it on an Android phone. For the store, create a
signing key, back it up somewhere safe, and add the GitHub secrets
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD`. A run on `main` then makes `RepUp-play-store`.

**iPhone:** needs a Mac with Xcode, or a build service. On a Mac:
(Node 24 or newer) `npm ci && npx cap sync ios && npx cap open ios`, choose your team, Product → Archive.

**Store forms:**
- Privacy page `/legal/privacy`; account deletion page `/legal/delete-account`.
- Data collected: name, email, user id, body measurements, workouts and
  nutrition logs. Linked to the person, for the app to work. No tracking, no ads.
- Category Health & Fitness. Not a medical device.
- Review note: "No account needed: tap Start free. Delete everything from
  Profile → Delete my data."

**Risk to know about:** both apps show the live site inside a native shell.
Apple sometimes rejects apps that are only a website (guideline 4.2). What
makes this one more: local reminders, haptics, native sharing, the offline
screen, native sign-in. If it is rejected, those are the answer.

Afterwards set `NEXT_PUBLIC_APP_STORE_URL` and `NEXT_PUBLIC_PLAY_STORE_URL` in
Vercel; the download buttons appear by themselves.

## 5. Before many people arrive

- Google sign-in: publish the consent screen in Google Cloud.
- Supabase → Authentication → Attack Protection: a CAPTCHA for anonymous
  sign-ins needs a small code change first; ask for it if fake guests show up.
- Supabase plan: the free one pauses unused projects and has no backups.
- A trainer reads the exercise texts, the Hebrew ones above all
  (`src/lib/i18n/exercises.he.ts`), and the 3D mistakes.
