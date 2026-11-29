// The village's fire (docs/GAME.md, The first playable): a ring of stones, a bed of coals breathing
// orange, five split logs leaned in over it charring at their feet, flames licking up between them,
// wood smoke leaning over on the wind, sparks riding the heat, and the warm light that flickers over
// the snow, the faces round it and the flakes falling through it. Where the world puts it
// (`village.fire`) is the world's; this only draws it and its light.
import { hash2, type World } from "@zimovye/world";
import {
  abs,
  attribute,
  float,
  mix,
  positionLocal,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { additive, behindWorld } from "./overlay";
import type { Puffs } from "./puffs";

const FLAMES = 7;

export function makeFire(world: World, detail: THREE.Texture, puffs: Puffs) {
  const [fx, fy, fz] = world.village.fire;
  const group = new THREE.Group();
  group.position.set(fx, fy, fz);
  const r = (i: number, k: number) => hash2(i, k, 7);

  // the stones round it, sooted on the inside
  {
    const n = 11;
    const geo = new THREE.IcosahedronGeometry(0.17, 1);
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
    mat.colorNode = mix(
      vec3(0.05, 0.045, 0.04),
      vec3(0.2, 0.19, 0.17),
      smoothstep(-0.05, 0.1, positionLocal.y),
    );
    const stones = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r(i, 1) * 0.3,
        d = 0.56 + r(i, 2) * 0.06;
      e.set(r(i, 3) * 3, r(i, 4) * 6, r(i, 5) * 3);
      m.compose(
        new THREE.Vector3(Math.cos(a) * d, 0.04, Math.sin(a) * d),
        q.setFromEuler(e),
        new THREE.Vector3(0.9 + r(i, 6) * 0.5, 0.6 + r(i, 7) * 0.3, 0.9 + r(i, 8) * 0.4),
      );
      stones.setMatrixAt(i, m);
    }
    stones.castShadow = true;
    group.add(stones);
  }

  // the coals: a bed that breathes, brightest at its heart
  {
    const geo = new THREE.CircleGeometry(0.47, 28).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicNodeMaterial();
    const q = uv().sub(0.5);
    const n = texture(detail, q.mul(1.3).add(vec2(time.mul(0.013), time.mul(-0.009)))).x;
    const breathe = texture(detail, vec2(time.mul(0.05), 0.37)).y;
    const heart = smoothstep(0.5, 0.05, q.length());
    const glow = smoothstep(0.42, 0.72, n.add(heart.mul(0.25))).mul(breathe.mul(0.6).add(0.6));
    mat.colorNode = mix(vec3(0.03, 0.025, 0.02), vec3(2.6, 0.75, 0.12), glow.mul(heart.mul(0.7).add(0.3)));
    const coals = new THREE.Mesh(geo, mat);
    coals.position.y = 0.03;
    group.add(coals);
  }

  // the logs, leaned in: charred black, glowing where the coals have them
  {
    const geo = new THREE.CylinderGeometry(0.055, 0.075, 1.0, 8, 4);
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
    const burn = smoothstep(-0.05, -0.5, positionLocal.y);
    const crack = texture(
      detail,
      vec2(positionLocal.y.mul(2.3), positionLocal.x.add(positionLocal.z).mul(6)),
    ).x;
    mat.colorNode = mix(vec3(0.075, 0.055, 0.04), vec3(0.015, 0.012, 0.01), burn);
    mat.emissiveNode = vec3(2.2, 0.55, 0.08)
      .mul(burn.mul(smoothstep(0.5, 0.75, crack.add(burn.mul(0.2)))))
      .mul(
        texture(detail, vec2(time.mul(0.07), crack))
          .y.mul(0.8)
          .add(0.4),
      );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + r(i, 9) * 0.4;
      const log = new THREE.Mesh(geo, mat);
      // its foot on the ring's inside, its top leaned in over the middle
      const foot = new THREE.Vector3(Math.cos(a) * 0.42, 0.03, Math.sin(a) * 0.42);
      const top = new THREE.Vector3(
        Math.cos(a + 2.6) * 0.06,
        0.62 + r(i, 10) * 0.1,
        Math.sin(a + 2.6) * 0.06,
      );
      log.position.copy(foot).add(top).multiplyScalar(0.5);
      log.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize());
      log.scale.y = top.distanceTo(foot);
      log.castShadow = true;
      group.add(log);
    }
  }

  // the flames: quads turned to the camera about the upright, each licking up on its own beat
  const right = uniform(new THREE.Vector3(1, 0, 0));
  let flames: THREE.Mesh;
  {
    const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute("position", plane.getAttribute("position"));
    geo.setAttribute("uv", plane.getAttribute("uv"));
    geo.setAttribute("normal", plane.getAttribute("normal"));
    geo.instanceCount = FLAMES;
    const A = new Float32Array(FLAMES * 4);
    for (let i = 0; i < FLAMES; i++) {
      const a = r(i, 11) * 6.28,
        d = i === 0 ? 0 : 0.08 + r(i, 12) * 0.14;
      A.set([Math.cos(a) * d, Math.sin(a) * d, i === 0 ? 1.15 : 0.6 + r(i, 13) * 0.45, r(i, 14) * 10], i * 4);
    }
    geo.setAttribute("flame", new THREE.InstancedBufferAttribute(A, 4));
    const F = attribute("flame", "vec4");
    // drawn over the settled image (overlay.ts: no square shaded behind each by the occlusion), hidden
    // where anyone stands in front of the fire
    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    additive(mat);
    mat.fog = false;
    mat.positionNode = vec3(F.x, 0.05, F.y)
      .add(right.mul(positionLocal.x.mul(0.5)))
      .add(vec3(0, positionLocal.y.mul(F.z), 0));
    const q = uv();
    const t = time.add(F.w);
    const n1 = texture(detail, vec2(q.x.mul(0.45).add(F.w), q.y.mul(0.6).sub(t.mul(0.75)))).x;
    const n2 = texture(detail, vec2(q.x.mul(1.1).sub(F.w), q.y.mul(1.3).sub(t.mul(1.5)))).y;
    // a tongue: wide at the foot, drawn to a point, its edge torn by the rising noise
    const x = q.x.sub(0.5).add(n1.sub(0.5).mul(0.5).mul(q.y));
    const half = mix(float(0.38), float(0.02), q.y.pow(0.7));
    const body = smoothstep(half, half.mul(0.2), abs(x));
    const top = smoothstep(float(1), n2.mul(0.55).add(0.3), q.y);
    const shape = body.mul(top).mul(smoothstep(0, 0.12, q.y));
    const heat = shape.mul(float(1).sub(q.y.mul(0.6)));
    const deep = mix(vec3(0.85, 0.16, 0.03), vec3(1, 0.52, 0.12), smoothstep(0.08, 0.45, heat));
    // (the shape goes into the colour itself: added light, nothing where there's no flame)
    mat.colorNode = mix(deep, vec3(1, 0.86, 0.58), smoothstep(0.55, 0.92, heat)).mul(
      shape.mul(2.6).mul(behindWorld(0.12)),
    );
    mat.opacityNode = float(1);
    flames = new THREE.Mesh(geo, mat);
    flames.position.set(fx, fy, fz);
    flames.frustumCulled = false;
    flames.renderOrder = 2;
  }

  // the light: warm, low, never still
  const light = new THREE.PointLight(0xff8a3a, 0, 24, 1.8);
  light.position.set(0, 0.85, 0);
  group.add(light);
  const at = new THREE.Vector3(fx, fy + 0.85, fz);

  let clock = 0,
    smokeT = 0;
  return {
    group,
    /** the flames, for the overlay (overlay.ts) */
    flames,
    /** where its light comes from, for the falling snow it warms (particles.ts) */
    at,
    /** how bright it burns now (the light's intensity) */
    get strength() {
      return light.intensity;
    },
    update(dt: number, camera: THREE.Camera) {
      clock += dt;
      const flick =
        0.84 +
        0.08 * Math.sin(clock * 11.3) +
        0.05 * Math.sin(clock * 23.7 + 1.3) +
        0.06 * Math.sin(clock * 5.1 + Math.sin(clock * 1.7) * 2);
      light.intensity = 7 * flick;
      light.position.set(
        Math.sin(clock * 7.3) * 0.05,
        0.85 + Math.sin(clock * 9.1) * 0.04,
        Math.cos(clock * 6.1) * 0.05,
      );
      // the flames face the camera about the upright
      right.value.set(camera.position.z - fz, 0, fx - camera.position.x).normalize();
      smokeT += dt;
      if (smokeT > 0.22) {
        smokeT = 0;
        puffs.smoke(fx, fy + 1.15, fz);
      }
      if (Math.random() < dt * 1.6) puffs.sparks(fx, fy + 0.5, fz, 1 + Math.floor(Math.random() * 4));
    },
  };
}

export type Fire = ReturnType<typeof makeFire>;
