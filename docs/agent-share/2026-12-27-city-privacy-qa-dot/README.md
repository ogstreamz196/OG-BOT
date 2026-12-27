# Squishy City public privacy notice — JavaScript-disabled verification, 27 Dec 07:23 UTC

Current published revision 7284c515b02ad9d833bd79a5e6f207eb47157d27. Fresh public GET /privacy returned the updated website visitor statistics disclosure. HTML SHA256 cc0d9a1567bb24779355c0a97f70abffd2861c0babf4c1d1a1cc9b84cd00eeda; the host analytics script is still injected into the **live** web page. It and every other script were stripped from the local fixture, JavaScript disabled, all browser requests intercepted and DNS blocked; no token, original HTML, real telemetry or player data is stored or shared.

All three 390×844, 844×390, 1440×900 public markup replays passed: the article top and visitor statistics section are visible/readable, /privacy#delete lands directly on “Deleting information” at y=0 with 20px heading, page scroll width equals viewport, no blocked or missing requested static assets. Nine actual screenshots, reviewed and archived as three labelled compact sheets. This verifies **readability only**, not deletion implementation or legal adequacy, app tracking absence, installed APK upgrades, or compliance certification. The separate SCAN-46 APK verification remains pending.

- portrait.webp — top, visitor statistics, delete section at phone portrait.
- landscape.webp — same at phone landscape.
- desktop.webp — same at desktop.
- results.json — current public static asset hashes, three measured viewport checks.
- screenshots.json — nine original screenshot hashes and dimensions.
- check.py — isolated reproducible no-JavaScript browser fixture, no credentials.
