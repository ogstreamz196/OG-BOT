import { describe, expect, it } from "vitest";
import { dropThreats, isThreat } from "../../supabase/functions/_shared/lyric-threats";

describe("threats in Savage songs", () => {
  it.each([
    "Every time I see your ugly mug, I want to punch your teeth out.",
    "I'll smash your fucking teeth right down your throat.",
    "I’m gonna break your fucking legs",
    "I'll kill you, you prick",
  ])("takes out: %s", (l) => expect(isThreat(l)).toBe(true));
  it.each([
    "You look like a dropped lasagne, you bastard.",
    "You've got a face like a smashed crab, you cunt",
    "I'll kick your arse at FIFA, you wanker",
    "You break my heart and nick my fucking fags",
    "I'll never let you go, you daft twat",
    "I'm laughing my fucking head off",
    "You couldn't pour piss out of a boot, you massive wanker.",
  ])("keeps: %s", (l) => expect(isThreat(l)).toBe(false));
  it("keeps the rest of the song as it was", () => {
    expect(dropThreats("[Hook]\nYou twat\nI'll punch your face in\n\n[Outro]\nBye")).toBe(
      "[Hook]\nYou twat\n\n[Outro]\nBye",
    );
  });
});
