// What a frame costs, for the H overlay and the bench (docs/PLAN.md, *The performance and fidelity
// pass*, A0): each pass's GPU time from three's timestamp queries and the CPU time spent handing it
// over, read through three's RendererInspector, beside the CPU time of the game's update and of the
// whole submit, and the draw calls and triangles. The inspector keeps a record of every pass it sees
// (a few objects a pass, every frame), so it is attached only while measuring.
import { RendererInspector } from "three/addons/inspector/RendererInspector.js";
import type * as THREE from "three/webgpu";

/** One pass or compute dispatch as the inspector records it (its typings leave these out). */
type Call = {
  name: string;
  gpu: number;
  cpu: number;
  gpuNotAvailable?: boolean;
  renderTarget?: THREE.RenderTarget | null;
};
type Frame = { renders: Call[]; computes: Call[] };

/** The pass's name as it reads in the table: three's own names, without their sub-pass suffix. */
function label(c: Call) {
  const depth = c.renderTarget?.depthTexture?.name;
  if (depth === "ShadowDepthTexture") return "shadows";
  if (c.name !== "Scene") return c.name.replace(/ \[.*\]$/, "") || "unnamed";
  return depth || "scene (other)";
}

/** A pass's milliseconds a frame: the GPU's, and the CPU's handing it over (with any pass drawn
 * inside it, as the shadows are inside the scene's). */
export type Pass = { name: string; gpu: number; cpu: number };

export type Costs = {
  /** frames a second, over the window */
  fps: number;
  /** the GPU's milliseconds a frame, all passes; NaN where the browser gives no timestamps. Low
   * wherever three splits a pass (a material reading the screen: the water) and restarts it with
   * the same timestamp slots, so only the part after the split is timed */
  gpu: number;
  /** milliseconds from the start of the submit until the GPU has finished the frame (WebGPU only,
   * else NaN): near the frame's own time, the GPU is what holds the frame rate. Unlike `gpu` it
   * can't be under-read by a split pass, but it carries a millisecond or so of the browser's delay */
  done: number;
  /** each pass, the costliest on the GPU first */
  passes: Pass[];
  /** the CPU's milliseconds a frame: the game's update, and handing the frame to the GPU */
  update: number;
  submit: number;
  draws: number;
  triangles: number;
};

export function makeProfile(renderer: THREE.WebGPURenderer) {
  const base = renderer.inspector;
  const backend = renderer.backend as unknown as {
    trackTimestamp: boolean;
    device?: { queue: { onSubmittedWorkDone(): Promise<void> } };
  };
  // (WebGPU writes timestamps only where the adapter has the feature; else the GPU column is n/a)
  const timestamps = renderer.hasFeature("timestamp-query");
  // sums over the window since the last `take`
  const sums = new Map<string, Pass>();
  let resolved = 0,
    timed = true,
    frames = 0,
    wall = 0,
    update = 0,
    submit = 0,
    draws = 0,
    triangles = 0,
    done = 0,
    doneN = 0;
  const add = (c: Call) => {
    if (c.gpuNotAvailable) timed = false;
    const k = label(c);
    let s = sums.get(k);
    if (!s) {
      s = { name: k, gpu: 0, cpu: 0 };
      sums.set(k, s);
    }
    s.gpu += c.gpu;
    s.cpu += c.cpu;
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
      const sent = performance.now() - submitMs;
      backend.device?.queue.onSubmittedWorkDone().then(() => {
        done += performance.now() - sent;
        doneN++;
      });
    },
    /** The averages since the last call, and a fresh window. */
    take(): Costs {
      const f = Math.max(1, frames),
        r = Math.max(1, resolved);
      const passes = [...sums.values()]
        .map((s) => ({ name: s.name, gpu: s.gpu / r, cpu: s.cpu / r }))
        .sort((a, b) => b.gpu - a.gpu || b.cpu - a.cpu);
      const out = {
        fps: wall > 0 ? frames / wall : 0,
        gpu: timed && resolved > 0 ? passes.reduce((s, p) => s + p.gpu, 0) : Number.NaN,
        done: doneN > 0 ? done / doneN : Number.NaN,
        passes,
        update: update / f,
        submit: submit / f,
        draws: Math.round(draws / f),
        triangles: Math.round(triangles / f),
      };
      sums.clear();
      resolved = frames = wall = update = submit = draws = triangles = done = doneN = 0;
      timed = true;
      return out;
    },
  };
}

