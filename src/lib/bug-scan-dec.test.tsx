// Bug scan of 29 Dec 2026 (BUGS-1): each fault's failure, called through the real server functions with a made-up
// database, so it can't come back.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { parseListing } from "./sports-listing";

vi.setConfig({ testTimeout: 60_000 }); // the first import of a server file is slow on a busy PC

type Answer = { data?: unknown; count?: number; error?: { message: string; code?: string } | null };
const fake = vi.hoisted(() => ({
  /** What each read or write of a table answers, by "table.action". */
  answers: {} as Record<string, unknown>,
  calls: [] as string[],
  band: null as string | null,
  native: false,
  sent: [] as unknown[],
}));

function table(name: string) {
  let action = "select";
  const q: Record<string, unknown> = {};
  const chain = new Proxy(q, {
    get(_t, key: string) {
      if (key === "then") {
        const call = `${name}.${action}`;
        fake.calls.push(call);
        const a = { data: null, count: 0, error: null, ...(fake.answers[call] as Answer) };
        return (ok: (v: unknown) => unknown) => Promise.resolve(a).then(ok);
      }
      return () => {
        if (["insert", "update", "delete", "upsert"].includes(key)) action = key;
        return chain;
      };
    },
  });
  return chain;
}
const db = {
  from: table,
  rpc: async (name: string) => {
    fake.calls.push(`rpc.${name}`);
    return { data: null, error: null, ...(fake.answers[`rpc.${name}`] as Answer) };
  },
};

type Handler = (o: unknown) => unknown;
vi.mock("@tanstack/react-start/server-rpc", () => ({
  createServerRpc: (_: unknown, f: Handler) => f,
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let check = (v: unknown) => v;
    const b = {
      middleware: () => b,
      validator: (f: typeof check) => ((check = f), b),
      // The site's build passes its own wrapper first and the real handler second.
      handler: (first: Handler, real?: Handler) => {
        const run = async (o?: { data?: unknown }) =>
          (real ?? first)({ data: check(o?.data), context: { userId: "me", supabase: db } });
        return Object.assign(run, { __executeServer: run });
      },
    };
    return b;
  },
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (o: unknown) => ({ options: o }),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/age.server", () => ({ ageBand: async () => fake.band }));
vi.mock("@/lib/guest-age.server", () => ({ guestPassOk: (_: string, p: string) => p === "good" }));
vi.mock("@/lib/sports-guide.server", () => ({
  sendTelegramText: async (...a: unknown[]) => (fake.sent.push(a), true),
  sweepDeletedSportsGuidePosts: async () => 0,
}));
vi.mock("@/lib/telegram-api.server", () => ({ telegramApi: async () => ({ ok: true }) }));
vi.mock("@/lib/pro-ending.server", () => ({ remindProEnding: async () => 0 }));
vi.mock("@/lib/report-alert.server", () => ({ retryReportAlerts: async () => {} }));
vi.mock("@/lib/insult-video.server", () => ({
  endOverdue: async () => 0,
  finishForgetting: async () => 0,
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => fake.native } }));

/** A file's server functions. With the site's own vite config the handlers live in its "split" half, renamed. */
async function serverFns<T>(file: string): Promise<T> {
  const mod = (await import(`./${file}.functions.ts?tss-serverfn-split`)) as Record<
    string,
    unknown
  >;
  return Object.fromEntries(
    Object.entries(mod).map(([k, v]) => [k.replace(/_createServerFn_handler$/, ""), v]),
  ) as T;
}

const down = { error: { message: "down" } };
const guestId = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  Object.assign(fake, { answers: {}, calls: [], band: null, native: false, sent: [] });
});

