import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * Dev only: `POST /__shot?name=x` with a PNG body writes `shots/x.png` at the repository's root
 * (gitignored), so frames at the fixed viewpoints can be compared at full resolution (`__game.shot`);
 * `&ext=md` writes the bench's table as `shots/x.md` instead (main.ts `bench`).
 */
const shots = (): Plugin => ({
  name: "shots",
  apply: "serve",
  configureServer(server) {
    const dir = fileURLToPath(new URL("../../shots/", import.meta.url));
    server.middlewares.use("/__shot", (req, res) => {
      const q = new URL(req.url ?? "", "http://x").searchParams;
      const name = q.get("name") ?? "",
        ext = q.get("ext") ?? "png";
      if (req.method !== "POST" || !/^[\w-]{1,64}$/.test(name) || (ext !== "png" && ext !== "md")) {
        res.statusCode = 400;
        res.end();
        return;
      }
      const parts: Buffer[] = [];
      req.on("data", (c: Buffer) => parts.push(c));
      req.on("end", () => {
        mkdirSync(dir, { recursive: true });
        writeFileSync(`${dir}${name}.${ext}`, Buffer.concat(parts));
        res.end("ok");
      });
    });
  },
});

/**
 * three's Basis transcoder, which its KTX2 loader fetches by name from one folder (gfx/surfaces.ts),
 * served at `basis/` in dev and written there in the build, straight from the installed three so it
 * always matches the loader. (The loader's own default, a URL beside itself, points nowhere once the
 * dev server has pre-bundled it.)
 */
const basis = (): Plugin => {
  const dir = dirname(
    createRequire(import.meta.url).resolve("three/examples/jsm/libs/basis/basis_transcoder.js"),
  );
  const files = { "basis_transcoder.js": "text/javascript", "basis_transcoder.wasm": "application/wasm" };
  return {
    name: "basis",
    configureServer(server) {
      server.middlewares.use("/basis", (req, res, next) => {
        const name = (req.url ?? "").slice(1) as keyof typeof files;
        if (!(name in files)) return next();
        res.setHeader("Content-Type", files[name]);
        res.end(readFileSync(join(dir, name)));
      });
    },
    generateBundle() {
      for (const name of Object.keys(files))
        this.emitFile({ type: "asset", fileName: `basis/${name}`, source: readFileSync(join(dir, name)) });
    },
  };
};

export default defineConfig({
  // relative asset paths: the same build works at a domain root and under a subpath
  base: "./",
  plugins: [react(), tailwindcss(), shots(), basis()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { target: "es2023", chunkSizeWarningLimit: 2000 },
  worker: { format: "es" },
});
