// Remote files (the Boss, 2026-12-06): a proper little file explorer for the member's OWN device, the PC
// where their OG SIGNAL BOT runs. They switch it on here (off by default), then browse every drive on that
// PC and pull or push files between their phone and it. Commands ride the bot's own feed; file bytes move
// through short-lived signed links. Nothing is ever run on the PC. The bot has to be online for this to work.
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowUp,
  Download,
  File as FileIcon,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { Button } from "@/components/ui/button";
import {
  getRemoteResult,
  getRemoteStatus,
  remoteDelete,
  remoteList,
  remoteMkdir,
  remotePull,
  remotePullLink,
  remotePushBegin,
  remotePushCommit,
  remoteRename,
  setRemoteEnabled,
} from "@/lib/remote-fs.functions";
import {
  pathCrumbs,
  prettySize,
  sortedEntries,
  type RfsEntry,
  type RfsResult,
} from "@/lib/remote-fs";

/** Poll for a command's result until it lands or we give up (~30s). The bot answers on its next feed poll. */
function usePoll() {
  const poll = useServerFn(getRemoteResult);
  return useCallback(
    async (cmdId: string, tries = 20): Promise<RfsResult | null> => {
      for (let i = 0; i < tries; i++) {
        await new Promise((r) => setTimeout(r, 1600));
        const { result } = await poll({ data: { cmdId } });
        if (result) return result;
      }
      return null;
    },
    [poll],
  );
}

/** The folder that holds a path (its parent), keeping the PC's own separator. "" when it has no parent. */
function parentOf(path: string): string {
  const crumbs = pathCrumbs(path);
  if (crumbs.length <= 1) return "";
  return crumbs[crumbs.length - 2].path;
}

/** A sibling path with a new last name, for renaming. */
function siblingPath(path: string, name: string): string {
  const win = /^[a-zA-Z]:/.test(path) || path.includes("\\");
  const sep = win ? "\\" : "/";
  const parent = parentOf(path);
  if (!parent) return name;
  return parent.endsWith(sep) ? `${parent}${name}` : `${parent}${sep}${name}`;
}