describe("the 0G F0RUM's best line and ranks are 18+ like the room", () => {
  it.each([null, "child", "teen"])("nothing is read for %s", async (band) => {
    fake.band = band;
    const { getRoastOfTheDay, getBattleLeaderboard } =
      await serverFns<typeof import("./community.functions")>("community");
    await expect(getRoastOfTheDay()).rejects.toThrow(/isn't available/);
    await expect(getBattleLeaderboard()).rejects.toThrow(/isn't available/);
    expect(fake.calls).toEqual([]);
  });
  it("adults still get them", async () => {
    fake.band = "adult";
    fake.answers["community_messages.select"] = {
      data: { id: "1", content: "made up", display_name: "Sample", score_tenths: 7 },
    };
    const { getRoastOfTheDay, getBattleLeaderboard } =
      await serverFns<typeof import("./community.functions")>("community");
    expect(await getRoastOfTheDay()).toMatchObject({ roast: { content: "made up" } });
    expect(await getBattleLeaderboard()).toEqual({ rows: [] });
  });
});

describe("a visitor's 0G F0RUM", () => {
  const post = async (content: string, pass = "good") =>
    (await serverFns<typeof import("./community.functions")>("community")).postGuestBattleMessage({
      data: { guestId, content, pass },
    });
  it("without a good pass nothing is read or saved", async () => {
    const { listGuestBattleMessages, getGuestBattleExtras } =
      await serverFns<typeof import("./community.functions")>("community");
    for (const pass of ["", "true", "adult"]) {
      await expect(post("made up", pass)).rejects.toThrow(/isn't available/);
      await expect(listGuestBattleMessages({ data: { guestId, pass } })).rejects.toThrow();
      await expect(getGuestBattleExtras({ data: { guestId, pass } })).rejects.toThrow();
    }
    expect(fake.calls).toEqual([]);
  });
  it("a private key is stopped before anything is saved", async () => {
    await expect(post(`mine is sk_live_${"aB3".repeat(8)}`)).rejects.toThrow(/private key/);
    expect(fake.calls).toEqual([]);
  });
  it("a count that can't be read never gives the free lines back", async () => {
    fake.answers["community_messages.select"] = down;
    await expect(post("made up")).rejects.toThrow(/Try again/);
    expect(fake.calls).not.toContain("community_messages.insert");
    const { listGuestBattleMessages } =
      await serverFns<typeof import("./community.functions")>("community");
    await expect(listGuestBattleMessages({ data: { guestId, pass: "good" } })).rejects.toThrow(
      /Try again/,
    );
  });
});

it("a cleared room isn't shown again when the clear can't be read", async () => {
  fake.band = "adult";
  fake.answers["community_messages.select"] = { data: { created_at: "2026-12-01T00:00:00Z" } };
  fake.answers["community_history_clears.select"] = down;
  const { listCommunityMessages } =
    await serverFns<typeof import("./community.functions")>("community");
  await expect(listCommunityMessages()).rejects.toThrow(/didn't load/);
  // The table isn't there yet: nothing was ever cleared, and the room still opens.
  fake.answers["community_messages.select"] = { data: [] };
  fake.answers["community_history_clears.select"] = { error: { message: "no", code: "PGRST205" } };
  expect(await listCommunityMessages()).toEqual({ messages: [] });
});

describe("Sports Guide", () => {
  it("never offers the unlock with a made-up balance or price", async () => {
    fake.answers["rpc.has_sports_guide_access"] = { data: false };
    const { getSportsGuideHub } =
      await serverFns<typeof import("./sports-guide.functions")>("sports-guide");
    for (const t of ["profiles", "store_items"]) {
      fake.answers[`${t}.select`] = down;
      await expect(getSportsGuideHub()).rejects.toThrow(/didn't load/);
      delete fake.answers[`${t}.select`];
    }
    expect(await getSportsGuideHub()).toMatchObject({ owned: false });
  });
  it("a reminder that didn't come off isn't shown as off", async () => {
    const toggle = async () =>
      (
        await serverFns<typeof import("./sports-guide.functions")>("sports-guide")
      ).toggleSportsGuideReminder({
        data: { postId: guestId, leadMinutes: 15 },
      });
    fake.answers["rpc.has_sports_guide_access"] = down;
    await expect(toggle()).rejects.toThrow(/Couldn't change/); // not "Unlock Sports Guide first"
    fake.answers["rpc.has_sports_guide_access"] = { data: true };
    fake.answers["sports_guide_reminders.select"] = { data: { id: "r" } };
    fake.answers["sports_guide_reminders.delete"] = down;
    await expect(toggle()).rejects.toThrow(/Couldn't change/);
    delete fake.answers["sports_guide_reminders.delete"];
    expect(await toggle()).toEqual({ on: false });
  });
  it("reminders stay due when who to send them to can't be read", async () => {
    fake.answers["rpc.verify_song_retry_token"] = { data: true };
    fake.answers["sports_guide_reminders.select"] = {
      data: [{ id: "r", user_id: "u", post: { raw_text: "Sample v Sample", event_time: "20:00" } }],
    };
    fake.answers["sports_guide_reminders.update"] = { data: [{ id: "r" }] };
    fake.answers["profiles.select"] = down;
    const { Route } = await import("@/routes/api/public/sports-guide-reminders");
    const run = (
      Route as unknown as {
        options: { server: { handlers: { POST: (o: { request: Request }) => Promise<Response> } } };
      }
    ).options.server.handlers.POST;
    const go = async () =>
      (await run({ request: new Request("https://example.invalid", { method: "POST" }) })).json();
    expect(await go()).toMatchObject({ ok: true, sent: 0 });
    expect(fake.calls).not.toContain("sports_guide_reminders.update");
    fake.answers["profiles.select"] = { data: [{ id: "u", telegram_chat_id: 1 }] };
    expect(await go()).toMatchObject({ sent: 1 });
    expect(fake.sent).toHaveLength(1);
  });
  it("a day or time that doesn't exist is no kick-off, not another day", () => {
    const at = (line: string) =>
      parseListing({
        id: "1",
        raw_text: line,
        posted_at: "2026-02-20T09:00:00Z",
        telegram_message_id: 1,
      }).fixtures[0];
    for (const l of [
      "DAZN 01: A vs. B 02-31 19:45 GMT",
      "DAZN 01: A vs. B 02-21 25:00 GMT",
      "EPL01: A 14:00 B 31/2",
      "EPL01: A 14:75 B 21/2",
    ])
      expect(at(l)).toMatchObject({ at: null });
    expect(at("DAZN 01: A vs. B 02-21 19:45 GMT")?.at?.toISOString()).toBe(
      "2026-02-21T19:45:00.000Z",
    );
    expect(at("EPL01: A 14:00 B 21/2")?.at?.toISOString()).toBe("2026-02-21T14:00:00.000Z");
  });
});

it("settings that can't be read are an error, never 'signals are on'", async () => {
  const { getPublicAppSettings } =
    await serverFns<typeof import("./public-settings.functions")>("public-settings");
  fake.answers["app_settings.select"] = down;
  await expect(getPublicAppSettings()).rejects.toThrow(/Try again/);
  fake.answers["app_settings.select"] = { data: [{ key: "signals_portal_enabled", value: false }] };
  expect(await getPublicAppSettings()).toMatchObject({ signals_portal_enabled: false });
});

it("cards for our other sites are real links; the rest stay buttons", async () => {
  const { ModeCard } = await import("@/components/welcome/ModeCard");
  const base = {
    image: "x.webp",
    imageAlt: "",
    eyebrow: "",
    title: "",
    description: "",
    cta: "Go",
  };
  const link = renderToString(<ModeCard {...base} href="https://example.invalid" />);
  expect(link).toMatch(/<a [^>]*href="https:\/\/example.invalid"/);
  expect(link).toMatch(/target="_blank"/);
  expect(link).toMatch(/rel="noopener noreferrer"/);
  expect(link).not.toContain("<button");
  expect(renderToString(<ModeCard {...base} onClick={() => {}} />)).toContain('type="button"');
});
