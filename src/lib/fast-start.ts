/**
 * Inline <head> scripts (plain ES5) that make ogbot.co.uk show something sooner (the Boss, 2026-12-10: "make ogbot
 * appear faster"; the weekly audit measured 29 s before the home page's main content showed).
 */

/** Google Fonts for every style (13 families). Loaded without holding up the first paint; text swaps in. */
export const FONTS_CSS =
  "https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&family=Archivo+Black&family=Barlow:wght@400;500;600;700&family=Bebas+Neue&family=Hind:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&family=Bitcount+Grid+Double:wght@400;700;900&family=Bowlby+One&family=Bungee&family=Lilita+One&family=Luckiest+Guy&family=Inter:wght@400..800&display=swap";

/** Adds the fonts stylesheet from script, so the browser doesn't wait for Google before painting. */
export const FONTS_LOADER = `(function(){var l=document.createElement('link');l.rel='stylesheet';l.href=${JSON.stringify(FONTS_CSS)};document.head.appendChild(l)})();`;

/**
 * "/" is the signed-in home and renders only in the browser, so a new visitor used to see "Loading OG B0T…" until the
 * whole app (about 900 KB) had downloaded, only to be sent to /welcome. This sends a visitor with no saved sign-in (or
 * only a guest one) straight to /welcome, which the server renders, before any of the app loads. Same rule as the
 * _authenticated route's beforeLoad. Plain "/" only: links with a query or hash (sign-in returns) are left alone, and
 * so are Lovable preview hosts, which keep the session elsewhere.
 */
export const GUEST_REDIRECT = `(function(){try{if(location.pathname!=='/'||location.search||location.hash)return;var h=location.hostname;if(/(^|\\.)(lovableproject\\.com|lovableproject-dev\\.com|lovable\\.app|gpt-eng\\.com|gptengineer\\.run)$/.test(h))return;var s=window.localStorage;for(var i=0;i<s.length;i++){var k=s.key(i);if(k&&k.indexOf('sb-')===0&&k.slice(-11)==='-auth-token'){var v=JSON.parse(s.getItem(k)||'null');var u=v&&(v.user||(v.currentSession&&v.currentSession.user));if(u&&!u.is_anonymous)return}}location.replace('/welcome')}catch(e){}})();`;
