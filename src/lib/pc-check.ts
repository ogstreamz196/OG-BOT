// The PC check-up (OG SIGNAL ENGINE): what the Boss's PC has, so the next steps of the signal plan know what they
// can use: MetaTrader 5 (prices and spreads straight from Vantage, step 2), a graphics card (a free local AI, step 7),
// Python (the MetaTrader 5 bridge), memory and processor. The engine gathers it with PowerShell
// (tools/signal-engine/pc-check-run.ts); this file only reads the answer, so it is pure and tested.

export type PcGpu = { name: string; vramGb: number | null };
export type PcCheck = {
  at: string;
  cpu?: string;
  cores?: number;
  ramGb?: number;
  gpus: PcGpu[];
  /** MetaTrader 5 installs found (folder names) and whether one is running now. */
  mt5: { installs: string[]; running: boolean; vantage: boolean };
  python: string | null;
  /** What a free local AI could run on: a big model on the graphics card, a small one, or none. */
  localAi: "good" | "small" | "none";
};

/** The PowerShell the engine runs (as one -EncodedCommand). Prints one line of JSON. */
export const PC_CHECK_PS = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object { @{ name = $_.Name; ram = [double]$_.AdapterRAM } })
$nv = @()
$smi = @("$env:ProgramFiles\NVIDIA Corporation\NVSMI\nvidia-smi.exe", "$env:SystemRoot\System32\nvidia-smi.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($smi) { $nv = @(& $smi --query-gpu=name,memory.total --format=csv,noheader,nounits) }
$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name
$t = @()
foreach ($root in @($env:ProgramFiles, ([Environment]::GetFolderPath('ProgramFilesX86')), 'C:\', 'D:\')) {
  Get-ChildItem $root -Directory | ForEach-Object { if (Test-Path (Join-Path $_.FullName 'terminal64.exe')) { $t += $_.FullName } }
}
Get-ChildItem 'C:\Users\*\AppData\Roaming\MetaQuotes\Terminal\*\origin.txt' | ForEach-Object {
  $o = (Get-Content $_.FullName -Raw).Trim(); if ($o -and (Test-Path (Join-Path $o 'terminal64.exe'))) { $t += $o }
}
$run = @(Get-Process terminal64 | ForEach-Object { $_.Path })
$py = @(Get-Command python.exe, py.exe | ForEach-Object { $_.Source })
$py += @(Get-ChildItem 'C:\Users\*\AppData\Local\Programs\Python\Python3*\python.exe', "$env:ProgramFiles\Python3*\python.exe" | ForEach-Object { $_.FullName })
@{ cpu = $cpu; gpus = $gpus; nvidia = $nv; terminals = @($t | Select-Object -Unique); running = $run; python = $py } | ConvertTo-Json -Compress -Depth 4
`;

const GB = 1024 ** 3;

/** Read the PowerShell answer (plus Node's own cores and memory). Never throws. */
export function parsePcCheck(
  stdout: string,
  extra: { cores?: number; ramBytes?: number; at?: string } = {},
): PcCheck {
  let v: Record<string, unknown> = {};
  try {
    const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop() ?? "{}";
    const p = JSON.parse(line);
    if (p && typeof p === "object") v = p as Record<string, unknown>;
  } catch {
    v = {};
  }
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : x == null ? [] : [x]);
  // nvidia-smi knows the real memory (Windows reports at most 4 GB in AdapterRAM).
  const nv = new Map<string, number>();
  for (const row of list(v.nvidia)) {
    const [name, mb] = String(row)
      .split(",")
      .map((s) => s.trim());
    if (name && Number(mb) > 0)
      nv.set(name.toLowerCase(), Math.round((Number(mb) / 1024) * 10) / 10);
  }
  const gpus: PcGpu[] = list(v.gpus)
    .map((g) => {
      const o = (g ?? {}) as { name?: unknown; ram?: unknown };
      const name = String(o.name ?? "").trim();
      const fromNv = [...nv.entries()].find(
        ([n]) => name.toLowerCase().includes(n) || n.includes(name.toLowerCase()),
      );
      const ram = Number(o.ram);
      return {
        name,
        vramGb: fromNv ? fromNv[1] : ram > 0 ? Math.round((ram / GB) * 10) / 10 : null,
      };
    })
    .filter((g) => g.name && !/basic display|remote display|virtual/i.test(g.name));
  const installs = [
    ...new Set(
      list(v.terminals)
        .map((t) => String(t).trim())
        .filter(Boolean),
    ),
  ];
  const running = list(v.running).filter(Boolean).length > 0;
  const named = [...installs, ...list(v.running).map(String)].join(" ");
  const python =
    list(v.python)
      .map((p) => String(p).trim())
      .find((p) => p && !/WindowsApps/i.test(p)) ?? null;
  const best = Math.max(
    0,
    ...gpus.filter((g) => /nvidia|geforce|rtx|radeon|arc/i.test(g.name)).map((g) => g.vramGb ?? 0),
  );
  return {
    at: extra.at ?? new Date().toISOString(),
    cpu: typeof v.cpu === "string" ? v.cpu.trim() : undefined,
    cores: extra.cores,
    ramGb: extra.ramBytes ? Math.round(extra.ramBytes / GB) : undefined,
    gpus,
    mt5: {
      installs: installs.map((p) => p.split(/[\\/]/).filter(Boolean).pop() ?? p),
      running,
      vantage: /vantage/i.test(named),
    },
    python,
    localAi: best >= 8 ? "good" : best >= 4 ? "small" : "none",
  };
}

/** One plain line for the Boss's panel. */
export function pcCheckLine(c: PcCheck | null | undefined): string | null {
  if (!c) return null;
  const parts = [
    c.cpu ? `${c.cpu.replace(/\s+/g, " ")}${c.cores ? ` (${c.cores} threads)` : ""}` : null,
    c.ramGb ? `${c.ramGb} GB memory` : null,
    c.gpus.length
      ? `graphics: ${c.gpus.map((g) => `${g.name}${g.vramGb ? ` ${g.vramGb} GB` : ""}`).join(", ")}`
      : null,
    c.mt5.installs.length
      ? `MT5: ${c.mt5.vantage ? "Vantage " : ""}installed${c.mt5.running ? ", running" : ", not running"}`
      : "MT5: not installed",
    c.python ? "Python: yes" : "Python: no",
  ];
  return parts.filter(Boolean).join(" · ");
}
