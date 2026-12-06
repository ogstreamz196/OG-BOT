// The Store on signals.ogbot.co.uk: the OG SIGNAL BOT alone (claim it free while it's free, or buy days),
// with the same card and checkout as the OG B0T store, then on to the Bot page to download and connect.
import { Bot, Download, Link2, Send } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Panel, SignalsHero } from "@/components/signals-app/ui";
import { StoreItemsSection } from "@/components/store/StoreItemsSection";
import { ConnectCodeCard } from "@/components/copier/ConnectCode";
import { TOKEN_ITEM_SLUG } from "@/lib/copier-keys";

const ONLY = [TOKEN_ITEM_SLUG] as const;

const STEPS = [
  { icon: Bot, title: "Claim", text: "Claim the OG SIGNAL BOT here (free while it's free)." },
  { icon: Download, title: "Download", text: "Get the one zip on the Bot page and start it." },
  { icon: Link2, title: "Connect", text: "Type your copy bot code (below) into the bot's window." },
  { icon: Send, title: "Control", text: "Copy on/off here or in the Copy Trader B0T." },
];

export function SignalsStore() {
  return (
    <DashboardShell title="Store">
      <div className="og-store mx-auto w-full max-w-3xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
        <SignalsHero
          seed={41}
          title="OG Signals"
          accent="Store"
          line="Get the OG SIGNAL BOT: it copies every signal into your own MetaTrader 5 and manages each trade for you."
        />
        <Panel>
          <ol className="grid gap-3 sm:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-2 sm:flex-col">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-emerald-500/60 bg-emerald-500/10 text-xs font-black text-emerald-300">
                  {i + 1}
                </span>
                <div>
                  <p className="flex items-center gap-1 text-sm font-bold text-foreground">
                    <Icon className="h-3.5 w-3.5 text-emerald-400" /> {title}
                  </p>
                  <p className="text-xs text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
        <StoreItemsSection only={ONLY} eyebrow="Trading" title="OG SIGNAL BOT" />
        <ConnectCodeCard />
        <p className="text-center text-xs text-muted-foreground">
          Trading is risky and you can lose money. Nothing here is financial advice.
        </p>
      </div>
    </DashboardShell>
  );
}
