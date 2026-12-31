/**
 * Which part of the database OG B0T's tables are in: `og_bot` on the OGSTREAMZ hub, where the other apps live too, and
 * `public` on Lovable. Read from the project's own address, so nothing has to be set by hand.
 */
export const HUB_REF = "zqwngcndkxgxuwqyxihi";
export const onHub = (url: string) => url.startsWith(`https://${HUB_REF}.`);
export const dbSchema = (url: string) => ({ schema: onHub(url) ? "og_bot" : "public" }) as { schema: "public" };

/** The site a song link opens on: the one the member is on, when it's ours. */
const SITES = new Set(["https://ogbot.co.uk", "https://www.ogbot.co.uk", "https://beta.ogbot.co.uk"]);
export const siteFor = (origin: string | null, saved?: string) => (origin && SITES.has(origin) ? origin : (saved ?? "https://ogbot.co.uk"));
