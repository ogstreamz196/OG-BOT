import { createFileRoute } from "@tanstack/react-router";

// The OG SIGNAL ENGINE on the Boss's PC (signal-engine.server.ts). Public: the starter files (no secrets) and
// pairing (the PC gets its settings once, only after the Boss approves its code). With the engine's key: the
// engine program itself (built from the deployed code) and its version.
const json = (b: unknown, status = 200) =>
  Response.json(b, { status, headers: { "cache-control": "no-store" } });

export const Route = createFileRoute("/api/public/signal-engine")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const file = new URL(request.url).searchParams.get("file");
        // Which engine version the website offers the PC, or why it couldn't be built (no secrets in it).
        if (file === "engine-status") {
          const { engineBuildStatus } = await import("@/lib/signal-engine.server");
          return Response.json(await engineBuildStatus(), {
            headers: { "cache-control": "no-store" },
          });
        }
        const f = await import("@/lib/signal-engine-files");
        const text =
          file === "bootstrap"
            ? f.BOOTSTRAP_JS
            : file === "run"
              ? f.RUN_BAT
              : file === "setup"
                ? f.SETUP_PS1
                : file === "install"
                  ? f.INSTALL_BAT
                  : file === "reconnect"
                    ? f.RECONNECT_BAT
                    : file === "reconnect-setup"
                      ? f.RECONNECT_PS1
                      : file === "pocket"
                        ? f.POCKET_BAT
                        : file === "pocket-setup"
                          ? f.POCKET_PS1
                          : null;
        if (!text) return new Response("Not found", { status: 404 });
        // The installer comes as a file to save (the PC engine panel's Download button links here).
        const save: Record<string, string> =
          file === "install"
            ? { "content-disposition": 'attachment; filename="INSTALL-OG-SIGNAL-ENGINE.bat"' }
            : file === "reconnect"
              ? { "content-disposition": 'attachment; filename="RECONNECT-OG-SIGNAL-ENGINE.bat"' }
              : file === "pocket"
                ? { "content-disposition": 'attachment; filename="SETUP-OG-AI-HELPER.bat"' }
                : {};
        return new Response(file === "bootstrap" ? text : text.replace(/\n/g, "\r\n"), {
          headers: {
            "content-type":
              file === "install" || file === "pocket" || file === "reconnect"
                ? "application/octet-stream"
                : "text/plain; charset=utf-8",
            "cache-control": "no-store",
            ...save,
          },
        });
      },
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const eng = await import("@/lib/signal-engine.server");
        try {
          if (body?.action === "link-start")
            return json(await eng.startLink(supabaseAdmin, body.host));
          if (body?.action === "link-poll")
            return json(await eng.pollLink(supabaseAdmin, body.code, body.poll));
          // The Boss's laptop says it's online (helper-beat.ts; its own random token, no engine key).
          if (body?.action === "helper-beat")
            return json(await eng.helperBeat(supabaseAdmin, body));
          // The PC starter's update report (signal-engine-files.ts `report`): kept with whether its key is good,
          // since a bad key is one of the things it reports.
          if (body?.action === "engine-report")
            return json(
              await eng.engineReport(
                supabaseAdmin,
                body,
                await eng.engineKeyOk(supabaseAdmin, request.headers.get("x-og-engine-key")),
              ),
            );
          const key = request.headers.get("x-og-engine-key");
          if (!(await eng.engineKeyOk(supabaseAdmin, key)))
            return json({ ok: false, reason: "not_paired" }, 401);
          // The hub key for the PC's CoDUB worker (codub-worker.ts), for engines paired before it joined
          // ENGINE_ENV: the same value pairing hands over today, to a paired engine only.
          if (body?.action === "hub-key")
            return json({ ok: true, key: process.env.OG_HUB_SERVICE_KEY || null });
          if (body?.action === "version") {
            const [{ engineHeld }, { schemaName }] = await Promise.all([import("@/lib/site-jobs.server"), import("@/integrations/supabase/db-schema")]);
            if (engineHeld(schemaName(), process.env.ENGINE_UPDATES)) return json({ ok: true, held: true });
          }
          const bundle = await eng.engineBundle();
          if (!bundle) return json({ ok: false, reason: "no_bundle" }, 503);
          if (body?.action === "version") return json({ ok: true, version: bundle.version });
          if (body?.action === "bundle")
            return new Response(bundle.code, {
              headers: {
                "content-type": "text/javascript; charset=utf-8",
                "cache-control": "no-store",
                "x-og-engine-version": bundle.version,
              },
            });
          return json({ ok: false, reason: "bad_action" }, 400);
        } catch {
          return json({ ok: false, reason: "failed" }, 503);
        }
      },
    },
  },
});
