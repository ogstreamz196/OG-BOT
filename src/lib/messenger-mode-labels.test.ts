import { describe, expect, it } from "vitest";
import {
  modeHeading,
  readMessengerSearch,
  searchFor,
  sideFor,
  sideLabel,
  SIDES,
} from "./messenger-mode-labels";

const web = { adult: true, app: false };

describe("which side of the messenger opens", () => {
  it("the ASK tab opens the 0G F0RUM", () => {
    expect(sideFor(readMessengerSearch({}), web)).toBe("community");
  });

  it("private links open Ask OG B0T", () => {
    for (const v of [true, 1, "1", "true"])
      expect(sideFor(readMessengerSearch({ private: v }), web)).toBe("loner");
  });

  it("never opens the room for anyone who isn't allowed the swearing", () => {
    for (const app of [true, false])
      for (const search of [{}, { live: "1" }, { private: "1" }])
        expect(sideFor(readMessengerSearch(search), { adult: false, app })).toBe("loner");
  });

  it("the phone apps open one to one until the room is picked", () => {
    const app = { adult: true, app: true };
    expect(sideFor({}, app)).toBe("loner");
    expect(sideFor(readMessengerSearch({ live: 1 }), app)).toBe("community");
  });

  it("the toggle always lands on the side that was tapped", () => {
    for (const side of SIDES)
      for (const app of [true, false])
        expect(sideFor(searchFor(side), { adult: true, app })).toBe(side);
  });

  it("names the two sides", () => {
    expect(SIDES.map(sideLabel)).toEqual(["0G F0RUM", "Private"]);
    expect(SIDES.map(modeHeading)).toEqual(["0G F0RUM", "Ask OG B0T"]);
  });
});
