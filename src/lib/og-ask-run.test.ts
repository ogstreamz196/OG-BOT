import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askState,
  clearAskError,
  loadThread,
  onAnswer,
  runAsk,
  saveThread,
  stopAsk,
  unanswered,
} from "./og-ask-run";
import { keepChat, openChatId, readHistory, setOpenChat } from "./og-history";

const uid = "member";
const q = { role: "user" as const, content: "What's the capital of France?" };
const reply = (text: string) => ({ reply: text, coin_balance: 0 });

/** An answer the test finishes by hand. */
function slow() {
  let done!: (text: string) => void;
  let fail!: (e: Error) => void;
  let say!: (d: string) => void;
  const run = runAsk({
    uid,
    send: (onDelta) =>
      new Promise((ok, no) => {
        say = onDelta;
        done = (t) => ok(reply(t));
        fail = no;
      }),
    toContent: (r) => r.reply,
    errorText: (e) => `oops: ${(e as Error).message}`,
  });
  return { run, done, fail, say };
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    },
  });
  vi.stubGlobal("localStorage", (globalThis as any).window.localStorage);
  saveThread(uid, [q]);
  keepChat(uid, openChatId(uid), [q]);
});
afterEach(() => {
  stopAsk();
  clearAskError(uid);
  vi.unstubAllGlobals();
});

describe("an answer on its way", () => {
  it("is kept when they've left the chat", async () => {
    const a = slow();
    a.say("Par");
    expect(askState()).toMatchObject({ busy: true, draft: "Par" });
    a.done("Paris");
    await a.run;
    expect(loadThread(uid).at(-1)?.content).toBe("Paris");
    expect(readHistory(uid)[0]?.messages.at(-1)?.content).toBe("Paris");
    expect(askState()).toBeNull();
  });
  it("goes to the chat when it's on the page", async () => {
    const page = vi.fn();
    const off = onAnswer(uid, page);
    const a = slow();
    a.done("Paris");
    await a.run;
    off();
    expect(page).toHaveBeenCalledWith("Paris");
    expect(loadThread(uid)).toEqual([q]);
  });
  it("goes with its own question when another chat is open by then", async () => {
    const first = openChatId(uid);
    const a = slow();
    setOpenChat(uid, "another");
    saveThread(uid, []);
    a.done("Paris");
    await a.run;
    expect(loadThread(uid)).toEqual([]);
    expect(
      readHistory(uid)
        .find((c) => c.id === first)
        ?.messages.at(-1)?.content,
    ).toBe("Paris");
  });
  it("a failure is never saved as something he said", async () => {
    const a = slow();
    a.fail(new Error("down"));
    await a.run;
    expect(askState()).toMatchObject({ busy: false, error: "oops: down" });
    expect(loadThread(uid)).toEqual([q]);
    expect(unanswered(loadThread(uid))).toBe(true);
  });
  it("Stop keeps the words so far and ignores the rest", async () => {
    const a = slow();
    a.say("Well, it's");
    stopAsk();
    a.say(" Paris");
    a.done("Well, it's Paris");
    await a.run;
    expect(loadThread(uid).map((m) => m.content)).toEqual([q.content, "Well, it's"]);
  });
  it("Stop before the first word leaves the question ready to try again", () => {
    slow();
    stopAsk();
    expect(askState()).toMatchObject({ busy: false, error: "Stopped." });
    expect(unanswered(loadThread(uid))).toBe(true);
  });
  it("asks one thing at a time", async () => {
    const a = slow();
    const send = vi.fn();
    await runAsk({ uid, send, toContent: (r) => r.reply, errorText: String });
    expect(send).not.toHaveBeenCalled();
    a.done("ok");
    await a.run;
  });
});
