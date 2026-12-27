import { SHOT_MAX } from "@10rota/shared";

const SIDE = 256;
/** What Instagram shows at full width. */
const POST_SIDE = 1080;

/** Draws a picture again and gives it back as base64 JPEG, without the place and time a phone hides inside. */
async function draw(file: File, plan: (w: number, h: number) => { from: [number, number, number, number]; to: [number, number] }, sharp: number[]) {
  const picture = await createImageBitmap(file);
  const { from, to } = plan(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = to;
  const pen = canvas.getContext("2d");
  if (!pen || !to[0] || !to[1]) return null;
  // JPEG has no see-through, and would turn it black.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, ...to);
  pen.drawImage(picture, ...from, 0, 0, ...to);
  picture.close();
  for (const quality of sharp) {
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (data && data.length * 0.75 <= SHOT_MAX) return data;
  }
  return null;
}

/** A small square for a person's face. null when the file can't be read. */
export const small = (file: File) =>
  draw(file, (w, h) => ({ from: [(w - Math.min(w, h)) / 2, (h - Math.min(w, h)) / 2, Math.min(w, h), Math.min(w, h)], to: [SIDE, SIDE] }), [0.86]).catch(() => null);

/** The tallest and widest shapes Instagram takes, a hair inside so rounding can't tip one over. */
const TALL = 0.802;
const WIDE = 1.9;

/** A photo for a post: whole unless it is too tall or too wide to post, no bigger than it is shown, and only as sharp as fits. null when the file can't be read. */
export const forPosts = (file: File) =>
  draw(
    file,
    (w, h) => {
      const [cw, ch] = [Math.min(w, h * WIDE), Math.min(h, w / TALL)];
      const k = Math.min(1, POST_SIDE / Math.max(cw, ch));
      return { from: [(w - cw) / 2, (h - ch) / 2, cw, ch], to: [Math.round(cw * k), Math.round(ch * k)] };
    },
    [0.84, 0.74, 0.6, 0.45],
  ).catch(() => null);
