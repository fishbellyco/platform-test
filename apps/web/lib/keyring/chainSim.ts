// A closed ball chain hanging from a hook, with things threaded on it, under real gravity.
// Units are millimetres, grams (roughly) and seconds. z is up. No rendering in here.
//
// Position-based dynamics: small steps, each one moves everything freely and then pulls it back
// to what a ball chain allows (fixed links, limited bend), so it stays stable at any frame rate.

export type Vec3 = [number, number, number];

export interface Hanger {
  id: string;
  /** From the ring to the centre of mass, in the model's own axes. */
  toCentre: Vec3;
  /** Half-width used to stop neighbours overlapping. */
  radius: number;
  mass: number;
  /** Keep the chain out of a solid lid: cylinder radius, its axis, and its top, relative to the ring. */
  lid?: { radius: number; axisY: number; top: number };
}

export interface Body extends Hanger {
  /** Position along the chain, in balls from the hook. Slides towards `rest`. */
  at: number;
  rest: number;
  slideSpeed: number;
  centre: Vec3;
  velocity: Vec3;
  yaw: number;
  yawSpeed: number;
  /** Column-major 3x3: model axes to world. */
  rotation: number[];
  ring: Vec3;
}

export const BALLS = 46;
export const PITCH = 3.3;
const GRAVITY = 9810; // mm/s²
const STEP = 1 / 960;
const BALL_MASS = 0.35;
const MIN_BEND = 1.35; // closest that balls two apart can get, in pitches
const AIR = 0.9; // fraction of speed lost per second
const LINK_FRICTION = 5; // extra loss inside the chain and at the rings

const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Rotation taking unit vector a to unit vector b by the shortest route. Column-major. */
function turn(a: Vec3, b: Vec3): number[] {
  const v = cross(a, b);
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k = 1 / Math.max(1 + c, 1e-6);
  const [x, y, z] = v;
  return [c + x * x * k, x * y * k + z, x * z * k - y, x * y * k - z, c + y * y * k, y * z * k + x, x * z * k + y, y * z * k - x, c + z * z * k];
}
function multiply(a: number[], b: number[]): number[] {
  const out = new Array<number>(9);
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      out[c * 3 + r] = a[r]! * b[c * 3]! + a[3 + r]! * b[c * 3 + 1]! + a[6 + r]! * b[c * 3 + 2]!;
    }
  }
  return out;
}

export class ChainSim {
  readonly balls: Vec3[] = [];
  private readonly speeds: Vec3[] = [];
  private readonly before: Vec3[] = [];
  readonly bodies: Body[] = [];
  private spare = 0;

  constructor() {
    // Start as a hanging loop, hook at the top.
    for (let i = 0; i < BALLS; i++) {
      const t = (i / BALLS) * 2 * Math.PI;
      const R = (BALLS * PITCH) / (2 * Math.PI);
      this.balls.push([-R * 0.98 * Math.sin(t), 0.4 * Math.sin(t), R * (Math.cos(t) - 1)]);
      this.speeds.push([0, 0, 0]);
      this.before.push([0, 0, 0]);
    }
  }

  /** Thread something on next to the hook; it slides down to its place. Replaces the same id. */
  add(hanger: Hanger): void {
    const old = this.bodies.findIndex((b) => b.id === hanger.id);
    if (old >= 0) this.bodies.splice(old, 1);
    const side = hanger.id === "can" ? -1 : 1;
    const at = side < 0 ? BALLS - 5 : 5;
    const ring = this.point(at);
    const drop = length(hanger.toCentre);
    this.bodies.push({
      ...hanger,
      at,
      rest: at,
      slideSpeed: 0,
      centre: [ring[0], ring[1], ring[2] - drop],
      velocity: [0, 0, 0],
      yaw: side * 0.5,
      yawSpeed: 0,
      rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      ring,
    });
    this.arrange();
  }

  remove(id: string): void {
    const i = this.bodies.findIndex((b) => b.id === id);
    if (i >= 0) this.bodies.splice(i, 1);
    this.arrange();
  }

  /** Nudge everything sideways, as if the hand holding the hook had moved. mm/s. */
  push(dx: number, dy: number, twist = 0): void {
    for (const b of this.bodies) {
      b.velocity[0] += dx;
      b.velocity[1] += dy;
      b.yawSpeed += twist;
    }
    this.speeds.forEach((v, i) => {
      const slack = Math.min(i, BALLS - i) / (BALLS / 2);
      v[0] += dx * slack;
      v[1] += dy * slack;
    });
  }

  step(seconds: number): void {
    this.spare += Math.min(seconds, 0.1);
    while (this.spare >= STEP) {
      this.advance(STEP);
      this.spare -= STEP;
    }
  }

