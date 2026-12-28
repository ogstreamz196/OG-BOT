import { expect, it, vi } from "vitest";
import { alertReport, retryReportAlerts } from "./report-alert.server";
import { telegramApi } from "./telegram-api.server";

vi.mock("./telegram-api.server", () => ({ telegramApi: vi.fn() }));

function fixture(chats = ["fake-chat"], installed = true) {
  let next = 0;
  const queue = new Map<number, { body: string; available_at: string }>();
  const db = {
    from(table: string) {
      if (table === "user_roles")
        return { select: () => ({ in: () => ({ data: [{ user_id: "staff" }] }) }) };
      if (table === "profiles")
        return {
          select: () => ({
            in: () => ({ data: chats.map((telegram_chat_id) => ({ telegram_chat_id })) }),
          }),
        };
      expect(table).toBe("report_alerts");
      if (!installed) {
        const missing = { error: { code: "PGRST205" } };
        return {
          insert: () => missing,
          select: () => ({ lte: () => ({ order: () => ({ limit: () => missing }) }) }),
        };
      }
      return {
        insert(row: { body: string }) {
          queue.set(++next, { body: row.body, available_at: new Date().toISOString() });
          return {};
        },
        select: () => ({
          lte: (_: string, now: string) => ({
            order: () => ({
              limit: () => ({
                data: [...queue].filter(([, r]) => r.available_at <= now).map(([id]) => ({ id })),
              }),
            }),
          }),
        }),
        update: ({ available_at }: { available_at: string }) => ({
          eq: (_: string, id: number) => ({
            lte: (_: string, now: string) => ({
              select: () => {
                const row = queue.get(id);
                if (!row || row.available_at > now) return { data: [] };
                row.available_at = available_at;
                return { data: [row] };
              },
            }),
          }),
        }),
        delete: () => ({
          eq: (_: string, id: number) => ({
            eq: (_: string, until: string) => {
              if (queue.get(id)?.available_at === until) queue.delete(id);
              return {};
            },
          }),
        }),
      };
    },
  };
  return Object.assign(db as unknown as Parameters<typeof alertReport>[0], {
    pending: () => queue.size,
  });
}

it.each([1, 2])(
  "delivers once after an outage with %i hourly run(s), then stays quiet",
  async (runs) => {
    const db = fixture();
    const send = vi.mocked(telegramApi).mockReset().mockResolvedValue(null);
    await alertReport(db, "report", "made-up report");
    expect(send).toHaveBeenCalledTimes(2);
    send.mockClear().mockResolvedValue({ ok: true });
    await Promise.all(Array.from({ length: runs }, () => retryReportAlerts(db)));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].text).toBe("made-up report");
    await retryReportAlerts(db);
    expect(send).toHaveBeenCalledTimes(1);
  },
);

it("keeps a failed retry for the following run", async () => {
  const db = fixture();
  const send = vi.mocked(telegramApi).mockReset().mockResolvedValue({ ok: false });
  await alertReport(db, "report", "made-up report");
  await retryReportAlerts(db);
  send.mockClear().mockResolvedValue({ ok: true });
  await retryReportAlerts(db);
  expect(send).not.toHaveBeenCalled();
  vi.useFakeTimers();
  try {
    vi.advanceTimersByTime(3_600_000);
    await retryReportAlerts(db);
  } finally {
    vi.useRealTimers();
  }
  expect(send).toHaveBeenCalledTimes(1);
});

it("does not repeat an alert that already reached one chat", async () => {
  const db = fixture(["first", "second"]);
  const send = vi
    .mocked(telegramApi)
    .mockReset()
    .mockResolvedValue(null)
    .mockResolvedValueOnce({ ok: true });
  await alertReport(db, "report", "made-up report");
  send.mockClear();
  await retryReportAlerts(db);
  expect(send).not.toHaveBeenCalled();
});

it("still tries twice and logs before the queue is installed", async () => {
  const db = fixture(undefined, false);
  const send = vi.mocked(telegramApi).mockReset().mockResolvedValue(null);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await alertReport(db, "report", "made-up report");
    await retryReportAlerts(db);
    expect(send).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith("report alert reached nobody");
  } finally {
    log.mockRestore();
  }
});

it("keeps the queued report while Telegram is still answering", async () => {
  const db = fixture();
  const send = vi.mocked(telegramApi).mockReset().mockResolvedValue(null);
  await alertReport(db, "report", "made-up report");
  let queued = false;
  send.mockImplementationOnce(async () => {
    queued = db.pending() === 1;
    return { ok: true };
  });
  await retryReportAlerts(db);
  expect(queued).toBe(true);
  expect(db.pending()).toBe(0);
});
