/**
 * Browser storage that never throws. Reading or writing can fail when the
 * member blocks site data, in some private windows, or once storage is full;
 * a remembered preference is never worth crashing a page over.
 */
type Kind = "local" | "session";

function store(kind: Kind): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStored(key: string, kind: Kind = "local"): string | null {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** False when it couldn't be saved. */
export function writeStored(key: string, value: string, kind: Kind = "local"): boolean {
  try {
    const s = store(kind);
    if (!s) return false;
    s.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
