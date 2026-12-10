import { describe, expect, it } from "vitest";
import { isBossUser } from "./boss-role";

const client = (roles: string[]) => ({
  rpc: async (_: string, a: { _role: string }) => ({ data: roles.includes(a._role) }),
});

describe("the Boss's account", () => {
  it("counts admin or boss, nobody else", async () => {
    expect(await isBossUser(client(["admin"]), "u")).toBe(true);
    expect(await isBossUser(client(["boss"]), "u")).toBe(true);
    expect(await isBossUser(client(["vip", "user"]), "u")).toBe(false);
    expect(await isBossUser(client(["admin"]), null)).toBe(false);
    expect(await isBossUser({ rpc: () => Promise.reject(new Error("x")) }, "u")).toBe(false);
  });
});
