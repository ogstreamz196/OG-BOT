/** Things that open an account or a PC and never belong in a public room. Narrow on purpose: ordinary words and numbers always pass. */
const SECRETS = [
  /\b\d{8,10}:[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/, // Telegram bot token
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}/, // Stripe
  /\bsb_secret_[A-Za-z0-9_-]{16,}/, // Supabase
  /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/, // GitHub
  /\bsk-[A-Za-z0-9_-]{32,}/, // AI services
  /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}/, // sign-in token
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b[a-z0-9-]+\.trycloudflare\.com\b/i, // private link to a PC
  /\bapps\.ogbot\.co\.uk\/j\/[\w-]{8,}/i, // private job link
];

export const holdsSecret = (text: string) => SECRETS.some((p) => p.test(text));
export const SECRET_STOPPED =
  "That looks like a private key or link, so it wasn't posted. Take it out and send again.";
