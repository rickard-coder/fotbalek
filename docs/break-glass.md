# Break glass: getting the admin back in

Fotbálek has one admin and signs in with passkeys only. If the admin has lost
every passkey and every signed-in device, nobody can send them a recovery link
from Správa. This is the way back: write a recovery invite for the admin's
account straight into D1, then open it like any recovery link.

Only the owner of the Cloudflare account can do this; it runs against the
production database. Replace every `<…>` placeholder; never commit real values.

## 1. Make a token and its id

The link carries a random token; the database stores only its SHA-256, in
base64url, as the invite id.

```sh
bun -e 'const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""); const token = b64(crypto.getRandomValues(new Uint8Array(32))); const id = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))); console.log(`token: ${token}\nid:    ${id}`)'
```

Keep the `token` to yourself; the `id` goes into the database.

## 2. Find the admin's account id

```sh
bunx wrangler d1 execute fotbalek --remote --command "SELECT id, name FROM user WHERE role = 'admin'"
```

## 3. Insert the recovery invite

The invite is for the admin's account and made by it. It expires in one hour.

```sh
bunx wrangler d1 execute fotbalek --remote --command "INSERT INTO invite (id, kind, user_id, created_by, created_at, expires_at) VALUES ('<id>', 'recovery', '<admin id>', '<admin id>', CAST(unixepoch('subsecond') * 1000 AS INTEGER), CAST(unixepoch('subsecond') * 1000 AS INTEGER) + 3600000)"
```

## 4. Open the link

Open `https://<app host>/pozvanka/<token>` and press **Obnovit přístup**. That
signs the admin in (and lifts a removed access, if there was one); then add a
new passkey when the app asks. The history shows "Obnova účtu: <name>".

## 5. Check

The link works once. Confirm nothing is left open:

```sh
bunx wrangler d1 execute fotbalek --remote --command "SELECT id, kind, expires_at FROM invite WHERE used_at IS NULL AND expires_at > CAST(unixepoch('subsecond') * 1000 AS INTEGER)"
```

If the invite was not used, cancel it in Správa → Otevřené pozvánky, or set its
`expires_at` to now.
