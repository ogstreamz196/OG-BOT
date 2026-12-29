// The name other members see in the 0G F0RUM. Most accounts were given the first part of their email address as a
// name when they joined, so that part is never shown: they appear as "OG member 1a2b" until they pick a name.

type Named = { display_name?: string | null; email?: string | null } | null | undefined;

const plain = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/[^\p{L}\p{N}]/gu, "");

export function publicName(profile: Named, userId: string): string {
  const name = (profile?.display_name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  const email = (profile?.email ?? "").trim().toLowerCase();
  const fromEmail =
    name.includes("@") || (!!email && name.toLowerCase() === email.split("@")[0]!.slice(0, 40));
  // Nobody gets to look like the bot.
  if (!name || fromEmail || plain(name) === "ogbot") return `OG member ${userId.slice(0, 4)}`;
  return name;
}