  /** Speed of the fastest thing in the scene, for tests and for resting the renderer. */
  liveliness(): number {
    return Math.max(...this.bodies.map((b) => length(b.velocity)), ...this.speeds.map(length));
  }

  /** Lowest points of the loop: one thing hangs in the middle, two sit just clear of each other. */
  private arrange(): void {
    const [a, b] = this.bodies;
    const middle = BALLS / 2;
    if (a && b) {
      const gap = Math.ceil((a.radius + b.radius + 1) / PITCH);
      const can = a.id === "can" ? a : b;
      const other = can === a ? b : a;
      can.rest = middle + Math.floor(gap / 2);
      other.rest = can.rest - gap;
    } else if (a) {
      a.rest = middle;
    }
  }

  private point(at: number): Vec3 {
    const i = Math.floor(at);
    const f = at - i;
    const p = this.balls[((i % BALLS) + BALLS) % BALLS]!;
    const q = this.balls[(((i + 1) % BALLS) + BALLS) % BALLS]!;
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
  }

  private advance(dt: number): void {
    const { balls, speeds, before, bodies } = this;
    this.faceFront(dt);
    const starts = bodies.map((b) => [...b.centre] as Vec3);
    for (let i = 0; i < BALLS; i++) {
      const p = balls[i]!, v = speeds[i]!, o = before[i]!;
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
      if (i === 0) continue; // on the hook
      v[2] -= GRAVITY * dt;
      for (let k = 0; k < 3; k++) p[k]! += v[k]! * dt;
    }
    for (const b of bodies) {
      b.velocity[2] -= GRAVITY * dt;
      for (let k = 0; k < 3; k++) b.centre[k]! += b.velocity[k]! * dt;
      // Slide along the chain, speeding up downhill and easing into place.
      const gap = b.rest - b.at;
      b.slideSpeed += (gap * 60 - b.slideSpeed * 13) * dt;
      b.at += b.slideSpeed * dt;
      b.yawSpeed += (-b.yaw * 30 - b.yawSpeed * 2.2) * dt;
      b.yaw += b.yawSpeed * dt;
    }

    for (let pass = 0; pass < 6; pass++) {
      for (const b of bodies) this.holdBody(b);
      for (let n = 0; n < BALLS; n++) {
        const i = pass % 2 ? BALLS - 1 - n : n;
        this.link(i, (i + 1) % BALLS, PITCH, false);
      }
      for (let i = 0; i < BALLS; i++) this.link(i, (i + 2) % BALLS, PITCH * MIN_BEND, true);
      if (bodies.length === 2) this.separate(bodies[0]!, bodies[1]!);
    }
    for (const b of bodies) {
      this.orient(b);
      this.clearLid(b);
    }

    const keep = Math.exp(-(AIR + LINK_FRICTION) * dt);
    for (let i = 0; i < BALLS; i++) {
      for (let k = 0; k < 3; k++) speeds[i]![k] = ((balls[i]![k]! - before[i]![k]!) / dt) * keep;
    }
    const keepBody = Math.exp(-AIR * dt);
    bodies.forEach((b, n) => {
      for (let k = 0; k < 3; k++) b.velocity[k] = ((b.centre[k]! - starts[n]![k]!) / dt) * keepBody;
    });
  }

  /** A light twist, like the set in a real chain, that brings the charm round to the viewer's left. */
  private faceFront(dt: number): void {
    const can = this.bodies.find((b) => b.id === "can");
    const other = this.bodies.find((b) => b.id !== "can");
    if (!can || !other) return;
    const dx = other.centre[0] - can.centre[0];
    const dy = other.centre[1] - can.centre[1];
    const l = Math.hypot(dx, dy) || 1e-6;
    const off = Math.atan2(dy, -dx); // 0 when the charm is exactly on the left
    const pull = 900 * Math.sin(off / 2) * dt;
    const [tx, ty] = [-dy / l, dx / l]; // sideways, so it turns the pair without pushing it apart
    const total = can.mass + other.mass;
    other.velocity[0] += (tx * pull * can.mass) / total;
    other.velocity[1] += (ty * pull * can.mass) / total;
    can.velocity[0] -= (tx * pull * other.mass) / total;
    can.velocity[1] -= (ty * pull * other.mass) / total;
  }

  private link(i: number, j: number, rest: number, onlyPush: boolean): void {
    const p = this.balls[i]!, q = this.balls[j]!;
    const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = length(d) || 1e-6;
    if (onlyPush && l >= rest) return;
    const wi = i === 0 ? 0 : 1;
    const wj = j === 0 ? 0 : 1;
    const f = (l - rest) / l / (wi + wj);
    for (let k = 0; k < 3; k++) {
      p[k]! += d[k]! * f * wi;
      q[k]! -= d[k]! * f * wj;
    }
  }

