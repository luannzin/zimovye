// The video settings: a level for each detail (what each level does is in the system that reads it),
// the resolution scale, dynamic resolution and the frame-rate cap. A preset sets every detail and a
// scale; the scale, dynamic resolution and the cap can then be moved without leaving the preset.
// Plain data: the game applies it (main.ts), the settings screen edits it (ui/app.tsx).

export type Details = {
  /** temporal upscaling (TAAU): 0 off (the canvas itself is scaled), 1 on */
  aa: number;
  /** the sun's shadow map: 1024, 2048, 2048 with long shadows over the land, 4096 over a wider box */
  shadows: number;
  /** how far trees, rocks and reeds are drawn, and how far they keep their detail */
  distance: number;
  /** 0 none, then further and thicker */
  grass: number;
  /** ambient occlusion: 0 off, 6, 12 or 16 samples */
  ao: number;
  /** the volumetric air (gfx/air.ts): 0 off, 12, 18 or 24 steps a ray */
  shafts: number;
  /** contact shadows: 0 off, 1 on, 2 finer */
  contact: number;
  /** depth of field: 0 off, 1 the world past the body a little soft */
  dof: number;
  /** the water's reflections (screen space, gfx/water.ts): 0 off, a short march, a long one */
  reflections: number;
  /** the sky as image-based light: 0 a flat hemisphere, 1 on */
  sky: number;
  /** snow, ash and embers in the air: 0 half, 1 all */
  effects: number;
  /** the foliage atlas: 0 512 px cells, 1 1024 px; the scans at half size on 0 (from the next load) */
  textures: number;
};

export type Video = Details & {
  /** share of the display's own pixels the scene renders, 0.33..2 (over 1 renders more and scales down) */
  scale: number;
  /** lowers the scale (to half, never under 33%) to hold the frame rate */
  dynamic: boolean;
  /** frames per second at most, 24..240; 0 is the display's own rate */
  fps: number;
};

export const SCALE_MIN = 0.33,
  SCALE_MAX = 2,
  FPS_MIN = 24,
  FPS_MAX = 240;

export const PRESET_NAMES = ["Baixo", "Médio", "Alto", "Ultra"];
/** The resolution scale each preset starts at. */
const PRESET_SCALES = [0.6, 0.8, 1, 1];

/**
 * Each detail as the settings screen shows it: its name, its levels, what it does, and its level in
 * each preset (Low, Medium, High, Ultra).
 */
export const DETAILS: {
  key: keyof Details;
  label: string;
  levels: string[];
  hint: string;
  presets: number[];
}[] = [
  {
    key: "aa",
    label: "Reconstrução",
    levels: ["Desligada", "Temporal"],
    hint: "Refaz uma imagem nítida em resolução cheia a partir dos últimos quadros. Desligada, escala a tela.",
    presets: [0, 1, 1, 1],
  },
  {
    key: "shadows",
    label: "Sombras",
    levels: ["Baixo", "Médio", "Alto", "Ultra"],
    hint: "O mapa de sombras do sol.",
    presets: [0, 1, 2, 3],
  },
  {
    key: "distance",
    label: "Distância de visão",
    levels: ["Baixo", "Médio", "Alto", "Ultra"],
    hint: "Até onde árvores e pedras são desenhadas, e mantêm o detalhe.",
    presets: [0, 1, 2, 3],
  },
  {
    key: "grass",
    label: "Grama",
    levels: ["Desligada", "Baixo", "Médio", "Alto"],
    hint: "Até onde vai, e quão densa.",
    presets: [0, 1, 2, 3],
  },
  {
    key: "ao",
    label: "Oclusão de ambiente",
    levels: ["Desligada", "Baixo", "Médio", "Alto"],
    hint: "Sombra suave nos cantos e debaixo das coisas.",
    presets: [0, 1, 2, 3],
  },
  {
    key: "shafts",
    label: "Névoa volumétrica",
    levels: ["Desligado", "Baixo", "Médio", "Alto"],
    hint: "A névoa acesa pelo sol, com raios entre as árvores.",
    presets: [0, 1, 2, 3],
  },
  {
    key: "contact",
    label: "Sombras de contato",
    levels: ["Desligadas", "Ligadas", "Finas"],
    hint: "As sombras curtas sob as pedras e no pé das paredes, de perto. Granuladas nas encostas de neve.",
    // (off in every preset: on snow their screen-space march leaves pepper and stair-steps)
    presets: [0, 0, 0, 0],
  },
  {
    key: "dof",
    label: "Profundidade de campo",
    levels: ["Desligada", "Ligada"],
    hint: "Para além do seu sobrevivente o mundo fica um pouco suave, como através de uma lente.",
    presets: [0, 1, 1, 1],
  },
  {
    key: "reflections",
    label: "Reflexos",
    levels: ["Desligados", "Baixo", "Alto"],
    hint: "As margens, as árvores e os corpos espelhados na água aberta e no gelo escuro.",
    presets: [0, 1, 2, 2],
  },
  {
    key: "sky",
    label: "Luz do céu",
    levels: ["Plana", "Completa"],
    hint: "O próprio céu como a luz que preenche a sombra.",
    presets: [0, 1, 1, 1],
  },
  {
    key: "effects",
    label: "Clima",
    levels: ["Leve", "Completo"],
    hint: "Neve, cinza e brasas no ar.",
    presets: [0, 0, 1, 1],
  },
  {
    key: "textures",
    label: "Texturas",
    levels: ["Baixo", "Alto"],
    hint: "Folhas, agulhas e superfícies fotografadas. As fotos mudam na próxima carga.",
    presets: [0, 1, 1, 1],
  },
];

