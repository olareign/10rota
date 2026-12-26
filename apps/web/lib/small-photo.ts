const SIDE = 256;

/** Cuts a picture to a small square and gives it back as base64, without the place and time a phone hides inside. null when it can't be read. */
export async function small(file: File): Promise<string | null> {
  try {
    const picture = await createImageBitmap(file);
    const side = Math.min(picture.width, picture.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const pen = canvas.getContext("2d");
    if (!pen || !side) return null;
    // JPEG has no see-through, and would turn it black.
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, SIDE, SIDE);
    pen.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
    picture.close();
    return canvas.toDataURL("image/jpeg", 0.86).split(",")[1] ?? null;
  } catch {
    return null;
  }
}
