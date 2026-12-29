// Where to send someone after signing in: only ever a page on this site. Used by every sign-in screen.
// "/\evil.com", "/<tab>/evil.com" and "/.//evil.com" all start with "/" but open another site, so the address is
// read the way a browser reads it, and what comes out is checked again. Pure.
const HERE = "https://here.invalid";

/** The page (path, query and fragment) when it's on this site, else null. */
export function sameSitePath(raw: string | null | undefined): string | null {
  // eslint-disable-next-line no-control-regex
  if (!raw || !raw.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  try {
    const u = new URL(raw, HERE);
    if (u.origin !== HERE || u.pathname.startsWith("//")) return null;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return null;
  }
}
