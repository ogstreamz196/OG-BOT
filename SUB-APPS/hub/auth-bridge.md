# One login for every app (ogstreamz-auth-bridge)

The Boss, 2026-12-02: existing and new users sign in to every app we make, with the bridge (no bulk copy).

| App runs on | Accounts | How OG B0T members get in |
|---|---|---|
| ogbot.co.uk (OG B0T and its sub apps, e.g. Roast Tracks) | OG B0T's (Lovable database) | Already the same accounts |
| The OGSTREAMZ hub (OG VAULT, Padel Rival, Why, OG Stayz, new apps) | The hub's | `ogstreamz-auth-bridge` (below) |

Hub members signing in on ogbot.co.uk is the other direction, `ogstreamz-vault-signin` (AGENTS.md).

## For a new app on the hub

Sign people in with one call instead of `signInWithPassword`:

```ts
const r = await fetch(`${HUB_URL}/functions/v1/ogstreamz-auth-bridge`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ identifier: usernameOrEmail, password }),
}).then((x) => x.json());
if (r.session) await supabase.auth.setSession({ access_token: r.session.access_token, refresh_token: r.session.refresh_token });
else if (r.action === "too_many") showError("Too many tries. Wait 15 minutes.");
else showError("Wrong username or password.");
```

- A hub account signs in as normal (`signed_in`).
- An OG B0T account that isn't in the hub yet: the password is checked with OG B0T, the same account is
  made in the hub (same email or username, same password, same id where possible) and signed in
  (`created`). After that it's an ordinary hub account.
- Usernames follow the website's rule (`<handle>@ogstreamz.app`).
- 5 wrong passwords in a row lock that login for 15 minutes. The answer never says whether an
  account exists.
- If an email is already a hub account with a different password, that hub password is the one that works.

Sign-up in a new hub app is ordinary hub sign-up; those members can use ogbot.co.uk through
`ogstreamz-vault-signin`.
