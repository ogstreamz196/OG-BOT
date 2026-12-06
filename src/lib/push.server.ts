// Sending app notifications through the hub (Edge Function ogstreamz-push, app "og_bot"). Never throws and
// never holds anything up: a missing hub key or a slow hub just means no notification.
import type { PushMessage } from "./push";

export const PUSH_APP = "og_bot";

export async function pushCall<T = unknown>(body: Record<string, unknown>): Promise<T | null> {
  try {
    const { hubFunctionJson } = await import("./ai-keys.server");
    const r = await hubFunctionJson<T>("ogstreamz-push", { app: PUSH_APP, ...body }, 10_000);
    return r && r.status === 200 ? r.body : null;
  } catch {
    return null;
  }
}

/** Sends to every member who wants this kind, or only to `userIds`. */
export async function pushSend(m: PushMessage, userIds?: string[]): Promise<void> {
  if (userIds && !userIds.length) return;
  await pushCall({ action: "send", ...m, ...(userIds ? { user_ids: userIds } : {}) });
}
