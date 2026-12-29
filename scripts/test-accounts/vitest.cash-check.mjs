// Runs cash-check.mjs or video-check.mjs. Kept out of the normal test run: it needs this PC's private database.
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url)).replaceAll("\\", "/");
export default {
  root,
  resolve: { alias: [{ find: /^@\//, replacement: `${root}src/` }] },
  test: {
    include: ["scripts/test-accounts/*-check.mjs"],
    fileParallelism: false,
    hookTimeout: 60_000,
  },
};
