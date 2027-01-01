// The robot: every part is modelled here in code, so there is no model file to download.
import * as T from "../vendor/three.js";

const pow = (v, p) => Math.sign(v) * Math.abs(v) ** p;
const V = (x, y, z) => new T.Vector3(x, y, z);

/** A rounded, box-like body: |x/a|^n + |y/b|^n + |z/c|^n = 1, with an optional taper by height. */
class Body {
  constructor({ a, b, c, n = 3, taper = () => 1 }) { Object.assign(this, { a, b, c, n, taper }); }

  value(x, y, z) {
    const k = this.taper(y / this.b);
    return Math.abs(x / (this.a * k)) ** this.n + Math.abs(y / this.b) ** this.n + Math.abs(z / (this.c * k)) ** this.n;
  }

  normal(x, y, z) {
    const e = 1e-3;
    return V(this.value(x + e, y, z) - this.value(x - e, y, z), this.value(x, y + e, z) - this.value(x, y - e, z),
      this.value(x, y, z + e) - this.value(x, y, z - e)).normalize();
  }

  front(x, y) {
    const k = this.taper(y / this.b);
    const left = 1 - Math.abs(x / (this.a * k)) ** this.n - Math.abs(y / this.b) ** this.n;
    return this.c * k * Math.max(left, 1e-6) ** (1 / this.n);
  }

  shell(across = 88, up = 60) {
    const e = 2 / this.n, points = [], normals = [], uvs = [], index = [];
    for (let j = 0; j <= up; j++) {
      const phi = (j / up - 0.5) * Math.PI;
      const y = this.b * pow(Math.sin(phi), e), k = this.taper(y / this.b), r = Math.max(Math.cos(phi), 0) ** e;
      for (let i = 0; i <= across; i++) {
        const t = (i / across) * 2 * Math.PI;
        const x = this.a * k * r * pow(Math.cos(t), e), z = this.c * k * r * pow(Math.sin(t), e);
        const normal = j === 0 ? V(0, -1, 0) : j === up ? V(0, 1, 0) : this.normal(x, y, z);
        points.push(x, y, z); normals.push(...normal); uvs.push((i / across) * 3, (j / up) * 2);
        if (j < up && i < across) {
          const p = j * (across + 1) + i, q = p + across + 1;
          index.push(p, q, p + 1, q, q + 1, p + 1);
        }
      }
    }
    return geometry(points, index, uvs, normals);
  }

  /** A rounded plate that follows the front of the body, such as the visor or the chest screen. */
  plate({ x: cx = 0, y: cy = 0, w, h, m = 4, lift = 0.012, sink = 0.02, rings = 18, around = 96 }) {
    const points = [], uvs = [], index = [];
    for (let r = 0; r <= rings; r++) {
      const s = Math.sin((r / rings) * Math.PI / 2);
      const edge = Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.9) / 0.1) ** 2));
      for (let i = 0; i < around; i++) {
        const t = (i / around) * 2 * Math.PI;
        const px = w * s * pow(Math.cos(t), 2 / m), py = h * s * pow(Math.sin(t), 2 / m);
        const p = V(cx + px, cy + py, this.front(cx + px, cy + py));
        p.addScaledVector(this.normal(p.x, p.y, p.z), -sink + (lift + sink) * edge);
        points.push(...p); uvs.push((px / w + 1) / 2, (py / h + 1) / 2);
        if (r < rings) {
          const a = r * around + i, b = r * around + ((i + 1) % around);
          index.push(a, a + around, b, b, a + around, b + around);
        }
      }
    }
    return geometry(points, index, uvs);
  }

  /** A thin line on the surface where the body is cut at a fixed x or y. */
  seam(axis, at, radius = 0.0055) {
    const points = [], e = 2 / this.n;
    const left = (1 - Math.abs(at / (axis === "x" ? this.a : this.b)) ** this.n) ** (1 / this.n);
    for (let i = 0; i < 120; i++) {
      const t = (i / 120) * 2 * Math.PI, u = pow(Math.cos(t), e) * left, v = pow(Math.sin(t), e) * left;
      if (axis === "y") { const k = this.taper(at / this.b); points.push(V(u * this.a * k, at, v * this.c * k)); }
      else points.push(V(at, u * this.b, v * this.c));
    }
    return new T.TubeGeometry(new T.CatmullRomCurve3(points, true), 180, radius, 6, true);
  }
}

