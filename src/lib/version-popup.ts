// Who sees the version pop-up on ogbot.co.uk (the Boss, 2026-12-29): each new visitor once, 18+ or under 18 with a
// date of birth. People who come from a children's app also hear about the free O.G CA$H. Pure.

/** Pages people land on from a search or a link. Never on sign-in, legal, payment or stream pages. */
export const versionPopupPage = (pathname: string): boolean =>
  pathname === "/welcome" || pathname === "/sports-guide" || pathname.startsWith("/track/");

const CHILDRENS_SITES = ["squishy.city", "codub.download"];

/** Did they come from one of our children's sites? */
export function fromChildrensApp(referrer: string): boolean {
  try {
    const { protocol, hostname } = new URL(referrer);
    return (
      /^https?:$/.test(protocol) &&
      CHILDRENS_SITES.some((site) => hostname === site || hostname.endsWith(`.${site}`))
    );
  } catch {
    return false;
  }
}
