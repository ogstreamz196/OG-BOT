// This device's visitor id (Battle Zone lines and winnings follow it into an account). Browser only.
import { newId } from "./copy-text";

const KEY = "og-guest-id";

export function guestId(): string {
  try {
    const had = localStorage.getItem(KEY);
    if (had) return had;
    const id = newId();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return newId(); // private mode: a new one each time
  }
}
