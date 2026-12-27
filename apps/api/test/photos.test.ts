import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { KINDS, demoWorkspace, newWorkspace } from "@10rota/shared";

/** Width and height, read from the JPEG itself. */
function size(jpeg: Buffer) {
  for (let i = 2; i < jpeg.length; ) {
    const mark = jpeg[i + 1]!;
    if (mark >= 0xc0 && mark <= 0xc3) return { h: jpeg.readUInt16BE(i + 5), w: jpeg.readUInt16BE(i + 7) };
    i += 2 + jpeg.readUInt16BE(i + 2);
  }
  throw new Error("Not a JPEG");
}

it("has a copy of every ready-made picture that all three platforms take", () => {
  const now = new Date("2026-12-28T09:00:00Z");
  const used = new Set([...KINDS.flatMap((kind) => newWorkspace({ name: "Shop", kind }, now).posts), ...demoWorkspace(now).posts].map((p) => p.image));
  expect(used.size).toBeGreaterThan(10);
  for (const src of used) {
    const file = readFileSync(new URL(`../../web/public${src.replace("/photos/", "/photos/send/")}`, import.meta.url));
    const { w, h } = size(file);
    expect(w / h, src).toBeGreaterThanOrEqual(0.8);
    expect(w / h, src).toBeLessThanOrEqual(1.91);
    expect(w, src).toBeLessThanOrEqual(1080);
    expect(file.length, src).toBeLessThan(8_000_000);
  }
});
