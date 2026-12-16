import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Flag, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { reportTrack } from "@/lib/track-report.functions";
import { TRACK_REPORT_REASONS, reportMailto, type TrackReportReason } from "@/lib/track-report";

/**
 * 🚩 Report on a track (Google Play's AI-generated content policy and Apple's guideline 1.2, track-report.ts): pick
 * a reason, add a note, and (on someone else's track) block its maker. Signed-out listeners report by email.
 */
export function ReportTrackButton({
  songId,
  title,
  signedIn,
  own = false,
  onReported,
  className,
  size = "sm",
}: {
  songId: string;
  title?: string | null;
  signedIn: boolean;
  own?: boolean;
  onReported?: (r: { hidden: boolean; blocked: boolean }) => void;
  className?: string;
  size?: "sm" | "default";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<TrackReportReason | "">("");
  const [note, setNote] = useState("");
  const [block, setBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const send = useServerFn(reportTrack);

  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const r = await send({ data: { songId, reason, note, block: !own && block } });
      toast.success(
        own
          ? "Thanks. We'll review this track within 24 hours."
          : r.blocked
            ? "Reported and blocked. The track is hidden while we review it."
            : "Reported. The track is hidden while we review it (within 24 hours).",
      );
      setOpen(false);
      setReason("");
      setNote("");
      onReported?.({ hidden: r.hidden, blocked: r.blocked });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send the report. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size={size}
        onClick={() => setOpen(true)}
        className={`gap-1.5 text-muted-foreground hover:text-foreground ${className ?? ""}`}
      >
        <Flag className="h-4 w-4" /> Report
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Report this track</DialogTitle>
            <DialogDescription>
              {own
                ? "Tell us what's wrong with what the AI made. We review every report within 24 hours."
                : "Tell us what's wrong. The track is hidden from everyone while we review it, within 24 hours."}
            </DialogDescription>
          </DialogHeader>
          {signedIn ? (
            <div className="space-y-4">
              <RadioGroup
                value={reason}
                onValueChange={(v) => setReason(v as TrackReportReason)}
                className="gap-2"
              >
                {TRACK_REPORT_REASONS.map((r) => (
                  <Label
                    key={r.id}
                    htmlFor={`rep-${r.id}`}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-3 text-sm font-semibold"
                  >
                    <RadioGroupItem id={`rep-${r.id}`} value={r.id} />
                    {r.label}
                  </Label>
                ))}
              </RadioGroup>
              <div className="space-y-1">
                <Label htmlFor="rep-note" className="text-sm font-semibold">
                  Anything else? (optional)
                </Label>
                <Textarea
                  id="rep-note"
                  value={note}
                  maxLength={300}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What's in it, and where in the track"
                />
              </div>
              {!own && (
                <Label
                  htmlFor="rep-block"
                  className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold"
                >
                  <Checkbox
                    id="rep-block"
                    checked={block}
                    onCheckedChange={(v) => setBlock(v === true)}
                  />
                  Also block this creator (you won't hear their tracks)
                </Label>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Sign in to report it here, or email us and we'll review it within 24 hours.
            </p>
          )}
          <DialogFooter className="gap-2">
            {signedIn ? (
              <Button type="button" onClick={() => void submit()} disabled={!reason || busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />}
                Send report
              </Button>
            ) : (
              <Button asChild>
                <a href={reportMailto(songId, title)}>
                  <Mail className="h-4 w-4" /> Email a report
                </a>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
