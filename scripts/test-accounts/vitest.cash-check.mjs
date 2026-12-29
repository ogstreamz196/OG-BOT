// Runs cash-check.mjs by itself. Kept out of the normal test run: it needs this PC's private database.
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url)).replaceAll("\\", "/");
export default {
  root,
  resolve: { alias: [{ find: /^@\//, replacement: `${root}src/` }] },
  test: { include: ["scripts/test-accounts/cash-check.mjs"], hookTimeout: 60_000 },
};
