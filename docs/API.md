# API contract — v0.2 pilot
All routes POST, application/json, same-origin only. JSON error {error: string}. Response cache-control no-store. Owner operations require HTTP-only cookies established by Supabase Auth through server. Client guest operations take opaque 64-hex token. Never send token in URL query; app uses URL fragment. No arbitrary upstream URL/path.

| /api/ | body | returns |
|---|---|---|
| login / signup | email, password | user {id,email} or confirmationRequired |
| session | {} | user or null |
| logout | {} | ok |
| projects | {} | array of owner projects (pilot limit 100) |
| create | name, client | owner project |
| client | token | redacted guest view |
| save | id or token, answers, expectedRevision | updated owner or guest project |
| approve | token, approver, expectedRevision | locked guest project |
| reopen | id,note,fee,expectedRevision | new version owner project |
| assess / revision | id,record,expectedRevision | owner project |
| rotate / revoke | id | owner project with invite state |

Project status draft/locked. revision_no increments on save, approve, reopen, assess and revision. expectedRevision must be from latest server response. A stale mutation returns 409. Do not automatically retry mutating requests after a network timeout; refresh project first. Token rotations change only invitation credential, not brief revision. Invite expires after 14 days, and prior tokens are not accepted. BFF uses low-privilege key and role-level checks enforced at SQL layer.

Design threat boundaries: browser (untrusted input), API cookie + origin guard, upstream (trusted origin/low privilege but response untrusted), Postgres owner/token access control, shareable client link (capability). No service_role key necessary. POST login routes depend on Supabase auth rate limits. Additional distributed throttling and verified retention/deletion policies required before public launch.
