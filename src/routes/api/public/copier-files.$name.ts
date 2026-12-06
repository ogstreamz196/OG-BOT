import { createFileRoute } from "@tanstack/react-router";
import copier from "../../../../tools/mt5-copier/og_copier.py?raw";
import requirements from "../../../../tools/mt5-copier/requirements.txt?raw";
import {
  STARTER_NAME,
  ZIP_FOLDER,
  ZIP_NAME,
  starterBat,
  universalReadMe,
} from "@/lib/copier-starter";
import { appShortcut, universalConfig } from "@/lib/copier-link";
import { zipStore } from "@/lib/zip-store";

// The OG SIGNAL BOT copier's files for members who bought a token (their
// /copier page links here), served straight from tools/mt5-copier so they
// always get the current version (the 2%/1% lot cap included). Public: the
// files hold no secret; the token on the member's page is the access.
const FILES: Record<string, { body: string; type: string }> = {
  "og_copier.py": { body: copier, type: "text/x-python; charset=utf-8" },
  "requirements.txt": { body: requirements, type: "text/plain; charset=utf-8" },
  // The one-click starter (copier-starter.ts, the Boss, 2026-12-04): installs Python and the packages if
  // they're missing, starts with Windows, runs the copier and restarts it if it stops.
  "start_og_signal_bot.bat": { body: starterBat(), type: "application/x-bat; charset=utf-8" },
  // The same starter under the name the bot's self-update asks for.
  "starter.bat": { body: starterBat(), type: "application/x-bat; charset=utf-8" },
};

/**
 * Everything in one zip, the same for everyone (the Boss, 2026-12-04: "make the download files in 1 zip ...
 * a universal zip file"): no token inside; the bot connects itself from the member's dashboard
 * (copier-link.ts).
 */
function universalZip(): Uint8Array<ArrayBuffer> {
  return zipStore([
    { name: `${ZIP_FOLDER}/${STARTER_NAME}`, text: starterBat() },
    { name: `${ZIP_FOLDER}/README.txt`, text: universalReadMe() },
    { name: `${ZIP_FOLDER}/config.ini`, text: universalConfig() },
    { name: `${ZIP_FOLDER}/og_copier.py`, text: copier },
    { name: `${ZIP_FOLDER}/requirements.txt`, text: requirements },
    { name: `${ZIP_FOLDER}/Open OG Signals.url`, text: appShortcut() },
  ]);
}

/** sha256 (hex) of a text's UTF-8 bytes, as og_copier.py hashes the file it downloads. */
async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// What the bot's self-update compares itself with (og_copier.py update_available, the Boss, 2026-12-06):
// the hash of the current og_copier.py and requirements.txt. No version numbers to bump by hand.
let versionBody: Promise<string> | null = null;
function versionJson(): Promise<string> {
  versionBody ??= (async () =>
    JSON.stringify({
      copier: await sha256Hex(copier),
      requirements: await sha256Hex(requirements),
      starter: await sha256Hex(starterBat()),
    }))();
  return versionBody;
}

export const Route = createFileRoute("/api/public/copier-files/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (params.name === ZIP_NAME)
          return new Response(universalZip(), {
            headers: {
              "content-type": "application/zip",
              "content-disposition": `attachment; filename="${ZIP_NAME}"`,
              "cache-control": "public, max-age=300",
            },
          });
        if (params.name === "version.json")
          return new Response(await versionJson(), {
            headers: {
              "content-type": "application/json",
              "cache-control": "public, max-age=60",
            },
          });
        const file = FILES[params.name];
        if (!file) return new Response("Not found", { status: 404 });
        return new Response(file.body, {
          headers: {
            "content-type": file.type,
            "content-disposition": `attachment; filename="${params.name}"`,
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});
