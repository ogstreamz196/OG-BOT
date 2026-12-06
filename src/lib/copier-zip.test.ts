import { describe, expect, test } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, zipStore } from "./zip-store";
import { readMe, starterBat, STARTER_NAME, ZIP_FOLDER } from "./copier-starter";

describe("the OG SIGNAL BOT ready zip (2026-12-04)", () => {
  test("crc32 matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  test("a real unzip opens it and gets every file back as it was", () => {
    const files = [
      { name: `${ZIP_FOLDER}/${STARTER_NAME}`, text: starterBat() },
      { name: `${ZIP_FOLDER}/README.txt`, text: readMe() },
      { name: `${ZIP_FOLDER}/config.ini`, text: "[copier]\ntoken = ogk_test_token_value_123456\n" },
    ];
    const dir = mkdtempSync(join(tmpdir(), "ogzip-"));
    const zip = join(dir, "t.zip");
    writeFileSync(zip, zipStore(files));
    let python = true;
    try {
      execFileSync("python3", ["--version"]);
    } catch {
      python = false;
    }
    if (!python) return;
    const out = join(dir, "out");
    execFileSync("python3", [
      "-I",
      "-c",
      "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;z.extractall(sys.argv[2])",
      zip,
      out,
    ]);
    for (const f of files) expect(readFileSync(join(out, f.name), "utf8")).toBe(f.text);
  });

  test("the starter installs Python if needed, starts with Windows and keeps the copier running", () => {
    const bat = starterBat();
    expect(bat).toContain("\r\n");
    expect(bat).not.toMatch(/[^\r]\n/);
    expect(bat).toContain("winget install -e --id Python.Python.3.12");
    expect(bat).toContain("-r requirements.txt");
    expect(bat).toContain("Startup\\OG SIGNAL BOT.lnk");
    expect(bat).toMatch(/:run[\s\S]*og_copier\.py[\s\S]*goto run/);
    expect(bat).toContain("Copy Trader B0T");
  });
});

describe("the bot keeps itself up to date (2026-12-06)", () => {
  test("the starter starts the new version straight away after an update", () => {
    expect(starterBat()).toContain("if %errorlevel%==3 (");
    expect(starterBat()).toContain("goto run");
    // A new starter from the self-update is swapped in by one parenthesised line, read before the swap.
    expect(starterBat()).toContain('if exist "%~f0.new" (copy /y "%~f0.new" "%~f0" >nul & del "%~f0.new" & start');
  });

  test("og_copier.py checks the site's version file and exits with the update code", () => {
    const py = readFileSync(join(process.cwd(), "tools/mt5-copier/og_copier.py"), "utf8");
    expect(py).toContain('f"{FILES_URL}/version.json"');
    expect(py).toContain("UPDATE_EXIT = 3");
    expect(py).toContain("MT5_INSTALLER = \"https://www.vantagemarkets.com/files/download-20180830/MT5_Windows/\"");
    expect(py).toContain("SIGNALS_SHORTCUT = \"https://signals.ogbot.co.uk/\"");
    expect(py).toContain('getattr(sys, "frozen", False)');
  });
});
