import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CAN, CIRCUMFERENCE, FLAVOUR_BY_ID, KEYRING_COLOURS, labelLayout, TEXT_AREA } from "@fishbelly/core";
import { BALLS, ChainSim, type Hanger } from "@/lib/keyring/chainSim";

export interface KeyringChoice {
  flavour: string;
  text: string;
  charm: string;
}

/** Centre of the loop's hole on the can. The mass centre is measured from the printed solid. */
const CAN_RING = new THREE.Vector3(0, 7.82, 51.87);
const CAN_HANGER: Hanger = {
  id: "can",
  toCentre: [0, -0.33 - CAN_RING.y, 25.04 - CAN_RING.z],
  radius: 14,
  mass: 12,
  lid: { radius: 13, axisY: -CAN_RING.y, top: 49.4 - CAN_RING.z },
};
/** Looking straight at the lettering up the side of the can, measured round from the front. */
const SIDE_VIEW = TEXT_AREA.centreS / CAN.radius;
const FRONT_VIEW = -0.32;

export class KeyringScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 10, 2000);
  private readonly controls: OrbitControls;
  private readonly sim = new ChainSim();
  /** The simulation's z-up world inside three's y-up one. */
  private readonly world = new THREE.Group();
  private readonly balls: THREE.InstancedMesh;
  private readonly links: THREE.InstancedMesh;
  private readonly clasp: THREE.Mesh;
  private readonly canvas = document.createElement("canvas");
  private readonly label: THREE.CanvasTexture;
  private readonly loader = new GLTFLoader();
  private readonly models = new Map<string, Promise<THREE.Group>>();
  private readonly shown = new Map<string, THREE.Group>();
  private readonly resizer: ResizeObserver;
  private choice: KeyringChoice = { flavour: "", text: "", charm: "" };
  private painted = "";
  private turnTo: number | null = null;
  private lastAngle: number | null = null;
  private lastSpin = 0;
  private lastTime = 0;
  private frame = 0;
  private closed = false;
  private dirty = true;

  constructor(
    private readonly host: HTMLElement,
    private readonly calm: boolean,
    private readonly onProblem: (message: string) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    const view = this.renderer.domElement;
    view.style.cssText = "display:block;width:100%;height:100%;touch-action:none;cursor:grab;outline-offset:-4px";
    view.tabIndex = 0;
    view.setAttribute("role", "img");
    view.setAttribute("aria-label", "Your keyring in 3D. Drag, or use the left and right arrow keys, to turn it.");
    view.addEventListener("keydown", this.onKey);
    host.appendChild(view);

    const room = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = room.fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environmentIntensity = 0.6;
    room.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-90, 90, 160);
    key.target.position.set(0, -80, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.normalBias = 0.4;
    Object.assign(key.shadow.camera, { left: -80, right: 80, top: 100, bottom: -80, near: 20, far: 500 });
    this.scene.add(key, key.target);

    this.world.rotation.x = -Math.PI / 2;
    this.scene.add(this.world);

    const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.2 });
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1.2, 20, 14), steel, BALLS);
    this.links = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.36, 1, 8), steel, BALLS);
    this.clasp = new THREE.Mesh(new THREE.CapsuleGeometry(1.75, 6.2, 8, 20), steel);
    for (const part of [this.balls, this.links, this.clasp]) {
      part.frustumCulled = false;
      part.castShadow = true;
      part.receiveShadow = true;
      this.world.add(part);
    }
    const hookPath = new THREE.CatmullRomCurve3(
      [[-6.5, 2.4], [-5, -1], [-2, -2.8], [2, -2.8], [5.4, -0.6], [6.4, 4], [6.4, 60]].map(([y, z]) => new THREE.Vector3(0, y, z)),
    );
    const hook = new THREE.Mesh(
      new THREE.TubeGeometry(hookPath, 90, 1.25, 14),
      new THREE.MeshStandardMaterial({ color: 0x1b1b1d, metalness: 0.3, roughness: 0.5 }),
    );
    hook.castShadow = true;
    this.world.add(hook);

    this.canvas.width = 4096;
    this.canvas.height = Math.round((CAN.labelTop - CAN.labelBottom) * (4096 / CIRCUMFERENCE));
    this.label = new THREE.CanvasTexture(this.canvas);
    this.label.colorSpace = THREE.SRGBColorSpace;
    this.label.wrapS = THREE.RepeatWrapping;
    this.label.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.controls = new OrbitControls(this.camera, view);
    Object.assign(this.controls, {
      enablePan: false,
      enableDamping: true,
      dampingFactor: 0.07,
      rotateSpeed: 0.9,
      minPolarAngle: 0.5,
      maxPolarAngle: Math.PI - 0.7,
      minDistance: 130,
      maxDistance: 420,
    });
    this.controls.addEventListener("start", () => {
      this.turnTo = null;
      view.style.cursor = "grabbing";
    });
    this.controls.addEventListener("end", () => (view.style.cursor = "grab"));
    this.controls.addEventListener("change", () => (this.dirty = true));
    this.controls.target.set(0, -66, 0);
    this.camera.position.setFromSphericalCoords(320, Math.PI / 2 - 0.05, FRONT_VIEW).add(this.controls.target);
    this.controls.update();

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.resize();
    if (calm) this.settle(4);
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Bring the scene in line with what the customer has picked so far. */
  update(next: KeyringChoice): void {
    const last = this.choice;
    this.choice = next;
    if (next.flavour && (next.flavour !== last.flavour || next.text !== last.text)) this.paintLabel();
    if (next.flavour !== last.flavour) {
      void this.hang("can", next.flavour ? "/keyring/can.glb" : "", () => CAN_HANGER);
      if (last.flavour && next.flavour) this.nudge();
    }
    if (next.charm !== last.charm) {
      void this.hang("charm", next.charm ? `/keyring/charms/${next.charm}.glb` : "", charmHanger);
    }
  }

  look(at: "front" | "side"): void {
    this.turnTo = at === "side" ? SIDE_VIEW : FRONT_VIEW;
    if (this.calm) {
      this.spinBy(this.remaining());
      this.turnTo = null;
    }
  }

  dispose(): void {
    this.closed = true;
    cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) m.dispose();
    });
    this.label.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private async hang(slot: "can" | "charm", url: string, describe: (model: THREE.Group) => Hanger): Promise<void> {
    const wanted = () => !this.closed && (slot === "can" ? !!this.choice.flavour : url.endsWith(`/${this.choice.charm}.glb`));
    if (!url) {
      this.takeOff(slot);
      return;
    }
    if (slot === "can" && this.shown.has("can")) return;
    try {
      const model = await this.load(url, slot);
      if (!wanted() || this.shown.get(slot) === model) return;
      this.takeOff(slot);
      this.shown.set(slot, model);
      this.world.add(model);
      this.sim.add(describe(model));
      if (this.calm) this.settle(8);
      this.dirty = true;
    } catch {
      this.models.delete(url);
      if (wanted()) this.onProblem("Part of the 3D preview didn't load. Check your connection and pick it again.");
    }
  }

  private takeOff(slot: string): void {
    const old = this.shown.get(slot);
    if (!old) return;
    this.world.remove(old);
    this.shown.delete(slot);
    this.sim.remove(slot);
    this.dirty = true;
  }

  private load(url: string, slot: "can" | "charm"): Promise<THREE.Group> {
    let model = this.models.get(url);
    if (!model) {
      model = this.loader.loadAsync(url).then(({ scene }) => (slot === "can" ? this.dressCan(scene) : dressCharm(scene)));
      this.models.set(url, model);
    }
    return model;
  }

  private dressCan(can: THREE.Group): THREE.Group {
    const paints: Record<string, THREE.Material> = {
      label: new THREE.MeshPhysicalMaterial({ map: this.label, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
      inside: new THREE.MeshStandardMaterial({ color: KEYRING_COLOURS.black, roughness: 0.6 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xb4b7bc, metalness: 0.75, roughness: 0.38 }),
    };
    const out = new THREE.Group();
    can.updateMatrixWorld(true);
    can.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const geometry = toCreasedNormals(o.geometry.clone().applyMatrix4(o.matrixWorld), 0.6);
      if (o.name === "label") wrapUv(geometry);
      geometry.translate(-CAN_RING.x, -CAN_RING.y, -CAN_RING.z);
      out.add(shadowed(new THREE.Mesh(geometry, paints[o.name] ?? paints.metal)));
    });
    return posed(out);
  }

  private paintLabel(): void {
    const flavour = FLAVOUR_BY_ID.get(this.choice.flavour);
    const id = `${this.choice.flavour}|${this.choice.text}`;
    if (!flavour || id === this.painted) return;
    this.painted = id;
    const { width, height } = this.canvas;
    const c = this.canvas.getContext("2d")!;
    const scale = width / CIRCUMFERENCE;
    c.fillStyle = KEYRING_COLOURS.black;
    c.fillRect(0, 0, width, height);
    const ink = { white: KEYRING_COLOURS.white, silver: KEYRING_COLOURS.silver, accent: flavour.accent };
    for (const shape of labelLayout(flavour, this.choice.text)) {
      c.fillStyle = ink[shape.colour];
      c.beginPath();
      for (const ring of shape.rings) {
        for (let i = 0; i < ring.length; i += 2) {
          c[i ? "lineTo" : "moveTo"]((ring[i]! + CIRCUMFERENCE / 2) * scale, (CAN.labelTop - ring[i + 1]!) * scale);
        }
        c.closePath();
      }
      c.fill("nonzero");
    }
    this.label.needsUpdate = true;
    this.dirty = true;
  }

  private nudge(): void {
    if (!this.calm) this.sim.push(60, 90, 2.2);
  }

  private settle(seconds: number): void {
    for (let t = 0; t < seconds; t += 0.05) this.sim.step(0.05);
    this.dirty = true;
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    const by = { ArrowLeft: -0.26, ArrowRight: 0.26 }[event.key];
    if (!by) return;
    event.preventDefault();
    this.turnTo = null;
    this.spinBy(by);
  };

  private spinBy(angle: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.camera.position.copy(offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle)).add(this.controls.target);
    this.dirty = true;
  }

  private remaining(): number {
    const gap = (this.turnTo ?? 0) - this.controls.getAzimuthalAngle();
    return Math.atan2(Math.sin(gap), Math.cos(gap));
  }

  private readonly tick = (time: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min((time - (this.lastTime || time)) / 1000, 0.1);
    this.lastTime = time;
    if (document.hidden || dt <= 0) return;

    if (this.turnTo !== null) {
      const gap = this.remaining();
      if (Math.abs(gap) < 0.004) this.turnTo = null;
      else this.spinBy(gap * (1 - Math.exp(-dt * 4.5)));
    }
    this.controls.update();
    this.feelTheSpin(dt);

    const moving = this.sim.liveliness() > 1.5;
    if (!this.calm || moving) this.sim.step(dt);
    if (!moving && !this.dirty) return;
    this.dirty = false;
    this.place();
    this.renderer.render(this.scene, this.camera);
  };

  /** Turning the keyring by hand sets it swinging: the hook speeds up, the weights lag behind. */
  private feelTheSpin(dt: number): void {
    const angle = this.controls.getAzimuthalAngle();
    if (this.lastAngle !== null && !this.calm && this.turnTo === null) {
      const d = angle - this.lastAngle;
      const spin = Math.atan2(Math.sin(d), Math.cos(d)) / dt;
      const kick = THREE.MathUtils.clamp(spin - this.lastSpin, -6, 6);
      if (Math.abs(kick) > 0.05) this.sim.push(-kick * 14 * Math.cos(angle), -kick * 14 * Math.sin(angle), kick * 0.16);
      this.lastSpin = spin;
    } else {
      this.lastSpin = 0;
    }
    this.lastAngle = angle;
  }

  private place(): void {
    const at = (i: number) => new THREE.Vector3(...this.sim.balls[((i % BALLS) + BALLS) % BALLS]!);
    const up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const none = new THREE.Vector3(0, 0, 0);
    for (let i = 0; i < BALLS; i++) {
      const p = at(i);
      const n = at(i + 1);
      const clasped = i === 3;
      this.balls.setMatrixAt(i, m.compose(p, q.identity(), clasped ? none : one));
      const along = n.clone().sub(p);
      q.setFromUnitVectors(up, along.clone().normalize());
      this.links.setMatrixAt(i, m.compose(p.clone().add(n).multiplyScalar(0.5), q, new THREE.Vector3(1, along.length(), 1)));
    }
    this.balls.instanceMatrix.needsUpdate = true;
    this.links.instanceMatrix.needsUpdate = true;
    this.clasp.position.copy(at(2)).add(at(4)).multiplyScalar(0.5);
    this.clasp.quaternion.setFromUnitVectors(up, at(4).sub(at(2)).normalize());

    for (const body of this.sim.bodies) {
      const r = body.rotation as [number, number, number, number, number, number, number, number, number];
      const model = this.shown.get(body.id);
      model?.matrix.set(r[0], r[3], r[6], body.ring[0], r[1], r[4], r[7], body.ring[1], r[2], r[5], r[8], body.ring[2], 0, 0, 0, 1);
      model && (model.matrixWorldNeedsUpdate = true);
    }
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Hold the framing on narrow screens by widening the vertical view.
    this.camera.fov = w / h < 0.62 ? 26 * (0.62 / (w / h)) : 26;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }
}