const KEYS = DETAILS.map((d) => d.key);
/** The details the lens reads (gfx/post.ts): a change rebuilds only the lens, at once. */
export const LENS: (keyof Details)[] = ["aa", "ao", "shafts", "contact", "dof"];
/** The rest: a change rebuilds what's drawn in the world, compiled beside what's showing (main.ts). */
export const DRESS = KEYS.filter((k) => !LENS.includes(k));

export const differ = (a: Details, b: Details, keys: (keyof Details)[]) => keys.some((k) => a[k] !== b[k]);

/** The preset every detail matches, or -1 (custom). */
export const presetOf = (v: Details) =>
  PRESET_NAMES.findIndex((_, p) => DETAILS.every((d) => d.presets[p] === v[d.key]));

/** `v` with every detail and the scale of preset `p`. */
export const withPreset = (v: Video, p: number): Video => ({
  ...v,
  ...Object.fromEntries(DETAILS.map((d) => [d.key, d.presets[p]])),
  scale: PRESET_SCALES[p],
});

/** Settings saved in this browser, else the preset `first` (a first visit's guess). */
export function loadVideo(first: number): Video {
  const base = withPreset({ dynamic: false, fps: 0 } as Video, first);
  try {
    const current = localStorage.getItem(KEY);
    const second = current ?? localStorage.getItem("video.2");
    const saved = JSON.parse(second ?? localStorage.getItem("video") ?? "null");
    if (saved && typeof saved === "object") {
      // (saves from before contact shadows went off by default are read without that detail, and
      // saves from before dynamic resolution went off by default take the new default once)
      if (second === null) delete saved.contact;
      if (current === null) delete saved.dynamic;
      const v = { ...base, ...saved } as Video;
      // (saves from before depth of field keep the preset they matched: on, unless that was Low)
      if (!("dof" in saved)) {
        v.dof = 1;
        if (presetOf(v) < 0) v.dof = 0;
      }
      // anything out of range (an older save, a hand edit) falls back to the preset's
      for (const d of DETAILS)
        if (!Number.isInteger(v[d.key]) || v[d.key] < 0 || v[d.key] >= d.levels.length)
          v[d.key] = base[d.key];
      if (!(v.scale >= SCALE_MIN && v.scale <= SCALE_MAX)) v.scale = base.scale;
      if (v.fps !== 0 && !(v.fps >= FPS_MIN && v.fps <= FPS_MAX)) v.fps = 0;
      v.dynamic = v.dynamic === true;
      return v;
    }
  } catch {
    // unreadable: start from the guess
  }
  return base;
}

const KEY = "video.3";
export const saveVideo = (v: Video) => localStorage.setItem(KEY, JSON.stringify(v));