function geometry(points, index, uvs, normals) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  if (normals) g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  else g.computeVertexNormals();
  return g;
}

/** Faint smudges, so the surfaces do not look computer-perfect. */
function smudges() {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#a0a0a0"; g.fillRect(0, 0, 512, 512);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 14 + rnd() * 70, tone = rnd() > 0.5 ? "255,255,255" : "40,40,40";
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, `rgba(${tone},.09)`); s.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const map = new T.CanvasTexture(c); map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

export function materials() {
  const rough = smudges();
  const M = (o) => new T.MeshPhysicalMaterial(o);
  return {
    shell: M({ color: "#f4f1ec", roughness: 0.4, roughnessMap: rough, clearcoat: 0.55, clearcoatRoughness: 0.16 }),
    glass: M({ color: "#050403", roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.03, side: T.DoubleSide }),
    rubber: M({ color: "#1d1815", roughness: 0.72 }),
    dark: M({ color: "#2a2420", roughness: 0.38, metalness: 0.75 }),
    steel: M({ color: "#c9c3ba", roughness: 0.24, metalness: 1, roughnessMap: rough }),
    paint: M({ color: "#ee6a08", roughness: 0.34, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    gold: M({ color: "#ffc65c", roughness: 0.3, envMapIntensity: 2.1, metalness: 1, roughnessMap: rough }),
    eye: new T.MeshBasicMaterial({ color: "#fff3dc", side: T.DoubleSide, toneMapped: false }),
  };
}

const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
};
// Lathe faces point outwards only when the outline runs upwards, so turn it round if needed.
const lathe = (profile, seg = 56) => {
  const up = profile[0][1] <= profile.at(-1)[1] ? profile : [...profile].reverse();
  return new T.LatheGeometry(up.map(([r, y]) => new T.Vector2(r, y)), seg);
};

/** A limb part that hangs down from its own origin. */
function limb(mat, length, profile) {
  const g = new T.Group();
  mesh(g, lathe(profile), mat.shell);
  mesh(g, new T.CylinderGeometry(0.066, 0.066, length, 32), mat.dark, 0, -length / 2, 0);
  return g;
}

function hand(mat) {
  const g = new T.Group(), fingers = [];
  const palm = new Body({ a: 0.135, b: 0.05, c: 0.15, n: 3.4 });
  mesh(g, palm.shell(48, 32), mat.dark, 0, 0, 0.13);
  const back = new Body({ a: 0.115, b: 0.034, c: 0.125, n: 3.4 });
  mesh(g, back.shell(48, 24), mat.shell, 0, -0.03, 0.13);
  mesh(g, new T.CylinderGeometry(0.062, 0.07, 0.09, 32), mat.steel, 0, 0, -0.02).rotation.x = Math.PI / 2;
  const finger = (x, z, turn, lengths) => {
    let at = new T.Group(); at.position.set(x, 0, z); at.rotation.y = turn; g.add(at);
    const joints = [];
    lengths.forEach((length, i) => {
      const joint = new T.Group(); joint.position.z = i ? lengths[i - 1] : 0; at.add(joint);
      mesh(joint, new T.SphereGeometry(0.029 - i * 0.002, 20, 14), mat.steel);
      const bone = mesh(joint, new T.CapsuleGeometry(0.0265 - i * 0.002, length - 0.045, 6, 18), i === 2 ? mat.rubber : mat.dark, 0, 0, length / 2);
      bone.rotation.x = Math.PI / 2;
      joints.push(joint); at = joint;
    });
    fingers.push(joints);
  };
  [-0.1, -0.034, 0.034, 0.1].forEach((x, i) => finger(x, 0.265 + [-0.012, 0.006, 0.006, -0.018][i], x * 1.3, [0.095, 0.075, 0.06]));
  finger(-0.125, 0.09, -0.95, [0.085, 0.07, 0.055]);
  g.curl = (amount) => fingers.forEach((joints, f) => joints.forEach((j, i) => { j.rotation.x = -amount * (f === 4 ? 0.7 : 1) * (0.6 + i * 0.35); }));
  return g;
}

/** An arm that bends its elbow so the hand reaches any point. */
class Arm {
  constructor(mat, root, side) {
    Object.assign(this, { side, upperLength: 0.64, lowerLength: 0.62 });
    this.shoulder = V(side * 0.77, 0.43, 0);
    mesh(root, new T.SphereGeometry(0.155, 40, 28), mat.dark).position.copy(this.shoulder);
    // The axle that joins the arm to the body
    const axle = new T.Group(); axle.position.copy(this.shoulder); axle.rotation.z = (side * Math.PI) / 2; root.add(axle);
    mesh(axle, new T.CylinderGeometry(0.105, 0.125, 0.34, 48), mat.dark, 0, 0.2, 0);
    for (const y of [0.17, 0.205, 0.24]) mesh(axle, new T.TorusGeometry(0.115, 0.017, 12, 56), mat.rubber, 0, y, 0).rotation.x = Math.PI / 2;
    mesh(axle, new T.TorusGeometry(0.135, 0.014, 12, 64), mat.paint, 0, 0.135, 0).rotation.x = Math.PI / 2;
    this.upper = limb(mat, 0.64, [[0.075, 0.13], [0.15, 0.12], [0.178, 0.05], [0.172, -0.06], [0.13, -0.28], [0.112, -0.45], [0.1, -0.5], [0.066, -0.505]]);
    mesh(this.upper, new T.TorusGeometry(0.121, 0.0075, 10, 48), mat.paint, 0, -0.34, 0).rotation.x = Math.PI / 2;
    this.lower = limb(mat, 0.62, [[0.066, -0.1], [0.105, -0.105], [0.128, -0.17], [0.13, -0.27], [0.108, -0.44], [0.092, -0.5], [0.066, -0.505]]);
    const pivot = new T.CylinderGeometry(0.098, 0.098, 0.17, 44);
    mesh(this.lower, pivot, mat.dark).rotation.x = Math.PI / 2;
    for (const z of [-0.088, 0.088]) {
      mesh(this.lower, new T.CylinderGeometry(0.078, 0.084, 0.014, 44), mat.paint, 0, 0, z).rotation.x = Math.PI / 2 * Math.sign(z);
      mesh(this.lower, new T.CylinderGeometry(0.03, 0.03, 0.02, 6), mat.steel, 0, 0, z).rotation.x = Math.PI / 2;
    }
    mesh(this.lower, new T.TorusGeometry(0.07, 0.016, 12, 40), mat.rubber, 0, -0.53, 0).rotation.x = Math.PI / 2;
    mesh(this.lower, new T.TorusGeometry(0.066, 0.016, 12, 40), mat.rubber, 0, -0.56, 0).rotation.x = Math.PI / 2;
    this.hand = hand(mat);
    root.add(this.upper, this.lower, this.hand);
  }

  reach(target, turn, pole) {
    const { shoulder: s, upperLength: u, lowerLength: l } = this;
    const line = target.clone().sub(s), d = Math.min(line.length(), u + l - 0.002); line.normalize();
    const along = (u * u - l * l + d * d) / (2 * d), out = Math.sqrt(Math.max(0, u * u - along * along));
    const side = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
    const elbow = s.clone().addScaledVector(line, along).addScaledVector(side, out), end = s.clone().addScaledVector(line, d);
    const hinge = line.clone().cross(side).normalize();
    for (const [part, from, to] of [[this.upper, s, elbow], [this.lower, elbow, end]]) {
      const y = from.clone().sub(to).normalize();
      part.position.copy(from);
      part.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(hinge), y, hinge));
    }
    this.hand.position.copy(end); this.hand.rotation.set(...turn);
  }
}