function shadowed(mesh: THREE.Mesh): THREE.Mesh {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
function posed(group: THREE.Group): THREE.Group {
  group.matrixAutoUpdate = false;
  return group;
}

/** Charm models already hang from (0, 0, 0). */
function dressCharm(charm: THREE.Group): THREE.Group {
  const out = new THREE.Group();
  charm.updateMatrixWorld(true);
  charm.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { color, name } = o.material as THREE.MeshStandardMaterial;
    const shiny = /mirror|pick/i.test(name);
    const material = new THREE.MeshPhysicalMaterial({
      color,
      roughness: shiny ? 0.16 : 0.45,
      metalness: shiny ? 0.9 : 0,
      clearcoat: shiny ? 0 : 0.3,
      clearcoatRoughness: 0.35,
    });
    out.add(shadowed(new THREE.Mesh(toCreasedNormals(o.geometry.clone().applyMatrix4(o.matrixWorld), 0.6), material)));
  });
  return posed(out);
}

function charmHanger(model: THREE.Group): Hanger {
  const box = new THREE.Box3();
  for (const child of model.children) box.union(new THREE.Box3().setFromBufferAttribute((child as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute));
  const drop = (box.min.z + 3.5) / 2;
  return { id: "charm", toCentre: [0, 0, drop], radius: Math.max(-box.min.x, box.max.x) * 0.8, mass: 4 };
}

/** u runs once round the can starting at the back, matching the label's own s axis. */
function wrapUv(geometry: THREE.BufferGeometry): void {
  const p = geometry.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    let first = 0;
    for (let k = 0; k < 3; k++) {
      let u = (Math.atan2(p.getY(i + k), p.getX(i + k)) + Math.PI / 2) / (2 * Math.PI) + 0.5;
      if (k === 0) first = u;
      else u -= Math.round(u - first); // keep each triangle on one side of the seam
      uv[(i + k) * 2] = u;
      uv[(i + k) * 2 + 1] = (p.getZ(i + k) - CAN.labelBottom) / (CAN.labelTop - CAN.labelBottom);
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
