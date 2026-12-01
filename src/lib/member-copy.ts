// Members copying the signals bot on their own MT5 account through their own MetaApi key (the Boss,
// 2026-12-01: "optimise how they connect to the bot ... show copy on off, account balance and risk 25 or
// 50%"). Pure and browser-safe; the server side is member-copy.server.ts.

export const MEMBER_COPY_PREFIX = "member.copy.";
export const MEMBER_RISKS = [25, 50] as const;
export type MemberRisk = (typeof MEMBER_RISKS)[number];
/** The 50% band (0.1 to 0.5 lots) is only for accounts above this balance. */
export const BIG_BAND_MIN_BALANCE = 500;

/** Where members get a MetaApi key, and the page on ogbot.co.uk where they paste it. */
export const METAAPI_SIGNUP_URL = "https://metaapi.cloud";
export const METAAPI_TOKEN_URL = "https://app.metaapi.cloud";
export const CONNECT_PATH = "/copy";

/** Markets that move a lot per lot: always the smallest lot of the band (the Boss: "it could be bit much for gold"). */
export function isHeavyMarket(market: string): boolean {
  const m = market.toUpperCase();
  return /^XAU/.test(m) || /^(BTC|ETH)/.test(m) || m === "US30" || m === "NAS100" || m === "GER40";
}

/** Whether the 50% band can be picked for this balance. */
export function bigBandAllowed(balance: number | null | undefined): boolean {
  return Number(balance) > BIG_BAND_MIN_BALANCE;
}

/**
 * The lot a member's account copies with (the Boss's rule, 2026-12-01, "grow with balance"):
 * 25%: 0.01 per $200 of balance, 0.01 to 0.05. 50% (balance over $500 only, else the 25% band):
 * 0.1 per $500, 0.1 to 0.5. Gold, crypto and indices always take the smallest lot of the band.
 * Null when there's no balance to size on. Pure.
 */
export function memberLot(
  balance: number | null | undefined,
  risk: MemberRisk,
  market: string,
): number | null {
  const b = Number(balance);
  if (!(b > 0)) return null;
  const big = risk === 50 && bigBandAllowed(b);
  const [step, per, min, max] = big ? [0.1, 500, 0.1, 0.5] : [0.01, 200, 0.01, 0.05];
  if (isHeavyMarket(market)) return min;
  const lot = Math.floor(b / per) * step;
  return Math.round(Math.min(max, Math.max(min, lot)) * 100) / 100;
}

export type MemberCopy = {
  /** The member's MetaApi key, sealed (never shown again). */
  tok: string;
  /** Their MetaApi account id, and the region it runs in. */
  acct: string;
  region: string;
  login: string;
  server: string;
  on: boolean;
  risk: MemberRisk;
  linkedAt: string;
  balance?: number;
  balanceAt?: string;
  currency?: string;
  /** The copies open now: the signal's setup key and the MetaApi order or position id. */
  open?: { k: string; id: string; at: string }[];
  /** The last thing that went wrong, in plain words (shown to the member). */
  note?: string;
};

/** Reads a stored row, or null. Pure. */
export function parseMemberCopy(raw: string | null | undefined): MemberCopy | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<MemberCopy>;
    if (typeof j.tok !== "string" || typeof j.acct !== "string" || !j.tok || !j.acct) return null;
    return {
      tok: j.tok,
      acct: j.acct,
      region:
        typeof j.region === "string" && /^[a-z0-9-]{2,30}$/.test(j.region) ? j.region : "new-york",
      login: String(j.login ?? ""),
      server: String(j.server ?? ""),
      on: !!j.on,
      risk: j.risk === 50 ? 50 : 25,
      linkedAt: String(j.linkedAt ?? ""),
      ...(Number.isFinite(Number(j.balance)) && j.balance != null
        ? { balance: Number(j.balance) }
        : {}),
      ...(j.balanceAt ? { balanceAt: String(j.balanceAt) } : {}),
      ...(j.currency ? { currency: String(j.currency) } : {}),
      open: Array.isArray(j.open) ? j.open.filter((o) => o && o.k && o.id).slice(-30) : [],
      ...(j.note ? { note: String(j.note).slice(0, 200) } : {}),
    };
  } catch {
    return null;
  }
}

/** What the website and the Telegram card may show: never the key. Pure. */
export function publicView(c: MemberCopy | null) {
  if (!c) return { linked: false as const };
  return {
    linked: true as const,
    login: c.login,
    server: c.server,
    on: c.on,
    risk: c.risk,
    balance: c.balance ?? null,
    currency: c.currency ?? "USD",
    bigBandAllowed: bigBandAllowed(c.balance),
    lotNow: {
      gold: memberLot(c.balance, c.risk, "XAUUSD"),
      fx: memberLot(c.balance, c.risk, "EURUSD"),
    },
    openCopies: c.open?.length ?? 0,
    note: c.note ?? null,
  };
}

/** A MetaApi key looks like a long JWT. Pure. */
export function looksLikeMetaApiToken(v: string): boolean {
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v.trim()) && v.trim().length > 100;
}

/** The connect form's problems, in plain words, or null. Pure. */
export function connectProblem(i: {
  token: string;
  login: string;
  password: string;
  server: string;
}): string | null {
  if (!looksLikeMetaApiToken(i.token))
    return "That doesn't look like a MetaApi token. Copy the whole token from MetaApi's API access page.";
  if (!/^\d{4,12}$/.test(i.login.trim()))
    return "Your MT5 account number is digits only (the login number from your broker).";
  if (i.password.length < 4 || i.password.length > 64)
    return "Type your MT5 password (the trading password from your broker).";
  if (!/^[A-Za-z0-9 ._-]{3,60}$/.test(i.server.trim()))
    return "Type your broker's server name exactly as MT5 shows it, e.g. VantageInternational-Live 3.";
  return null;
}

