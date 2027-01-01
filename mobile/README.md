# Restobar for iPhone and Android

The staff app for [restobar.iziker.com](https://restobar.iziker.com), built with Expo SDK 58.

**Linked to the web app.** It uses the same database, staff accounts, PINs and roles. An order taken on the phone shows up on the web,
and the other way round, usually within a second. `tests/rules.test.mjs` checks that both use the same settings.

| Role | Screens |
|---|---|
| Waiter | Floor, Orders, Bookings |
| Kitchen | Kitchen, Floor, Menu |
| Bar | Bar, Floor, Menu |
| Admin | Manage, and all of the above |

*Manage* is the admin dashboard: what is happening now, figures for up to 90 days, menu and stock, staff accounts and PINs, past orders, messages to the team
and happy hour. Shifts, calendar, floor layout, printing and the guest book stay in the web app; *My account* links to it. The backend is described in [`supabase/`](../supabase/README.md).

## Run it on your iPhone

```bash
npm install
npm start
```

- **Without an account:** open `http://<this Mac's address>:8081` in Safari, on the same Wi-Fi.
- **As an app:** install *Expo Go*, sign in to the same free Expo account there and with `npx expo login`, then scan the code.

*Try it with sample data* on the first screen opens a made-up restaurant that sends nothing anywhere. Use it for testing:
**signing in with a real name works on the real restaurant.**

## Install it as a real app

Every push to a feature branch that changes `mobile/` builds `Restobar.ipa` (GitHub, *Actions*, *iPhone app*, *Artifacts*). Install it with AltServer: iPhone on the cable,
hold **Option**, click the AltServer icon in the menu bar, choose **Sideload .ipa**. With a free Apple ID it works for 7 days, then install it again.

## How it is put together

- `src/core/rules.mjs`: what each role may do, planned as a list of database changes. No screens, no network. The database checks the same rules again.
- `src/core/store.js`: shows a change at once, saves it, and takes it back if saving fails.
- `src/core/backend.js`: the live database, and the sample mode.
- `src/app/`: the screens (Expo Router). `src/ui/`: the shared look.

```bash
npm test         # rules
npm run check    # builds the iPhone and web versions
```

## Not included yet

- Ringing after the app was swiped away or the phone was restarted. Until it is opened again it hears nothing; about four minutes later a message on the phone says so. Real push needs a paid Apple developer account.

While somebody is signed in, the app rings with the phone locked too. It keeps itself running by playing a sound nobody can hear (`src/core/ring.js`). Apple does not accept that in the App Store: use real push before publishing there.
- Printing from the phone. It works only when the web app's printing is set to the printer bridge.