  /** The ring stays a fixed distance from the centre of mass, and the chain runs through the hole. */
  private holdBody(b: Body): void {
    const i = ((Math.floor(b.at) % BALLS) + BALLS) % BALLS;
    const j = (i + 1) % BALLS;
    const f = b.at - Math.floor(b.at);
    const ring = this.point(b.at);
    const d: Vec3 = [b.centre[0] - ring[0], b.centre[1] - ring[1], b.centre[2] - ring[2]];
    const l = length(d) || 1e-6;
    const wa = i === 0 ? 0 : 1 / BALL_MASS;
    const wb = j === 0 ? 0 : 1 / BALL_MASS;
    const wc = 1 / b.mass;
    const w = wa * (1 - f) * (1 - f) + wb * f * f + wc;
    const s = (l - length(b.toCentre)) / l / w;
    for (let k = 0; k < 3; k++) {
      this.balls[i]![k]! += d[k]! * s * wa * (1 - f);
      this.balls[j]![k]! += d[k]! * s * wb * f;
      b.centre[k]! -= d[k]! * s * wc;
    }
    // Balls either side of the hole line up with it, front to back.
    const settled = Math.max(0, 1 - Math.abs(b.rest - b.at) / 3);
    if (settled <= 0) return;
    const axis: Vec3 = [b.rotation[3]!, b.rotation[4]!, b.rotation[5]!];
    for (const side of [-1, 1]) {
      const n = (((Math.round(b.at) + side) % BALLS) + BALLS) % BALLS;
      if (n === 0) continue;
      for (let k = 0; k < 3; k++) {
        const want = ring[k]! + axis[k]! * PITCH * side * 0.97;
        const shift = (want - this.balls[n]![k]!) * 0.33 * settled;
        this.balls[n]![k]! += shift;
        // Equal and opposite, or the chain would push itself along.
        if (i !== 0) this.balls[i]![k]! -= shift * (1 - f);
        if (j !== 0) this.balls[j]![k]! -= shift * f;
      }
    }
  }

  private separate(a: Body, b: Body): void {
    const dx = b.centre[0] - a.centre[0];
    const dy = b.centre[1] - a.centre[1];
    const l = Math.hypot(dx, dy) || 1e-6;
    const overlap = a.radius + b.radius - l;
    if (overlap <= 0) return;
    // While one is still sliding past, ease them apart rather than snapping.
    const share = 0.25 / (a.mass + b.mass) / l;
    a.centre[0] -= dx * overlap * b.mass * share;
    a.centre[1] -= dy * overlap * b.mass * share;
    b.centre[0] += dx * overlap * a.mass * share;
    b.centre[1] += dy * overlap * a.mass * share;
  }

  /** The centre of mass always hangs along the line from the ring, so off-centre loops tilt. */
  private orient(b: Body): void {
    b.ring = this.point(b.at);
    const l = length(b.toCentre);
    const own: Vec3 = [b.toCentre[0] / l, b.toCentre[1] / l, b.toCentre[2] / l];
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const yawed: Vec3 = [own[0] * c - own[1] * s, own[0] * s + own[1] * c, own[2]];
    const d: Vec3 = [b.centre[0] - b.ring[0], b.centre[1] - b.ring[1], b.centre[2] - b.ring[2]];
    const n = length(d) || 1;
    b.rotation = multiply(turn(yawed, [d[0] / n, d[1] / n, d[2] / n]), [c, s, 0, -s, c, 0, 0, 0, 1]);
  }

  private clearLid(b: Body): void {
    if (!b.lid) return;
    const R = b.rotation;
    for (let i = 1; i < BALLS; i++) {
      const p = this.balls[i]!; // ball 0 is on the hook and never moves
      const d: Vec3 = [p[0] - b.ring[0], p[1] - b.ring[1], p[2] - b.ring[2]];
      const x = R[0]! * d[0] + R[1]! * d[1] + R[2]! * d[2];
      const y = R[3]! * d[0] + R[4]! * d[1] + R[5]! * d[2] - b.lid.axisY;
      const z = R[6]! * d[0] + R[7]! * d[1] + R[8]! * d[2];
      const sink = b.lid.top + 1.2 - z;
      if (sink > 0 && sink < 8 && x * x + y * y < b.lid.radius ** 2) {
        for (let k = 0; k < 3; k++) p[k]! += R[6 + k]! * sink;
      }
    }
  }
}
