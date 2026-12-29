import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { alertReport, retryReportAlerts } from "./report-alert.server";
import { telegramApi } from "./telegram-api.server";

vi.mock("./telegram-api.server", () => ({ telegramApi: vi.fn() }));

function fixture(chats = ["fake-chat"], installed = true) {
  let next = 0;
  const queue = new Map<number, { report_id: string; body: string; available_at: string }>();
  const outage = { inserts: 0 };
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
        insert(row: { report_id: string; body: string; available_at: string }) {
          if (outage.inserts-- > 0) return { error: { code: "57014" } };
          queue.set(++next, { ...row });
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
          eq: (column: string, id: number | string) => {
            if (column === "report_id") {
              for (const [key, r] of queue) if (r.report_id === id) queue.delete(key);
              return {};
            }
            return {
              eq: (_: string, until: string) => {
                if (queue.get(id as number)?.available_at === until) queue.delete(id as number);
                return {};
              },
            };
          },
        }),
      };
    },
  };
  return Object.assign(db as unknown as Parameters<typeof alertReport>[0], {
    pending: () => queue.size,
    outage,
  });
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
/** The next hourly run: past the lease that protects a send still in progress. */
const nextHour = () => vi.advanceTimersByTime(3_600_000);

it.each([1, 2])(
  "delivers once after an outage with %i hourly run(s), then stays quiet",
  async (runs) => {
    const db = fixture();
    const send = vi.mocked(telegramApi).mockReset().mockResolvedValue(null);
    await alertReport(db, "report", "made-up report");
    expect(send).toHaveBeenCalledTimes(2);
    send.mockClear().mockResolvedValue({ ok: true });
    nextHour();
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
  nextHour();
  await retryReportAlerts(db);
  expect(send).toHaveBeenCalledTimes(4);
  send.mockClear().mockResolvedValue({ ok: true });
  await retryReportAlerts(db);
  expect(send).not.toHaveBeenCalled();
  nextHour();
  await retryReportAlerts(db);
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
  nextHour();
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
  nextHour();
  send.mockImplementationOnce(async () => {
    queued = db.pending() === 1;
    return { ok: true };
  });
  await retryReportAlerts(db);
  expect(queued).toBe(true);
  expect(db.pending()).toBe(0);
});

it("sends an alert whose server stopped before the first send finished", async () => {
  const db = fixture();
  const send = vi.mocked(telegramApi).mockReset();
  send.mockImplementation(() => new Promise(() => {}));
  void alertReport(db, "report", "made-up report");
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  expect(db.pending()).toBe(1);
  // While that send may still be going, nobody else sends it.
  await retryReportAlerts(db);
  expect(send).toHaveBeenCalledTimes(1);
  send.mockClear().mockResolvedValue({ ok: true });
  nextHour();
  await retryReportAlerts(db);
  expect(send).toHaveBeenCalledTimes(1);
  expect(db.pending()).toBe(0);
});

it("queues a failed alert even when the first try at queueing failed", async () => {
  const db = fixture();
  db.outage.inserts = 1;
  const send = vi.mocked(telegramApi).mockReset().mockResolvedValue(null);
  await alertReport(db, "report", "made-up report");
  expect(db.pending()).toBe(1);
  send.mockClear().mockResolvedValue({ ok: true });
  nextHour();
  await retryReportAlerts(db);
  expect(send).toHaveBeenCalledTimes(1);
});

it("leaves nothing queued after a normal delivery", async () => {
  const db = fixture();
  vi.mocked(telegramApi).mockReset().mockResolvedValue({ ok: true });
  await alertReport(db, "report", "made-up report");
  expect(db.pending()).toBe(0);
});