function screen() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#070504"; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#ff9a2e"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '700 104px Archivo, sans-serif'; g.fillText("$10,000", 256, 108);
  g.font = '500 42px Archivo, sans-serif'; g.fillText("virtual", 256, 190);
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

export function makeBot(mat) {
  const root = new T.Group(), body = new T.Group(), head = new T.Group();
  root.add(body);

  // Torso
  const torso = new Body({ a: 0.62, b: 0.66, c: 0.43, n: 2.7, taper: (t) => 0.86 + 0.17 * t - 0.06 * t * t });
  mesh(body, torso.shell(), mat.shell);
  for (const y of [-0.24, 0.36]) mesh(body, torso.seam("y", y), mat.rubber);
  mesh(body, torso.plate({ y: 0.11, w: 0.25, h: 0.135, m: 5, lift: 0.014 }), mat.glass);
  const lit = new T.MeshBasicMaterial({ map: screen(), side: T.DoubleSide, toneMapped: false });
  mesh(body, torso.plate({ y: 0.11, w: 0.215, h: 0.104, m: 7, lift: 0.0165, sink: 0 }), lit).castShadow = false;
  for (const x of [-0.37, 0.37]) for (const y of [0.25, -0.13]) {
    const bolt = mesh(body, new T.CylinderGeometry(0.018, 0.018, 0.012, 6), mat.steel, x, y, torso.front(x, y));
    bolt.quaternion.setFromUnitVectors(V(0, 1, 0), torso.normal(x, y, torso.front(x, y)));
  }
  for (let i = 0; i < 5; i++) mesh(body, torso.plate({ y: -0.34 - i * 0.032, w: 0.13 - i * 0.008, h: 0.0075, m: 3, lift: 0.003, rings: 6, around: 40 }), mat.rubber);

  // Neck
  for (let i = 0; i < 5; i++) mesh(body, new T.TorusGeometry(0.155 - i * 0.006, 0.027, 14, 52), mat.rubber, 0, 0.655 + i * 0.04, 0).rotation.x = Math.PI / 2;
  mesh(body, new T.TorusGeometry(0.2, 0.022, 14, 64), mat.steel, 0, 0.635, 0).rotation.x = Math.PI / 2;

  // Head
  head.position.y = 0.86; body.add(head);
  const skull = new Body({ a: 0.63, b: 0.475, c: 0.52, n: 2.9 });
  const inner = new T.Group(); inner.position.y = 0.42; head.add(inner);
  mesh(inner, skull.shell(), mat.shell);
  for (const x of [-0.47, 0.47]) mesh(inner, skull.seam("x", x), mat.rubber);
  mesh(inner, skull.plate({ y: -0.005, w: 0.475, h: 0.3, m: 3.6, lift: 0.006, sink: 0.03 }), mat.rubber);
  mesh(inner, skull.plate({ y: -0.005, w: 0.455, h: 0.28, m: 3.6, lift: 0.017 }), mat.glass);
  const eyes = [-0.185, 0.185].map((x) => {
    const pivot = new T.Group(); pivot.position.y = 0.0; inner.add(pivot);
    mesh(pivot, skull.plate({ x, w: 0.052, h: 0.098, m: 2.6, lift: 0.0215, sink: -0.02, rings: 10, around: 48 }), mat.eye).castShadow = false;
    return pivot;
  });
  for (const side of [-1, 1]) {
    const ear = new T.Group(); ear.position.set(side * 0.625, 0, 0); ear.rotation.z = -side * Math.PI / 2; inner.add(ear);
    mesh(ear, lathe([[0, 0.085], [0.1, 0.085], [0.125, 0.07], [0.135, 0.03], [0.17, 0.02], [0.18, -0.03]]), mat.dark);
    mesh(ear, new T.TorusGeometry(0.13, 0.011, 12, 56), mat.paint, 0, 0.056, 0).rotation.x = Math.PI / 2;
    mesh(ear, new T.CylinderGeometry(0.045, 0.045, 0.012, 32), mat.steel, 0, 0.09, 0);
  }

  const coinArm = new Arm(mat, body, 1), restArm = new Arm(mat, body, -1);
  return { root, body, head, eyes, coinArm, restArm };
}

