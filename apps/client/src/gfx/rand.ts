import { floatBitsToUint, hash } from "three/tsl";
import type * as THREE from "three/webgpu";

/**
 * A random in [0, 1) from any float. Three's `hash` takes its seed as an unsigned integer, so a
 * negative seed clamps to 0 and a fraction drops to its whole part: everything west or south of the
 * world's middle shared one random, and seeds under one (a random fed back in) collapsed to a
 * handful. The float's own bits are the seed instead.
 */
export const rand = (x: THREE.Node<"float">) => hash(floatBitsToUint(x));
