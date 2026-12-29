import { describe, expect, it } from "vitest";
import { publicName } from "./public-name";

const id = "1a2b3c4d-0000-4000-8000-000000000000";

describe("publicName", () => {
  it("shows a chosen name", () => {
    expect(publicName({ display_name: " Big  Dave ", email: "dave@x.co" }, id)).toBe("Big Dave");
  });
  it("never shows any part of the email address", () => {
    for (const display_name of ["jane.doe", "Jane.Doe", "jane.doe@x.co", "", null])
      expect(publicName({ display_name, email: "jane.doe@x.co" }, id)).toBe("OG member 1a2b");
    expect(publicName(null, id)).toBe("OG member 1a2b");
  });
  it("shows the username of an account that has no real email", () => {
    expect(publicName({ display_name: "Lexcel32", email: "lexcel32@ogstreamz.app" }, id)).toBe(
      "Lexcel32",
    );
  });
  it("nobody can look like OG B0T", () => {
    for (const display_name of ["OG B0T", "og bot", "O.G B0T", "ＯＧ ＢＯＴ"])
      expect(publicName({ display_name, email: "a@x.co" }, id)).toBe("OG member 1a2b");
    expect(publicName({ display_name: "OG Bottler", email: "a@x.co" }, id)).toBe("OG Bottler");
  });
});
