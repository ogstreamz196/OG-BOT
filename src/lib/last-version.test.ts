import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { engineRequest, RESTORED_NOTE, restoreLastVersion, versionToKeep } from "./last-version";

const finished = {
  id: "s1",
  user_id: "u1",
  status: "completed",
  completed_at: "2026-12-01T00:00:00Z",
  audio_path: "u1/s1.mp3",
  sample_path: "u1/s1.sample.mp3",
  suno_task_id: "old-task",
};

/** One song in a pretend database, plus the files that exist in storage. */
function db(row: Record<string, any>, files: string[] = [], beforeSave?: () => void) {
  const admin = {
    storage: {
      from: () => ({
        createSignedUrl: async (p: string) =>
          files.includes(p)
            ? { data: { signedUrl: p }, error: null }
            : { data: null, error: { message: "not found" } },
      }),
    },
    from: () => {
      let patch: Record<string, any> | null = null;
      const where: Array<[string, unknown]> = [];
      const q: any = {
        select: () => q,
        update: (p: Record<string, any>) => ((patch = p), q),
        eq: (k: string, v: unknown) => (where.push([k, v]), q),
        maybeSingle: async () => {
          if (patch) beforeSave?.();
          if (!where.every(([k, v]) => row[k] === v)) return { data: null, error: null };
          if (patch) Object.assign(row, patch);
          return { data: { ...row }, error: null };
        },
      };
      return q;
    },
  };
  return admin;
}

describe("keeping the last version of a finished song", () => {
  it("a failed new version gives the old one back, playable and settled", async () => {
    const previous = versionToKeep(finished);
    const row: Record<string, any> = {
      ...finished,
      status: "failed",
      audio_path: null,
      sample_path: null,
      suno_task_id: "new-task",
      retry_payload: { prompt: "x", previous },
      next_retry_at: "soon",
    };
    expect(await restoreLastVersion(db(row), "s1")).toBe(true);
    expect(row).toMatchObject({
      status: "completed",
      audio_path: "u1/s1.mp3",
      sample_path: "u1/s1.sample.mp3",
      suno_task_id: "old-task",
      next_retry_at: null,
      error_message: RESTORED_NOTE,
    });
  });

  it("songs lost before this fix come back from their files, if they're there", async () => {
    const lost = () => ({ ...finished, status: "failed", audio_path: null, sample_path: null });
    const found = lost();
    expect(await restoreLastVersion(db(found, ["u1/s1.mp3"]), "s1")).toBe(true);
    expect(found).toMatchObject({
      status: "completed",
      audio_path: "u1/s1.mp3",
      sample_path: null,
    });
    const gone = lost();
    expect(await restoreLastVersion(db(gone), "s1")).toBe(false);
    expect(gone.status).toBe("failed");
  });

  it("leaves a first-time failure, a running song and a just-started retry alone", async () => {
    const first = {
      ...finished,
      status: "failed",
      completed_at: null,
      retry_payload: { prompt: "x" },
    };
    expect(await restoreLastVersion(db(first, ["u1/s1.mp3"]), "s1")).toBe(false);
    expect(await restoreLastVersion(db({ ...finished, status: "processing" }), "s1")).toBe(false);
    const raced: Record<string, any> = {
      ...finished,
      status: "failed",
      retry_payload: { previous: versionToKeep(finished) },
    };
    expect(
      await restoreLastVersion(
        db(raced, [], () => (raced.status = "pending")),
        "s1",
      ),
    ).toBe(false);
    expect(raced.status).toBe("pending");
  });

  it("trying again after a failure still holds the same old version", () => {
    const previous = versionToKeep(finished);
    expect(versionToKeep({ status: "failed", retry_payload: { previous } })).toEqual(previous);
    expect(versionToKeep({ status: "draft" })).toBeNull();
  });

  it("never sends our note to the music engine", () => {
    expect(engineRequest({ prompt: "x", previous: {} })).toEqual({ prompt: "x" });
    expect(engineRequest(null)).toEqual({});
  });

  it("a database problem never breaks the caller", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = {
      from: () => {
        throw new Error("down");
      },
    };
    expect(await restoreLastVersion(down, "s1")).toBe(false);
  });

  it("the edge copy is identical and every way a run can end uses it", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    expect(read("supabase/functions/_shared/last-version.ts")).toBe(
      read("src/lib/last-version.ts"),
    );
    for (const f of ["suno-generate", "suno-callback", "suno-cancel", "admin-reprocess"])
      expect(read(`supabase/functions/${f}/index.ts`)).toContain("restoreLastVersion(");
    expect(
      read("src/lib/suno-auto-retry.server.ts").match(/await restoreLastVersion\(/g),
    ).toHaveLength(2);
  });
});