/** The website page with the free PC copier (the OG SIGNAL BOT token, its files and the app). */
export const FREE_COPIER_PATH = "/copier";

/**
 * The two ways to copy, side by side (the Boss, 2026-12-01: "add the free local option using copy
 * token … alongside the paid MetaApi version … the difference between paid and free, benefit of
 * not keeping computer turned on"). `zip` is true when the Boss has put the Windows app's download
 * link up (copy.downloadUrl): then the PC steps are the app's, else the Python ones. Pure.
 */
export function copyWaysText(site: string, zip = false): string {
  const pcSteps = zip
    ? [
        "1️⃣ On " + site + FREE_COPIER_PATH + " (signed in), claim your OG SIGNAL BOT token.",
        "2️⃣ Tap Download OG SIGNAL BOT for Windows and unzip it (right-click → Extract All).",
        "3️⃣ Open OGSignalBot.exe and sign in with your ogbot.co.uk username and password. It finds MetaTrader 5 (or helps you install it) and asks for your MT5 login once.",
        "4️⃣ In MT5 turn on Algo Trading (the button at the top goes green), then press Start in the app.",
      ]
    : [
        "1️⃣ On " + site + FREE_COPIER_PATH + " (signed in), claim your OG SIGNAL BOT token.",
        "2️⃣ Install MetaTrader 5, log in to your trading account and turn on Algo Trading (the button at the top goes green).",
        "3️⃣ Install Python 3.12 from python.org. On the first screen tick Add python.exe to PATH.",
        "4️⃣ Back on " +
          FREE_COPIER_PATH +
          ", tap Get my token and config.ini, then download og_copier.py, requirements.txt and start_og_signal_bot.bat into the same folder as config.ini.",
        "5️⃣ Double-click start_og_signal_bot.bat and leave its window open.",
      ];
  return [
    "📈 Copy OG B0T's trades on your own MT5 account. Two ways:",
    "",
    "☁️ CLOUD (MetaApi, paid)",
    "1️⃣ Sign up at MetaApi: " +
      METAAPI_SIGNUP_URL +
      " (you pay MetaApi directly for your account).",
    "2️⃣ In the MetaApi app (" +
      METAAPI_TOKEN_URL +
      ") open API access and copy your token (one long line of letters and dots).",
    "3️⃣ Open " +
      site +
      CONNECT_PATH +
      " (signed in), paste the token, then type your MT5 account number, password and server (e.g. VantageInternational-Live 3).",
    "4️⃣ Come back here and send /copy: turn copying ON and pick your risk (25% or 50%).",
    "🔐 Keep your MetaApi token safe: you need it again if you reconnect. Your MT5 password goes straight to MetaApi and is never stored.",
    "",
    "🖥 FREE (on your own Windows PC)",
    ...pcSteps,
    "",
    "⚖️ Which one?",
    "☁️ Cloud: runs 24/7 on MetaApi's servers, so your computer can be OFF. Nothing to install, and you control it from here (/copy). Costs a monthly MetaApi fee, roughly $9 to $29.",
    "🖥 Free: no MetaApi fee. But it only copies while your PC is on and awake, MT5 is open and the copier is running. If the PC sleeps, shuts down or loses internet, new trades are missed and open ones aren't managed (a Windows VPS keeps it on all the time).",
  ].join("\n");
}

/** The copy card in Telegram (shared words with the website). Pure. */
export function memberCardText(
  v: ReturnType<typeof publicView>,
  site: string,
  zip = false,
): string {
  if (!v.linked) return copyWaysText(site, zip);
  const money = (n: number | null) =>
    n == null
      ? "checking…"
      : `${v.currency === "USD" ? "$" : ""}${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${v.currency === "USD" ? "" : " " + v.currency}`;
  return [
    "📈 Your copy trading",
    "",
    `${v.on ? "🟢 Copying ON" : "⚪ Copying OFF"} · MT5 ${v.login}`,
    `💰 Account balance: ${money(v.balance)}`,
    `🎚 Risk: ${v.risk}% · gold ${v.lotNow.gold ?? "–"} lot · other pairs ${v.lotNow.fx ?? "–"} lot`,
    ...(v.risk === 50 && !v.bigBandAllowed
      ? ["(50% needs a balance over $500, so you're on the 25% lots for now)"]
      : []),
    ...(v.note ? ["", `⚠️ ${v.note}`] : []),
  ].join("\n");
}

export function memberCardButtons(v: ReturnType<typeof publicView>, site: string) {
  if (!v.linked)
    return {
      inline_keyboard: [
        [{ text: "☁️ Cloud: connect MetaApi", url: site + CONNECT_PATH }],
        [{ text: "🖥 Free: PC copier", url: site + FREE_COPIER_PATH }],
      ],
    };
  return {
    inline_keyboard: [
      [
        {
          text: v.on ? "⏸ Turn copying OFF" : "▶️ Turn copying ON",
          callback_data: v.on ? "mc:off" : "mc:on",
        },
      ],
      [
        { text: `${v.risk === 25 ? "✅ " : ""}25% risk`, callback_data: "mc:r25" },
        {
          text: `${v.risk === 50 ? "✅ " : ""}50% risk${v.bigBandAllowed ? "" : " 🔒"}`,
          callback_data: "mc:r50",
        },
      ],
      [{ text: "🔄 Refresh balance", callback_data: "mc:refresh" }],
    ],
  };
}
