// The member's own OG SIGNAL BOT settings on the Bot page (the Boss, 2026-12-06: "give them some settings"):
// lot size, pairs and most trades open. The same settings as the ⚙️ buttons on their status card in the
// Copy Trader B0T, saved on their key, so either place changes both.
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ChoiceCards, Panel } from "@/components/signals-app/ui";
import { setMyCopierSetting } from "@/lib/copier-keys.functions";
import type { MyCopier, MySetting } from "@/lib/copier-keys";

/** The three settings on their own (the bot remote folds them under ⚙️ Settings). */
export function BotSettingsChoices({
  settings,
  onSaved,
}: {
  settings: MyCopier["settings"];
  onSaved: () => void;
}) {
  const save = useServerFn(setMyCopierSetting);
  const m = useMutation({
    mutationFn: (s: MySetting) => save({ data: s as never }),
    onSuccess: (r) => {
      if (!r.ok) toast.error("Couldn't save that. Try again.");
      onSaved();
    },
  });
  return (
    <div>
      <p className="text-xs font-bold uppercase text-muted-foreground">Lot size</p>
      <ChoiceCards<string>
        value={settings.lotSize ?? "auto"}
        busy={m.isPending}
        onPick={(v) =>
          m.mutate({ lotSize: v === "auto" ? null : (v as "small" | "medium" | "large") })
        }
        options={[
          { value: "auto", title: "Auto", sub: "The bot's lot" },
          { value: "small", title: "Small", sub: "0.01–0.05" },
          { value: "medium", title: "Medium", sub: "0.05–0.15" },
          { value: "large", title: "Large", sub: "0.1–0.5" },
        ]}
      />
      <p className="mt-3 text-xs font-bold uppercase text-muted-foreground">Pairs</p>
      <ChoiceCards<string>
        value={settings.pairs}
        busy={m.isPending}
        onPick={(v) => m.mutate({ pairs: v as "all" | "core" })}
        options={[
          { value: "all", title: "Every market", sub: "Everything OG B0T trades" },
          { value: "core", title: "Gold & Bitcoin", sub: "Only these two" },
        ]}
      />
      <p className="mt-3 text-xs font-bold uppercase text-muted-foreground">Most trades open</p>
      <ChoiceCards<string>
        value={settings.maxOpen ? String(settings.maxOpen) : "auto"}
        busy={m.isPending}
        onPick={(v) => m.mutate({ maxOpen: v === "auto" ? null : (Number(v) as 3 | 6 | 10) })}
        options={[
          { value: "3", title: "3" },
          { value: "6", title: "6" },
          { value: "10", title: "10" },
          { value: "auto", title: "Bot's", sub: "Follow OG B0T" },
        ]}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Every lot is capped so one stop risks at most 2% of your balance. The same settings are on
        your status card in the Copy Trader B0T (⚙️ Settings).
      </p>
    </div>
  );
}

export function MyBotSettingsPanel({
  settings,
  onSaved,
}: {
  settings: MyCopier["settings"];
  onSaved: () => void;
}) {
  return (
    <Panel>
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-black uppercase text-foreground">
        <SlidersHorizontal className="h-5 w-5 text-coin" /> My bot settings
      </h2>
      <BotSettingsChoices settings={settings} onSaved={onSaved} />
    </Panel>
  );
}
