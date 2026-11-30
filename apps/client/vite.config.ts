import { mkdirSync, writeFileSync } from "node:fs";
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

export default defineConfig({
  // relative asset paths: the same build works at a domain root and under a subpath
  base: "./",
  plugins: [react(), tailwindcss(), shots()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { target: "es2023", chunkSizeWarningLimit: 2000 },
  worker: { format: "es" },
});
