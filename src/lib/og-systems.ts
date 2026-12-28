/** Every OGSTREAMZ system, made or being made. The same list as SYSTEMS.md in the shared notes: change both. Boss only. */
export type OgSystem = {
  name: string;
  what: string;
  where: string;
  status: "live" | "testing" | "building" | "planned" | "unchecked";
  bots: string[];
};
export const OG_SYSTEMS: OgSystem[] = [
  {
    name: "OG B0T",
    what: "Members' site and assistant",
    where: "ogbot.co.uk",
    status: "live",
    bots: ["OG B0T"],
  },
  {
    name: "OG Signal Engine",
    what: "Signals and copy trading, on MINI-INTEL",
    where: "MINI-INTEL",
    status: "live",
    bots: ["OG Trade Bot", "Copy Trader B0T"],
  },
  {
    name: "AI Forge",
    what: "Offline AI studio",
    where: "offline.ogbot.co.uk",
    status: "live",
    bots: [],
  },
  {
    name: "OG Messenger",
    what: "Your control app: Control, OG BOT, other PC, F0RUM, Bots",
    where: "offline.ogbot.co.uk/messenger",
    status: "testing",
    bots: ["All, on the Bots tab"],
  },
  {
    name: "OG Control Center",
    what: "Your dashboard for every app",
    where: "apps.ogbot.co.uk",
    status: "live",
    bots: ["OG B0T"],
  },
  {
    name: "CoDUB",
    what: "Children's coding portals",
    where: "codub.download",
    status: "live",
    bots: ["CoDUB alerts"],
  },
  {
    name: "Squishy City and games",
    what: "Children's games",
    where: "Google Play testing and web",
    status: "testing",
    bots: ["CoDUB alerts"],
  },
  {
    name: "PRINTME3D",
    what: "3D printing shop",
    where: "printme3d.co.uk",
    status: "live",
    bots: ["PRINTME3D alerts"],
  },
  {
    name: "Padel Rival",
    what: "Padel matches and ratings",
    where: "Padel Rival app",
    status: "live",
    bots: [],
  },
  {
    name: "OG Ledger",
    what: "Sales, fees and bank lines",
    where: "OG Ledger app",
    status: "live",
    bots: [],
  },
  {
    name: "OG B0T crew page",
    what: "A public profile for each bot",
    where: "bots.ogstreamz.co.uk",
    status: "live",
    bots: [],
  },
  {
    name: "Deen Dynasty",
    what: "Shop, no products yet",
    where: "deendynasty.ogstreamz.co.uk",
    status: "building",
    bots: [],
  },
  {
    name: "PC alert bots",
    what: "Tell you when a PC needs you (NOTIFY-1)",
    where: "GPD4 and MINI-INTEL",
    status: "planned",
    bots: ["Pocket 4", "Intel Mini"],
  },
  {
    name: "OCS Work Order Platform",
    what: "Jobs for dispatchers and engineers. Its Telegram code hasn't been checked",
    where: "Older project",
    status: "unchecked",
    bots: ["Not known yet"],
  },
];
