# ARAH database security (snapshot 2026-12-09)

Checked read-only with the Supabase security advisor and `pg_policy`. Project: `czyaenuymmhkitfnuehg`.

## Row Level Security

RLS is on for every table in `public`.

| Table                                             | Who can do what                                                                                     |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `vault_items`                                     | Signed-in user: read/insert/update/delete own rows, only while `arah_has_commercial_access` is true |
| `vault_subscriptions`                             | Same rules as `vault_items` (added by `20261228_vault_subscriptions.sql`)                           |
| `vault_profiles`                                  | Signed-in user: read/insert/update/delete own row                                                   |
| `user_activity`                                   | Signed-in user: read/insert/update own row                                                          |
| `entitlements`                                    | Signed-in user: read own rows                                                                       |
| `announcement_reads`                              | Signed-in user: read/insert/update own rows                                                         |
| `announcements`                                   | Signed-in user: read published ones                                                                 |
| `app_settings`                                    | Signed-in user: read                                                                                |
| `payments`, `support_tickets`, `admin_audit_logs` | No policies: only edge functions (service role) can touch them                                      |

## Advisor notes (accepted for now)

-   `handle_arah_new_user()` is executable by `anon`/`authenticated`. It is a trigger function, so it cannot be called through the API. Safe.
-   `submit_support_ticket(...)` is open to `anon` on purpose (support form for people who cannot log in).
-   `arah_has_commercial_access(uuid)` must stay executable by `authenticated`: the `vault_items` policies call it.
-   Leaked password protection (HaveIBeenPwned) is off. It is a toggle in Supabase Auth settings.

## Edge function CORS

`admin-api`, `license-api` and `vault-recovery` answer any origin (`*`). Every call still needs the user's
login token, which other sites cannot read, so this is left as is.

## Web security headers

See `_headers` in the repo root (CSP, frame blocking, HSTS, etc.), served by Cloudflare Pages.

## Notifikasi (web push)

-   `push_subscriptions`: RLS, user hanya bisa membaca/menghapus perangkatnya sendiri; simpan lewat RPC `save_push_subscription` (security definer).
-   `push-send` (edge function): admin JWT untuk tes, atau header `x-cron-secret` untuk jadwal harian. Rahasia jadwal disimpan di Supabase Vault (`push_cron_secret`) dan dicek lewat `push_cron_secret_matches` (hanya service_role).
-   Kunci VAPID ada di secret edge function (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), tidak di repo.