export function RemoteFilesPanel() {
  const qc = useQueryClient();
  const status = useServerFn(getRemoteStatus);
  const toggle = useServerFn(setRemoteEnabled);
  const list = useServerFn(remoteList);
  const mkdir = useServerFn(remoteMkdir);
  const del = useServerFn(remoteDelete);
  const ren = useServerFn(remoteRename);
  const pull = useServerFn(remotePull);
  const pullLink = useServerFn(remotePullLink);
  const pushBegin = useServerFn(remotePushBegin);
  const pushCommit = useServerFn(remotePushCommit);
  const waitFor = usePoll();

  const q = useQuery({ queryKey: ["remote-status"], queryFn: () => status(), staleTime: 30_000 });
  const [path, setPath] = useState(""); // "" = the list of drives
  const [entries, setEntries] = useState<RfsEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const enabled = q.data?.enabled ?? false;
  const hasKey = q.data?.hasKey ?? false;
  const ready = q.data?.ready ?? false;
  const atRoot = path === "";

  const browse = useCallback(
    async (to: string) => {
      setLoading(true);
      setNote(null);
      try {
        const r = await list({ data: { path: to } });
        if (!r.ok) {
          setNote("Couldn't ask your PC to open that.");
          return;
        }
        const res = await waitFor(r.cmdId);
        if (!res) {
          setNote("Your bot didn't answer. Make sure the OG SIGNAL BOT is running on that PC.");
          return;
        }
        if (res.ok && res.op === "list") {
          setEntries(sortedEntries(res.entries));
          setPath(to);
        } else {
          setNote(res.ok ? "That isn't a folder." : res.error || "Couldn't open that.");
        }
      } finally {
        setLoading(false);
      }
    },
    [list, waitFor],
  );

  useEffect(() => {
    if (enabled && entries === null && !loading) void browse("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const flipOn = useMutation({
    mutationFn: (on: boolean) => toggle({ data: { on } }),
    onSuccess: (r, on) => {
      if (r.ok) {
        qc.setQueryData(["remote-status"], { hasKey, enabled: on, ready });
        if (on) void browse("");
        else {
          setEntries(null);
          setPath("");
        }
      }
    },
  });

  // Run a command that returns { cmdId } and wait for its ok/error, then refresh the folder.
  const runThenRefresh = async (
    start: () => Promise<{ ok: boolean; cmdId?: string; reason?: string }>,
    doing: string,
  ) => {
    setBusy(true);
    setNote(null);
    try {
      const r = await start();
      if (!r.ok || !r.cmdId) {
        setNote(r.reason === "transit" ? "File transfer isn't set up yet." : `Couldn't ${doing}.`);
        return false;
      }
      const res = await waitFor(r.cmdId);
      if (!res) {
        setNote("Your bot didn't answer. Is the OG SIGNAL BOT running on that PC?");
        return false;
      }
      if (!res.ok) {
        setNote(res.error || `Couldn't ${doing}.`);
        return false;
      }
      await browse(path);
      return true;
    } finally {
      setBusy(false);
    }
  };

  const onNewFolder = async () => {
    const name = window.prompt("New folder name");
    if (!name) return;
    const ok = await runThenRefresh(() => mkdir({ data: { path, name } }), "make that folder");
    if (ok) toast.success("Folder created");
  };

  const onRename = async (e: RfsEntry) => {
    const to = window.prompt("Rename to", e.name);
    if (!to || to === e.name) return;
    const ok = await runThenRefresh(
      () => ren({ data: { path: e.path, to: siblingPath(e.path, to) } }),
      "rename that",
    );
    if (ok) toast.success("Renamed");
  };

  const onDelete = async (e: RfsEntry) => {
    if (!window.confirm(`Delete ${e.dir ? "folder" : "file"} "${e.name}" from your PC?`)) return;
    const ok = await runThenRefresh(() => del({ data: { path: e.path } }), "delete that");
    if (ok) toast.success("Deleted");
  };

  // Pull a file down to the phone: the bot uploads it to a link, then we fetch the link and open it.
  const onDownload = async (e: RfsEntry) => {
    setBusy(true);
    setNote(null);
    try {
      const started = await pull({ data: { path: e.path } });
      if (!started.ok || !started.cmdId) {
        setNote(
          started.reason === "transit"
            ? "File transfer isn't set up yet."
            : "Couldn't fetch that file.",
        );
        return;
      }
      const res = await waitFor(started.cmdId);
      if (!res || !res.ok) {
        setNote(res?.ok === false ? res.error : "Your bot didn't answer. Is it running?");
        return;
      }
      const link = await pullLink({ data: { token: started.token } });
      if (!link.ok) {
        setNote("The file didn't come through. Try again.");
        return;
      }
      const a = document.createElement("a");
      a.href = link.url;
      a.download = e.name;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success("Downloading to this device");
    } finally {
      setBusy(false);
    }
  };

  // Push a file from the phone up to the PC: upload to a link, then the bot writes it into this folder.
  const onUpload = async (file: File) => {
    if (file.size > 50 * 1024 * 1024) {
      setNote("That file is over 50 MB. Send a smaller one.");
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const begin = await pushBegin();
      if (!begin.ok) {
        setNote(
          begin.reason === "transit"
            ? "File transfer isn't set up yet."
            : "Couldn't start the upload.",
        );
        return;
      }
      const put = await fetch(begin.url, {
        method: "PUT",
        headers: { "content-type": file.type || "application/octet-stream", "x-upsert": "true" },
        body: file,
      });
      if (!put.ok) {
        setNote("The upload didn't go through. Try again.");
        return;
      }
      const ok = await runThenRefresh(
        () => pushCommit({ data: { token: begin.token, path, name: file.name } }),
        "save that to your PC",
      );
      if (ok) toast.success("Sent to your PC");
    } finally {
      setBusy(false);
    }
  };

  if (q.isLoading) {
    return (
      <SettingsCard icon={<HardDrive className="h-5 w-5" />} title="Remote files" tone="slate">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking…
        </div>
      </SettingsCard>
    );
  }

  if (!hasKey) {
    return (
      <SettingsCard
        icon={<HardDrive className="h-5 w-5" />}
        title="Remote files"
        tone="slate"
        hint="Reach your bot's PC from your phone."
      >
        <p className="text-sm text-muted-foreground">
          Connect your OG SIGNAL BOT first. Once it's linked to your account, you can browse its PC
          and move files between your phone and that computer from here.
        </p>
      </SettingsCard>
    );
  }

  const crumbs = pathCrumbs(path);

  return (
    <SettingsCard
      icon={<HardDrive className="h-5 w-5" />}
      title="Remote files"
      tone="slate"
      hint="Browse your bot's PC and move files to and from your phone."
    >
      <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-background/40 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Remote access</p>
          <p className="text-xs text-muted-foreground">
            {enabled
              ? "On. Only you can see your own files, and the bot never runs anything."
              : "Off. Turn it on to reach the PC where your bot is installed."}
          </p>
        </div>
        <Button
          size="sm"
          variant={enabled ? "outline" : "default"}
          disabled={flipOn.isPending}
          onClick={() => flipOn.mutate(!enabled)}
        >
          {flipOn.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {enabled ? "Turn off" : "Turn on"}
        </Button>
      </div>

      {enabled && (
        <div className="mt-3 space-y-3">
          {!ready && (
            <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              File transfers aren't set up yet, but you can still browse folders.
            </p>
          )}

          {/* breadcrumb + actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-xs">
              <button
                type="button"
                onClick={() => browse("")}
                className="rounded px-1.5 py-0.5 font-semibold text-foreground hover:bg-white/10"
              >
                Drives
              </button>
              {crumbs.map((c) => (
                <span key={c.path} className="flex items-center gap-1">
                  <span className="text-muted-foreground">/</span>
                  <button
                    type="button"
                    onClick={() => browse(c.path)}
                    className="rounded px-1.5 py-0.5 font-semibold text-foreground hover:bg-white/10"
                  >
                    {c.label}
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                title="Refresh"
                onClick={() => browse(path)}
                disabled={loading || busy}
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="New folder"
                onClick={onNewFolder}
                disabled={busy || atRoot}
              >
                <FolderPlus className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Send a file to your PC"
                onClick={() => fileRef.current?.click()}
                disabled={busy || !ready || atRoot}
              >
                <Upload className="h-4 w-4" />
              </Button>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onUpload(f);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {note && (
            <p className="rounded-lg border border-white/10 bg-background/40 px-3 py-2 text-xs text-muted-foreground">
              {note}
            </p>
          )}

          <div className="overflow-hidden rounded-xl border border-white/10">
            {!atRoot && (
              <button
                type="button"
                onClick={() => browse(parentOf(path))}
                className="flex w-full items-center gap-2 border-b border-white/5 bg-background/40 px-3 py-2 text-left text-sm hover:bg-white/5"
              >
                <ArrowUp className="h-4 w-4 text-muted-foreground" />{" "}
                {parentOf(path) ? "Up one folder" : "All drives"}
              </button>
            )}
            {loading || busy ? (
              <div className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Talking to your PC…
              </div>
            ) : entries && entries.length ? (
              entries.map((e) => (
                <div
                  key={e.path}
                  className="flex items-center gap-2 border-b border-white/5 px-3 py-2 text-sm last:border-b-0 hover:bg-white/5"
                >
                  {e.dir ? (
                    <button
                      type="button"
                      onClick={() => browse(e.path)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {atRoot ? (
                        <HardDrive className="h-4 w-4 shrink-0 text-coin" />
                      ) : (
                        <Folder className="h-4 w-4 shrink-0 text-coin" />
                      )}
                      <span className="truncate font-medium text-foreground">{e.name}</span>
                    </button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate text-foreground">{e.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {prettySize(e.size)}
                      </span>
                    </div>
                  )}
                  {!atRoot && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      {!e.dir && ready && (
                        <button
                          type="button"
                          title="Download to this device"
                          onClick={() => onDownload(e)}
                          className="rounded p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Rename"
                        onClick={() => onRename(e)}
                        className="rounded p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => onDelete(e)}
                        className="rounded p-1.5 text-muted-foreground hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                {atRoot ? "No drives found." : "This folder is empty."}
              </div>
            )}
          </div>
        </div>
      )}
    </SettingsCard>
  );
}
