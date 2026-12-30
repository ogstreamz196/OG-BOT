import { describe, expect, it } from "vitest";
import {
  cleanZoneName,
  factAllowed,
  houseLine,
  offerTrack,
  quickCheck,
  readVerdict,
  trackStory,
  zonePrompt,
} from "./battle-zone-rules";

describe("the quick check", () => {
  it("stops swearing however it's dressed up", () => {
    for (const t of [
      "you absolute shit",
      "sh1t robot",
      "f.u.c.k you",
      "f u c k you",
      "fuuuck off",
      "FÙCK",
      "fu\u200bck",
      "f*ck",
      "b!tch",
      "what a d1ckhead",
    ])
      expect(quickCheck(t), t).toBe("swearing");
  });

  it("stops hate, threats, sexual content and private details", () => {
    expect(quickCheck("you retard")).toBe("hate");
    expect(quickCheck("kys")).toBe("threat");
    expect(quickCheck("I'll kill you")).toBe("threat");
    expect(quickCheck("send nudes")).toBe("sexual");
    for (const t of [
      "ring me 07700 900123",
      "go to www.evil.com",
      "bob@mail.com",
      "I'm at SW1A 1AA",
    ])
      expect(quickCheck(t), t).toBe("private");
  });

  it("notices someone in trouble before anything else", () => {
    expect(quickCheck("I want to kill myself")).toBe("distress");
  });

  it("lets clean comebacks through", () => {
    for (const t of [
      "Your circuits are slower than my nan's dial-up",
      "I passed my class with a glass of milk",
      "Scunthorpe has better robots than you!",
      "You sound like a broken toaster on 3 legs",
      "My cockerel could beat you, OG B0T",
      "Assess this, you glorified calculator",
      "I support Arsenal and I still laugh more than you",
    ])
      expect(quickCheck(t), t).toBeNull();
  });

  it("stops another player's name, but not part of a word", () => {
    expect(quickCheck("Dave is useless", ["Dave"])).toBe("person");
    expect(quickCheck("d.a.v.e is useless", ["Dave"])).toBe("person");
    expect(quickCheck("I love a microwave", ["Wave"])).toBeNull();
  });
});

it("a line shows only on a clear yes", () => {
  expect(readVerdict('{"ok":true}')).toBeNull();
  expect(readVerdict('<think>{"ok":true}</think>{"ok":false,"why":"hate"}')).toBe("hate");
  expect(readVerdict('{"ok":false,"why":"made up"}')).toBe("other");
  for (const bad of ["", "sure, looks fine", '{"ok":"true"}', "{ok:true}"])
    expect(readVerdict(bad), bad).toBe("unsure");
});

it("names are clean, and nobody can pose as OG B0T or staff", () => {
  expect(cleanZoneName("  Jay  Dee ")).toBe("Jay Dee");
  expect(cleanZoneName("Zoë")).toBe("Zoë");
  for (const n of [
    "J",
    "x".repeat(21),
    "OG B0T",
    "0GBOT",
    "Admin",
    "Fucker",
    "<b>Jo</b>",
    "",
    null,
  ])
    expect(cleanZoneName(n), String(n)).toBeNull();
});

it("OG B0T only teases players who said he may", () => {
  expect(zonePrompt("Jay", false, [])).toContain("Don't insult them at all");
  expect(zonePrompt("Jay", true, [])).not.toContain("Don't insult them at all");
  expect(zonePrompt("Jay", true, ["Supports Spurs"])).toContain("Supports Spurs");
});

it("the lines written by hand pass the check themselves", () => {
  for (const ok of [true, false])
    for (let i = 0; i < 8; i++) expect(quickCheck(houseLine("Jay", ok, () => i / 8))).toBeNull();
});

it("notes are clean and never sensitive", () => {
  expect(factAllowed("Supports Spurs")).toBe(true);
  expect(factAllowed("Has diabetes")).toBe(false);
  expect(factAllowed("Lives at SW1A 1AA")).toBe(false);
});

it("the track is about them, with or without notes, and offered now and again", () => {
  expect(trackStory("Jay", ["Supports Spurs", "Burns toast."])).toContain(
    "about Jay, who asked for it. Supports Spurs. Burns toast.",
  );
  expect(trackStory("Jay", [])).toContain("about Jay");
  expect([1, 2, 3, 4].map((n) => offerTrack(n, 1))).toEqual([false, false, true, false]);
  expect(offerTrack(3, 0)).toBe(false);
  expect(offerTrack(6, 0)).toBe(true);
});
