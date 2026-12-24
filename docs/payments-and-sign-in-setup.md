# Payments and sign-in: what to set up

The code is done. These steps need your own accounts, so they're on you.

## Email sign-in (Supabase)
1. Authentication > Providers: keep **Anonymous** on and turn **Email** on. Leave "Allow new users to sign up" on: phones still start as anonymous sign-ins, and the app never creates an account from the sign-in screen (`shouldCreateUser: false`).
2. Authentication > Email Templates: in **Magic Link** and **Change Email Address**, add the code, `{{ .Token }}`. The app asks for the 6-digit code, not a link. Ready-made bodies are in `supabase/templates/` (paste them in).
3. Set up a custom SMTP sender (Authentication > SMTP). Supabase's built-in sender only handles a few emails an hour.
4. Run `supabase/schema.sql` again. It adds `my_seats`, `set_resting`, `paid_until` and `plan`.

## Payments (RevenueCat + stores)
1. Accounts: Apple Developer ($99 a year, needs a Mac to ship), Google Play Console ($25 once), RevenueCat (free until $2.5k a month).
2. In both stores, make two auto-renewing subscriptions in one group: monthly at $7.99, yearly at $59.
3. In RevenueCat, make one entitlement (`family`) and one offering (`default`) with the monthly and annual packages.
4. Add the RevenueCat public keys to the build: `EXPO_PUBLIC_RC_IOS_KEY`, `EXPO_PUBLIC_RC_ANDROID_KEY`, and `EXPO_PUBLIC_RC_WEB_KEY` if you want web checkout.
5. Webhook: deploy `supabase functions deploy billing-webhook --no-verify-jwt`, then `supabase secrets set BILLING_WEBHOOK_SECRET=<long random string>`. In RevenueCat > Integrations > Webhooks, point it at the function URL and put the same secret in "Authorization header value". Add `BILLING_ALLOW_SANDBOX=1` only while testing.
6. `react-native-purchases` is a native module, so it needs a development build (`eas build --profile development`). It doesn't run in Expo Go.

## How it behaves
- Every family gets a 14-day free trial from the day the table is set.
- After the trial, plates, hearts, alerts and the step keep working for everyone. Only caregivers lose the Sunday report and suggesting a step from it, until someone pays. The parent never sees a price.
- The store knows each family as `family:<folder id>`, never by the join code, so whichever sibling pays covers the whole table.
- Known gap: if two siblings both subscribe and one cancels, that cancellation's end date can overwrite the other's. Rare, but worth handling before launch.

## Check the whole path on your project

`npm run smoke` runs two pretend phones against a real Supabase project: set the table, parent joins, a plate with a photo, hearts and notes, the weekly step, breaks, strangers locked out, a sibling, a new phone, saving an email and signing in with its code, the plan date, download my data, and deleting. Set these first:

- `SUPABASE_URL`, `SUPABASE_ANON_KEY` (required)
- `MAILPIT_URL` to check the email codes (local Supabase only; skipped otherwise)
- `SUPABASE_SERVICE_ROLE_KEY` to check that only the server can set a plan
- `BILLING_WEBHOOK_SECRET` to call the deployed billing-webhook as RevenueCat would

Use a test project, not the live one: it makes real families and sign-ins (it deletes its own meals and seats at the end).