/** A gold coin with a ridged edge and a raised Bitcoin sign. */
export function makeCoin(mat, radius = 0.2, thick = 0.032) {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#555"; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = "#fff"; g.lineWidth = 30; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.arc(256, 256, 200, 0, 7); g.stroke();
  g.save(); g.translate(256, 262); g.rotate(0.22); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "800 280px Archivo, Arial, sans-serif"; g.fillText("B", 0, 0);
  for (const x of [-42, 8]) { g.fillRect(x, -140, 26, 48); g.fillRect(x, 84, 26, 48); }
  g.restore(); g.filter = "blur(2px)"; g.drawImage(c, 0, 0);
  const map = new T.CanvasTexture(c); map.anisotropy = 8;
  const face = mat.gold.clone(); face.bumpMap = map; face.bumpScale = 6;
  const coin = new T.Group(), edge = new T.CylinderGeometry(radius, radius, thick, 180, 1, true), p = edge.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 - (Math.round((Math.atan2(p.getZ(i), p.getX(i)) / (2 * Math.PI)) * 180) % 2 ? 0.014 : 0);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  edge.computeVertexNormals();
  mesh(coin, edge, mat.gold);
  const disc = new T.CylinderGeometry(radius * 0.994, radius * 0.994, thick, 96);
  mesh(coin, disc, [mat.gold, face, face]).rotation.y = Math.PI / 2;
  return coin;
}
