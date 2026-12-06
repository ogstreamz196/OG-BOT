// Server side of the remote screen (remote-screen.ts has the shared shapes). Two jobs: (1) carry a small
// queue of screen commands to the member's bot (take a frame; apply these input events), delivered on the
// bot's own authenticated feed; (2) hand out short-lived signed links so a frame's JPEG moves straight from
// the bot to the browser through the hub's private "copier-transit" bucket (the same bucket remote files
// use), never through the database or the feed.
//
// Everything is partitioned by the member's key id. There's no on/off switch: a frame is only ever taken
// when the dashboard asks for one, so nothing happens unless the member is on the Remote screen page.

import type { InputEvent } from "./remote-screen";

type Admin = any;

const QUEUE = (id: string) => `copier.rds.q.${id}`;
/** A command the bot hasn't collected is dropped after this long (frames go stale fast). */
const CMD_TTL_MS = 30_000;

export type ScreenCommand =
  { id: string; op: "frame"; url: string } | { id: string; op: "input"; events: InputEvent[] };

type Queued = ScreenCommand & { at: number };

async function readQueue(admin: Admin, id: string): Promise<Queued[]> {
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", QUEUE(id))
    .maybeSingle();
  const raw = (data as { value?: string } | null)?.value;
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Queued[];
  } catch {
    return [];
  }
}

export async function enqueueScreen(admin: Admin, id: string, cmd: ScreenCommand): Promise<void> {
  const q = (await readQueue(admin, id)).filter((c) => Date.now() - c.at < CMD_TTL_MS).slice(-8);
  q.push({ ...cmd, at: Date.now() });
  await admin
    .from("site_content")
    .upsert(
      { key: QUEUE(id), value: JSON.stringify(q), updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
}

/** The bot's pending screen commands, cleared as they're handed over (delivered once). */
export async function takeScreenCommands(admin: Admin, id: string): Promise<ScreenCommand[]> {
  const q = await readQueue(admin, id);
  if (q.length === 0) return [];
  await admin.from("site_content").delete().eq("key", QUEUE(id));
  return q
    .filter((c) => Date.now() - c.at < CMD_TTL_MS)
    .map(({ at: _at, ...cmd }) => cmd as ScreenCommand);
}
