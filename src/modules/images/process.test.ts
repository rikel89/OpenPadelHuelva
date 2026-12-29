import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { MAX_UPLOAD_BYTES } from "./limits";
import { readImage } from "./process";

vi.mock("server-only", () => ({}));

const canvas = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 0, g: 61, b: 145, alpha: 0.5 } } });
const file = (content: Buffer | string) =>
  new File([typeof content === "string" ? content : new Uint8Array(content)], "imagen");

describe("imagen subida", () => {
  it("se reduce, conserva la transparencia y pierde los metadatos", async () => {
    const photo = await canvas(3000, 4200).png().withExif({ IFD0: { Artist: "Prueba" } }).toBuffer();
    const result = await readImage(file(photo), "poster");
    if (result.status !== "ok") throw new Error(result.status);
    expect([result.data.width, result.data.height]).toEqual([1286, 1800]);
    const stored = await sharp(Buffer.from(result.data.content, "base64")).metadata();
    expect(stored).toMatchObject({ format: "webp", hasAlpha: true, width: 1286, height: 1800 });
    expect(stored.exif).toBeUndefined();
  });

  it("no agranda las pequeñas y endereza las giradas", async () => {
    const turned = await canvas(200, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    expect(await readImage(file(turned), "logo")).toMatchObject({ data: { width: 100, height: 200 } });
  });

  it("sin archivo no hay imagen", async () => {
    expect(await readImage(file(""), "logo")).toEqual({ status: "empty" });
    expect(await readImage(null, "logo")).toEqual({ status: "empty" });
  });

  it.each([
    ["un texto", "<script>alert(1)</script>"],
    ["un SVG", '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'],
    ["una imagen cortada", Buffer.from("89504e470d0a1a0a0000", "hex")],
    ["un archivo enorme", Buffer.alloc(MAX_UPLOAD_BYTES + 1)],
  ])("rechaza %s", async (_, content) => {
    expect((await readImage(file(content), "poster")).status).toBe("invalid");
  });
});
