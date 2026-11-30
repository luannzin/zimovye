// What a frame costs, for the H overlay and the bench (docs/PLAN.md, *The performance and fidelity
// pass*, A0): the GPU time of every pass from three's timestamp queries, read through its
// RendererInspector, beside the CPU time of the game's update and of submitting the frame, and the
// draw calls and triangles. The inspector keeps a record of every pass it sees (a few objects a
// pass, every frame), so it is attached only while measuring.
import { RendererInspector } from "three/addons/inspector/RendererInspector.js";
import type * as THREE from "three/webgpu";

/** One pass or compute dispatch as the inspector records it (its typings leave these out). */
type Call = {
  name: string;
  gpu: number;
  gpuNotAvailable?: boolean;
  renderTarget?: THREE.RenderTarget | null;
};
type Frame = { renders: Call[]; computes: Call[] };

/** The pass's name as it reads in the table: three's own names, without their sub-pass suffix. */
function label(c: Call) {
  const depth = c.renderTarget?.depthTexture?.name;
  if (depth === "ShadowDepthTexture") return "shadows";
  if (c.name !== "Scene") return c.name.replace(/ \[.*\]$/, "");
  return depth || "scene (other)";
}

export type Costs = {
  /** frames a second, over the window */
  fps: number;
  /** the GPU's milliseconds a frame, all passes; NaN where the browser gives no timestamps */
  gpu: number;
  /** each pass's milliseconds a frame, the costliest first */
  passes: [string, number][];
  /** the CPU's milliseconds a frame: the game's update, and handing the frame to the GPU */
  update: number;
  submit: number;
  draws: number;
  triangles: number;
};

export function makeProfile(renderer: THREE.WebGPURenderer) {
  const base = renderer.inspector;
  const backend = renderer.backend as unknown as { trackTimestamp: boolean };
  // (WebGPU writes timestamps only where the adapter has the feature; else the GPU column is n/a)
  const timestamps = renderer.hasFeature("timestamp-query");
  // sums over the window since the last `take`
  const gpu = new Map<string, number>();
  let resolved = 0,
    timed = true,
    frames = 0,
    wall = 0,
    update = 0,
    submit = 0,
    draws = 0,
    triangles = 0;
  const add = (c: Call) => {
    if (c.gpuNotAvailable) timed = false;
    const k = label(c);
    gpu.set(k, (gpu.get(k) ?? 0) + c.gpu);
  };

  class Probe extends RendererInspector {
    resolveFrame(frame: Frame) {
      resolved++;
      for (const c of frame.renders) add(c);
      for (const c of frame.computes) add(c);
    }
  }
  const probe = new Probe();
  let on = false;

  return {
    /** Starts or stops measuring. */
    measure(v: boolean) {
      if (v === on) return;
      on = v;
      backend.trackTimestamp = v && timestamps;
      if (v) renderer.inspector = probe;
      else {
        // (the frame it began is closed here, or the loop would close it again when it's back)
        if (probe.isRunning) probe.finish();
        renderer.inspector = base;
      }
      this.take();
    },
    /** One frame's CPU side, after it's submitted (main.ts). */
    frame(dt: number, updateMs: number, submitMs: number) {
      if (!on) return;
      frames++;
      wall += dt;
      update += updateMs;
      submit += submitMs;
      draws += renderer.info.render.drawCalls;
      triangles += renderer.info.render.triangles;
    },
    /** The averages since the last call, and a fresh window. */
    take(): Costs {
      const f = Math.max(1, frames),
        r = Math.max(1, resolved);
      const passes = [...gpu].map(([k, ms]) => [k, ms / r] as [string, number]).sort((a, b) => b[1] - a[1]);
      const out = {
        fps: wall > 0 ? frames / wall : 0,
        gpu: timed && resolved > 0 ? passes.reduce((s, p) => s + p[1], 0) : Number.NaN,
        passes,
        update: update / f,
        submit: submit / f,
        draws: Math.round(draws / f),
        triangles: Math.round(triangles / f),
      };
      gpu.clear();
      resolved = frames = wall = update = submit = draws = triangles = 0;
      timed = true;
      return out;
    },
  };
}

/** The costs as the H overlay's lines. */
export function costLines(c: Costs) {
  const ms = (v: number) => v.toFixed(2).padStart(6);
  const lines = [
    `GPU ${Number.isNaN(c.gpu) ? "  n/a" : ms(c.gpu)} ms   CPU ${ms(c.update)} +${ms(c.submit)} ms`,
    `${c.draws} draws   ${(c.triangles / 1e6).toFixed(2)} M tris`,
  ];
  if (!Number.isNaN(c.gpu))
    for (const [k, v] of c.passes) if (v >= 0.05) lines.push(`${k.padEnd(18)}${ms(v)}`);
  return lines.join("\n");
}

/** The bench's rows (one per viewpoint) as a Markdown table, a column for every pass seen, the
 * costliest over the whole run first. */
export function costTable(rows: Costs[]) {
  const total = new Map<string, number>();
  for (const r of rows) for (const [k, v] of r.passes) total.set(k, (total.get(k) ?? 0) + v);
  const names = [...total].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const ms = (v: number) => (Number.isNaN(v) ? "n/a" : v.toFixed(2));
  const head = ["view", "fps", "GPU ms", "update ms", "submit ms", "draws", "M tris", ...names];
  const body = rows.map((r, i) => {
    const pass = new Map(r.passes);
    const cells = [
      String(i + 1),
      r.fps.toFixed(0),
      ms(r.gpu),
      ms(r.update),
      ms(r.submit),
      String(r.draws),
      (r.triangles / 1e6).toFixed(2),
      ...names.map((k) => (Number.isNaN(r.gpu) ? "n/a" : ms(pass.get(k) ?? 0))),
    ];
    return `| ${cells.join(" | ")} |`;
  });
  return [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...body].join("\n");
}