const ms = (v: number) => (Number.isNaN(v) ? "n/a" : v.toFixed(2));

/** The costs as the H overlay's lines: each pass's GPU and CPU milliseconds. */
export function costLines(c: Costs) {
  const col = (v: number) => ms(v).padStart(7);
  const lines = [
    `GPU ${col(c.gpu)} ms   done ${col(c.done)} ms`,
    `CPU ${col(c.update)} +${col(c.submit)} ms`,
    `${c.draws} draws   ${(c.triangles / 1e6).toFixed(2)} M tris`,
    `${"pass".padEnd(18)}${"GPU".padStart(7)}${"CPU".padStart(7)}`,
  ];
  for (const p of c.passes)
    if (p.gpu >= 0.05 || p.cpu >= 0.05)
      lines.push(`${p.name.padEnd(18)}${col(Number.isNaN(c.gpu) ? Number.NaN : p.gpu)}${col(p.cpu)}`);
  return lines.join("\n");
}

/** The bench by part (one row per viewpoint, the water hidden) as a Markdown table: the frame's GPU
 * time and fps, then the GPU milliseconds each part saves when hidden, the costliest overall first. */
export function partTable(rows: Costs[], saved: Map<string, number>[]) {
  const total = new Map<string, number>();
  for (const r of saved) for (const [k, v] of r) total.set(k, (total.get(k) ?? 0) + v);
  const names = [...total].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const head = ["view", "fps", "GPU ms", ...names];
  const body = rows.map(
    (r, i) =>
      `| ${[String(i + 1), r.fps.toFixed(0), ms(r.gpu), ...names.map((k) => ms(saved[i].get(k) ?? 0))].join(" | ")} |`,
  );
  return [
    "The water hidden throughout. Each part: the GPU milliseconds the frame saves without it.",
    "",
    `| ${head.join(" | ")} |`,
    `|${head.map(() => "---").join("|")}|`,
    ...body,
  ].join("\n");
}

/** The bench's rows (one per viewpoint) as a Markdown table: a column for every pass seen, the
 * costliest on the GPU over the whole run first, each cell its GPU / CPU milliseconds. */
export function costTable(rows: Costs[]) {
  const total = new Map<string, number>();
  for (const r of rows) for (const p of r.passes) total.set(p.name, (total.get(p.name) ?? 0) + p.gpu);
  const names = [...total].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const head = ["view", "fps", "GPU ms", "done ms", "update ms", "submit ms", "draws", "M tris", ...names];
  const body = rows.map((r, i) => {
    const pass = new Map(r.passes.map((p) => [p.name, p]));
    const cells = [
      String(i + 1),
      r.fps.toFixed(0),
      ms(r.gpu),
      ms(r.done),
      ms(r.update),
      ms(r.submit),
      String(r.draws),
      (r.triangles / 1e6).toFixed(2),
      ...names.map((k) => {
        const p = pass.get(k);
        return p ? `${Number.isNaN(r.gpu) ? "n/a" : ms(p.gpu)} / ${ms(p.cpu)}` : "-";
      }),
    ];
    return `| ${cells.join(" | ")} |`;
  });
  return [
    "Each pass: GPU / CPU ms. Done: from the submit's start until the GPU finishes the frame; near 1000 / fps, the GPU holds the frame rate.",
    "",
    `| ${head.join(" | ")} |`,
    `|${head.map(() => "---").join("|")}|`,
    ...body,
  ].join("\n");
}
