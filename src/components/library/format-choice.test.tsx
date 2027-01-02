import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@/components/ui/dialog", () => {
  const Plain = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return { Dialog: Plain, DialogContent: Plain, DialogDescription: Plain, DialogTitle: Plain };
});
const { FormatChoiceDialog } = await import("./FormatChoiceDialog");
const page = (onVideo?: () => void) =>
  renderToStaticMarkup(
    <FormatChoiceDialog
      open
      onOpenChange={() => {}}
      title="A"
      onTrack={() => {}}
      onVideo={onVideo}
    />,
  );

describe("track or video", () => {
  it("still says coming soon to members", () => {
    expect(page()).toContain("Coming soon");
    expect(page()).toMatch(/<button[^>]*disabled/);
  });
  it("is open when a video may be made", () => {
    expect(page(() => {})).not.toContain("Coming soon");
    expect(page(() => {})).not.toMatch(/<button[^>]*disabled/);
  });
});
