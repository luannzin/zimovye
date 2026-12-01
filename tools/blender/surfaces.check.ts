// The scanned surfaces (surfaces.py) checked as the game will read them: every layer of both arrays
// transcoded by three's own Basis transcoder, the one the game ships, against surfaces.json.
//   bun tools/blender/surfaces.check.ts   prints ok
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Basis = {
  initializeBasis(): void;
  KTX2File: new (
    data: Uint8Array,
  ) => {
    isValid(): boolean;
    startTranscoding(): boolean;
    getWidth(): number;
    getHeight(): number;
    getLayers(): number;
    getImageTranscodedSizeInBytes(level: number, layer: number, face: number, format: number): number;
    transcodeImage(
      dst: Uint8Array,
      level: number,
      layer: number,
      face: number,
      format: number,
      flags: number,
      a: number,
      b: number,
    ): boolean;
    close(): void;
    delete(): void;
  };
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const req = createRequire(join(root, "apps", "client", "package.json"));
const dir = dirname(req.resolve("three/examples/jsm/libs/basis/basis_transcoder.js"));
// (the transcoder is written for a page or a worker: handed node's require, it loads here too)
const factory = new Function(
  "require",
  "__dirname",
  `${readFileSync(join(dir, "basis_transcoder.js"), "utf8")}; return BASIS;`,
)(req, dir) as (o: { wasmBinary: Buffer }) => Promise<Basis>;
const M = await factory({ wasmBinary: readFileSync(join(dir, "basis_transcoder.wasm")) });
M.initializeBasis();

const out = join(root, "apps", "client", "public", "surfaces");
const { layers } = JSON.parse(readFileSync(join(out, "surfaces.json"), "utf8")) as {
  layers: { name: string; rough: number }[];
};
const fail = (why: string) => {
  console.error(`surfaces: ${why}`);
  process.exit(1);
};

/** Each layer's mean red, green, blue and alpha (0..1) at full size, as RGBA32. */
function means(file: string) {
  const f = new M.KTX2File(new Uint8Array(readFileSync(join(out, file))));
  if (!f.isValid() || !f.startTranscoding()) fail(`${file} doesn't read`);
  if (f.getLayers() !== layers.length)
    fail(`${file} has ${f.getLayers()} layers, surfaces.json ${layers.length}`);
  const n = f.getWidth() * f.getHeight();
  const all = layers.map((_, layer) => {
    const px = new Uint8Array(f.getImageTranscodedSizeInBytes(0, layer, 0, 13));
    if (!f.transcodeImage(px, 0, layer, 0, 13, 0, -1, -1)) fail(`${file} layer ${layer} doesn't transcode`);
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) sum[c] += px[i * 4 + c];
    return sum.map((s) => s / n / 255);
  });
  f.close();
  f.delete();
  return all;
}

const color = means("color.ktx2"),
  surface = means("surface.ktx2");
layers.forEach((l, i) => {
  const [x, y, rough] = surface[i];
  if (Math.abs(x - 0.5) > 0.02 || Math.abs(y - 0.5) > 0.02) fail(`${l.name}: the normal isn't level`);
  if (Math.abs(rough - l.rough) > 0.03)
    fail(`${l.name}: roughness ${rough.toFixed(3)}, surfaces.json ${l.rough}`);
  if (!(color[i][3] > 0.05 && color[i][3] < 0.99)) fail(`${l.name}: no height in the colour's alpha`);
});
console.log("ok");
