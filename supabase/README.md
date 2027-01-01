# The backend of Restobar

One Supabase database serves the website, the phone app and every older version of both.

- `migrations/`: what was changed, in order. Both files are live since 1 January 2027.
- `rollback/`: undoes both. It was tested: afterwards every function and trigger is the same as before.
- `functions/push-dispatch`: delivers alerts to closed phones and browsers. `functions/admin-staff`: staff accounts and PINs.
- `tests/`: load test, profiling data and checks. They only run on local copies, never on the real restaurant.

## How alerts travel

1. Somebody orders, changes, cancels or finishes a dish, in any version of the app.
2. In the same step the database writes the alert for the right people. It cannot get lost when that phone loses its connection.
3. Open apps show it within about a second. For closed ones a queue holds one entry per device, and `push-dispatch` sends it, with up to six tries.
4. Older apps still send their own copy; the database drops it, so nobody is alerted twice. Messages people write get an id starting with `m` and always pass.

Alerts on a closed iPhone work through the website on the Home Screen (Safari, *Share*, *Add to Home Screen*, then *Alerts when closed* in the profile menu).
The native app needs a paid Apple account for that; the queue already supports it (`alerts_on` with an Expo push token).

## What the load test found

Measured on an invented restaurant with 300 staff, 21,600 past orders and 108,000 order lines, on a small local database.

| Question | Found | Done |
|---|---|---|
| N+1 queries | The JSON helpers ran once per row; past orders read lines order by order; one tap on the phone sent 3 to 5 requests | Helpers merge into the query, past orders load together, one tap is one request (`save_changes`) |
| Missing indexes | Dishes in progress, unread alerts | `order_items_active_idx`, `notes_mine_unread_idx` |
| Missing caching | Every screen worked out today's figures itself | Shared for 5 seconds, up to a minute while nothing changes |
| Slow work while you wait | Alerts and push were sent by the phone that saved | Written by the database, delivered from a queue with retries |
| Over-fetching | Everybody received everybody's alerts, and phones the guest book, rota and print jobs | Own alerts only; phones get what they show |
| Connection pool exhaustion | All devices asked again at the same moment after each change | Each waits a random moment, longer when the server is slow |
| Bottleneck | The processor of the database: opening the app read every order line ever sold | Open orders first, then only their lines |

## Run the checks

Needs Docker with a `postgres:17-alpine` container called `restobar-load-db` on a network `restobar-load`, this folder mounted at `/sb`, and a database `filled`
made from `platform.sql`, `baseline.sql` and `seed.sql`.

```bash
supabase/tests/check.sh                                          # same data as before, rules, alerts, queue, access
supabase/tests/run.sh new 100 30 supabase/migrations/*.sql       # load test: 100 devices, 30 seconds
node --test supabase/tests/webpush.test.mjs                      # push encryption and signature
```

`tests/server.mjs` opens the website and the phone app side by side against the local copy.
