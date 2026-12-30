import { createFileRoute } from "@tanstack/react-router";
import { BattleZone } from "@/components/battle-zone/BattleZone";

export const Route = createFileRoute("/_authenticated/battle-zone")({
  component: BattleZone,
  head: () => ({ meta: [{ title: "Battle Zone | OG B0T" }] }),
});
