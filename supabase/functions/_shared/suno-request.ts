/**
 * What the music engine (sunoapi.org) is asked for, in one place: new songs, automatic retries and admin re-runs all send this.
 * V6.1 since 1 Jan 2027 (the Boss: "Move it to V6.1"); V5 and V4.5 are on its list of discontinued models. Saved requests from
 * before are brought up to date here too. Pure: used by the hub's functions and by the website's server.
 */
export const SUNO_MODEL = "V6_1";
/** The longest song it makes, in seconds. */
export const SUNO_MAX_SECONDS = 360;

type Request = Record<string, unknown>;

const cut = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() ? v.slice(0, max).trim() : undefined;

/**
 * The length is always sent: left out, the guide says a song is 20 seconds. Ten seconds over what was picked, so the last line
 * isn't clipped. Covers of an uploaded beat follow the beat and take no length.
 */
export function songSeconds(target: unknown): number {
  const n = Number(target);
  return Math.min(SUNO_MAX_SECONDS, (Number.isFinite(n) && n > 0 ? Math.max(30, Math.round(n)) : 180) + 10);
}

export function sunoRequest(request: Request, targetSec?: unknown): Request {
  const { usesUploadedBeat: _beat, previous: _previous, prompt, lyrics, ...rest } = request;
  const out: Request = { ...rest, model: SUNO_MODEL };
  const words = lyrics || prompt;
  const style = cut(rest.style, 1000);
  if (rest.customMode === false && !rest.uploadUrl) {
    // Only an idea: it must come with a style, and may not carry the fields of a full request.
    for (const k of ["title", "negativeTags", "vocalGender", "duration"]) delete out[k];
    out.prompt = cut(words, 3000);
    out.style = style ?? cut(words, 1000);
  } else {
    out.lyrics = cut(words, 5000);
    out.style = style;
    out.title = cut(rest.title, 80);
    out.negativeTags = cut(rest.negativeTags, 1000);
    if (rest.uploadUrl) delete out.duration;
    else out.duration = rest.duration ?? songSeconds(targetSec);
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}
