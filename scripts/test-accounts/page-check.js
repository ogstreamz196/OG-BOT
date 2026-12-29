// Checks pages from inside a test tab (README.md): SWEEP(['/store','/signals']), then read RES once DONE is true.
// Reports sideways overflow, cut-off buttons, broken pictures, wrong words, spinners that stay, and errors.
window.L = [];
window.P = 0;
{
  const of = fetch;
  window.fetch = async (...a) => {
    P++;
    const u = String(a[0]?.url || a[0])
      .split("?")[0]
      .slice(-70);
    try {
      const r = await of(...a);
      if (r.status >= 400) L.push("HTTP" + r.status + " " + u);
      return r;
    } catch (e) {
      if (e.name !== "AbortError") L.push("NETFAIL " + u);
      throw e;
    } finally {
      P--;
    }
  };
  const oe = console.error;
  console.error = (...a) => {
    L.push(
      "ERR " +
        a
          .map((x) => x?.message || String(x))
          .join(" ")
          .slice(0, 200),
    );
    oe(...a);
  };
}
window.PROBE = () => {
  const W = innerWidth,
    m = document.querySelector("main") || document.body;
  const vis = (e) => {
    const r = e.getBoundingClientRect(),
      s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility != "hidden" && s.opacity != "0";
  };
  const par = (e) => {
    for (let p = e.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/auto|scroll|hidden|clip/.test(s.overflowX) && p.getBoundingClientRect().right <= W + 1)
        return s.overflowX;
    }
    return "";
  };
  const n = (e) =>
    (e.getAttribute("aria-label") || e.innerText || e.tagName)
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 40);
  const ctl = [...m.querySelectorAll("a,button,input,select,textarea")].filter(vis);
  const over = ctl.filter((e) => e.getBoundingClientRect().right > W + 2);
  const t = m.innerText;
  const o = {
    h: (m.querySelector("h1") || {}).innerText?.replace(/\s+/g, " ").slice(0, 50),
    len: t.length,
    sw: document.documentElement.scrollWidth,
  };
  const off = over
      .filter((e) => !par(e))
      .slice(0, 4)
      .map(n),
    cut = over
      .filter((e) => /hidden|clip/.test(par(e)))
      .slice(0, 4)
      .map(n);
  if (off.length) o.off = off;
  if (cut.length) o.cut = cut;
  const img = [...m.querySelectorAll("img")]
    .filter((i) => i.complete && !i.naturalWidth)
    .map((i) => i.src.slice(-50));
  if (img.length) o.img = img.slice(0, 3);
  const bad = t.match(
    /undefined|NaN|\[object|OG Coins|\bcoins?\b|\broast\w*|\bVIP\b|something went wrong|failed to|couldn.t/g,
  );
  if (bad) o.bad = [...new Set(bad)];
  if (m.querySelector(".animate-spin")) o.spin = 1;
  if (t.length < 260) o.txt = t.replace(/\s+/g, " ");
  return o;
};
window.SWEEP = (rs) => {
  window.RES = {};
  window.DONE = false;
  (async () => {
    for (const r of rs) {
      L.length = 0;
      const t0 = performance.now();
      try {
        await Promise.race([
          __TSR_ROUTER__.navigate({ to: r }),
          new Promise((z) => setTimeout(z, 9000)),
        ]);
      } catch (e) {
        L.push("NAV " + e.message);
      }
      let last = -1,
        st = 0;
      while (performance.now() - t0 < 8000 && st < 2) {
        await new Promise((z) => setTimeout(z, 300));
        const l = document.body.innerText.length;
        st = P == 0 && l == last ? st + 1 : 0;
        last = l;
      }
      const o = PROBE();
      if (location.pathname != r) o.at = location.pathname + location.search;
      if (L.length) o.log = [...new Set(L)].slice(0, 6);
      RES[r] = o;
    }
    DONE = true;
  })();
  return "started";
};
