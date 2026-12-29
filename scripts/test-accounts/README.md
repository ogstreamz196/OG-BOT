# Test accounts

Try the site as each kind of person at once, on this PC only. The accounts live in the PC's own private database (the
WSL box `og-db`), never on the live site, and have no password.

| Who    | Address                                  | What they are                           |
| ------ | ---------------------------------------- | --------------------------------------- |
| guest  | http://guest.localhost:5301/__as/guest   | not signed up                           |
| new    | http://new.localhost:5301/__as/new       | just joined, never asked their birthday |
| member | http://member.localhost:5301/__as/member | normal member on the trial              |
| pro    | http://pro.localhost:5301/__as/pro       | OG B0T PRO                              |
| boss   | http://boss.localhost:5301/__as/boss     | Boss controls                           |

Each address keeps its own sign-in, so all five can be open together.

1. Keep the database awake: `C:\OG-DB\START-OG-DB.bat`, or `wsl -d og-db -u root --exec sleep 14400`.
2. First time only: `node scripts/test-accounts/accounts.mjs create` (`remove` deletes just these accounts).
3. `node node_modules/vite/bin/vite.js dev --configLoader runner --config scripts/test-accounts/vite.test-accounts.mjs`
4. Open the addresses above. To check pages for overflow, broken pictures and errors, load `/__check.js` in the tab, run
   `SWEEP(['/store', '/signals'])`, and read `RES` once `DONE` is true.

- A sub app: add `?subapp=og-signals` (or another id from `src/sub-apps/registry.ts`).
- Nothing real can happen: no Telegram, Stripe or AI keys are loaded. So real payments, songs and bot replies can't be
  tried here, and the database starts empty.
- Running it rewrites `src/routeTree.gen.ts`: `git checkout -- src/routeTree.gen.ts` before committing.
- O.G CA$H end to end (mint, spend, same order twice, too little, refund twice, wrong key, receipt twice, daily limit):
  `node node_modules/vitest/vitest.mjs run --config scripts/test-accounts/vitest.cash-check.mjs cash-check`. It takes back what it mints.
- Track to music video end to end (order, double tap, refund, consent, YouTube yes and taken back, another member):
  the same command with `video-check` at the end. It removes what it makes.
