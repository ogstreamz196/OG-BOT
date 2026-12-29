/** A bot's Telegram picture: what's allowed, and how a chosen photo is made ready. No secrets here. */
export const PHOTO_SIDE = 640;
export const PHOTO_MAX_BYTES = 900_000;

export const isJpeg = (b: Uint8Array) =>
  b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** Why a picture can't be used, or null when it can. Checked on the server before Telegram sees it. */
export function photoProblem(b: Uint8Array): string | null {
  if (!isJpeg(b)) return "That isn't a JPG picture";
  if (b.length > PHOTO_MAX_BYTES) return "That picture is too big";
  return null;
}

/** The biggest centred square in a picture, so a face in the middle stays in the circle. */
export function cropBox(width: number, height: number) {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side };
}

/** Turns any photo the phone or PC gives into a square JPG, as base64. Browser only. */
export async function squareJpeg(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file);
  const { sx, sy, side } = cropBox(picture.width, picture.height);
  if (!side) throw new Error("That picture couldn't be read");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIDE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("That picture couldn't be read");
  ctx.drawImage(picture, sx, sy, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
  picture.close();
  const url = canvas.toDataURL("image/jpeg", 0.9);
  return url.slice(url.indexOf(",") + 1);
}
