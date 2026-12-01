// The snow's own light (docs/PLAN.md, S3): a lighting model that knows snow by its colour (the only
// thing in this winter bright and colourless), so whatever material it's given lights its snow as
// snow wherever the snow lies on it: the ground's, a bough's, a roof's, a rock's cap.
//
// - Blue in the shade. Out of the sun snow is lit by the sky alone, and the light that comes back
//   out of it has wandered through it, which drinks the red first: its share of the sky's light
//   leans blue (RDR2's shaded snow and trenches, refs/snow-world).
// - Glow against the sun. Looking toward a low sun, the light the snow's grains send on forward lifts
//   its surface and its thin edges (Barré-Brisebois's translucency, as three's MeshSSSNodeMaterial
//   has it), bluer for the snow it crossed. It rides the sun's shadowed light, so only what the sun
//   reaches glows.
import {
  cameraPosition,
  diffuseColor,
  dot,
  float,
  mix,
  normalView,
  positionViewDirection,
  select,
  smoothstep,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { rand } from "./rand";

type Node1 = THREE.Node<"float">;
type Node3 = THREE.Node<"vec3">;

/** What the sky's light keeps after a trip through the snow (a little less in all, less red). */
const SHADE = vec3(0.84, 0.95, 1.1);

/**
 * How much a surface is snow, 0..1: as bright as fresh snow (albedo 0.6 to 0.8) and as grey (a pale
 * oak leaf or a sheepskin is as bright, but brown).
 */
const snowy = (): Node1 => {
  const c = diffuseColor.rgb;
  const hi = c.x.max(c.y).max(c.z),
    lo = c.x.min(c.y).min(c.z);
  return smoothstep(0.38, 0.6, dot(c, vec3(0.2126, 0.7152, 0.0722))).mul(
    smoothstep(0.3, 0.12, hi.sub(lo).div(hi.max(0.001))),
  );
};

class SnowLight extends THREE.PhysicalLightingModel {
  direct(input: THREE.LightingModelDirectInput, builder: THREE.NodeBuilder) {
    super.direct(input, builder);
    const { lightDirection, lightColor, reflectedLight } = input as unknown as {
      lightDirection: Node3;
      lightColor: Node3;
      reflectedLight: { directDiffuse: Node3 };
    };
    // the view into the light through the snow, the surface bending it a little
    const through = dot(positionViewDirection, lightDirection.add(normalView.mul(0.3)).normalize().negate())
      .clamp()
      .pow(6)
      .mul(0.15);
    reflectedLight.directDiffuse.addAssign(
      through
        .mul(snowy())
        .mul(lightColor)
        .mul(diffuseColor.rgb)
        .mul(SHADE)
        .mul(1 / Math.PI),
    );
  }

  indirectDiffuse(builder: THREE.NodeBuilder) {
    // the sky's light on snow, through the snow: bluer (three reads the irradiance from the context)
    const ctx = builder.context as { irradiance: Node3 };
    const sky = ctx.irradiance;
    ctx.irradiance = sky.mul(vec3(1, 1, 1).add(SHADE.sub(1).mul(snowy())));
    super.indirectDiffuse(builder);
    ctx.irradiance = sky;
  }
}

/**
 * Glints: ice crystals in snow at `wp`, each a tiny mirror turned its own way (after Wang and Bowles
 * 2016): seeds jittered through a 3.5 cm lattice, a crystal wherever the surface passes near one.
 * They're mirrors in the lighting itself, so one flashes only where the sun or a lantern reflects off
 * it into the eye, none in the shade, and the field shifts as the eye moves, thickest toward a low
 * sun. Turned only a few degrees off the snow, so their diffuse light doesn't change (no dots), and
 * gone past 26 m, where a crystal would fall under a pixel and the upscaler turn it to crawling noise.
 * Given the surface's normal `n` (world or view space: the turns are random) and roughness, and how
 * much of it is snow, hands back both with the crystals in.
 */
export function glint(wp: Node3, n: Node3, rough: Node1, snow: Node1) {
  const gq = wp.div(0.035),
    gc = gq.floor();
  const gk = rand(gc.x.add(rand(gc.y.add(rand(gc.z).mul(1000))).mul(1000)));
  const gr = (k: number) => rand(gk.add(k));
  const crystal = smoothstep(0.2, 0.08, gq.sub(gc.add(vec3(gr(1), gr(2), gr(3)))).length())
    .mul(select(gk.lessThan(0.45), float(1), float(0)))
    .mul(smoothstep(26, 7, wp.sub(cameraPosition).length()))
    .mul(snow);
  const facet = n.add(vec3(gr(4), gr(5), gr(6)).sub(0.5).mul(0.5)).normalize();
  return { normal: mix(n, facet, crystal).normalize(), rough: mix(rough, float(0.12), crystal) };
}

/** Gives a material the snow's light, wherever its colour says it's snow. */
export function snowLit<M extends THREE.MeshStandardNodeMaterial>(m: M) {
  (m as unknown as { setupLightingModel(): THREE.LightingModel }).setupLightingModel = () => new SnowLight();
  return m;
}
