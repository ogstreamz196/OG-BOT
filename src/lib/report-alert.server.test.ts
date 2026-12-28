import { expect, it, vi } from "vitest";
import { alertReport, retryReportAlerts } from "./report-alert.server";
import { telegramApi } from "./telegram-api.server";

vi.mock("./telegram-api.server", () => ({ telegramApi: vi.fn() }));

function fixture(chats = ["fake-chat"], installed = true) {
  let next = 0;
  const queue = new Map<number, string>();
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
          select: () => ({ order: () => ({ limit: () => missing }) }),
        };
      }
      return {
        insert(row: { body: string }) {
          queue.set(++next, row.body);
          return {};
        },
        select: () => ({
          order: () => ({ limit: () => ({ data: [...queue.keys()].map((id) => ({ id })) }) }),
        }),
        delete: () => ({
          eq: (_: string, id: number) => ({
            select: () => {
              const body = queue.get(id);
              return { data: queue.delete(id) ? [{ body, report_id: "report" }] : [] };
            },
          }),
        }),
      };
    },
  };
  return db as unknown as Parameters<typeof alertReport>[0];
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
