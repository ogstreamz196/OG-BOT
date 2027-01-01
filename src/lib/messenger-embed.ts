// Presentation only. The normal authenticated route and BotHub still check access.
export function messengerBots(path: string, search: string) {
  return path === "/bots" && new URLSearchParams(search).get("embed") === "messenger";
}
