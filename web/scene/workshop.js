// The things behind the daily work: the server, the news trays and the practice exam.
// Each maker returns its group and the places where labels go: { id, x, y, z, below }.
import * as T from "../vendor/three.js";
import { add, BONE, INK, print, random } from "./tools.js";

const flat = (m) => { m.rotation.x = Math.PI / 2; return m; };

/** The server: one lamp for each daily job, and a 24-hour clock with a mark at the start time. */
export function makeServer(jobs, startHour, mat) {
  const group = new T.Group(), w = 1.5, h = 1.5, face = { w: 1.26, h: 1.24, y: 0.83, z: 0.56 };
  add(group, new T.RoundedBoxGeometry(w, h, 1.1, 8, 0.13), mat.shell, 0, h / 2 + 0.07);
  for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) add(group, new T.CylinderGeometry(0.07, 0.08, 0.08, 32), mat.rubber, x, 0.04, z);
  add(group, new T.RoundedBoxGeometry(face.w, face.h, 0.06, 6, 0.029), mat.glass, 0, face.y, face.z - 0.02);
  for (const x of [-1, 1]) for (let i = 0; i < 7; i++) add(group, new T.RoundedBoxGeometry(0.02, 0.05, 0.72, 2, 0.009), mat.rubber, x * (w / 2), 0.42 + i * 0.13, -0.02, false);

  const step = face.h / jobs.length, rowY = (i) => face.y + face.h / 2 - (i + 0.5) * step;
  const names = print(1024, 1008, (g, cw, ch) => {
    const row = ch / jobs.length;
    g.textBaseline = "middle"; g.fillStyle = BONE; g.font = "650 88px Archivo, sans-serif";
    jobs.forEach(({ name }, i) => {
      g.globalAlpha = 1; g.fillText(name, 250, (i + 0.5) * row + 4);
      if (i) { g.globalAlpha = 0.18; g.fillRect(60, i * row - 1.5, cw - 120, 3); }
    });
  });
  add(group, new T.PlaneGeometry(face.w, face.h), new T.MeshBasicMaterial({ map: names, transparent: true, toneMapped: false }), 0, face.y, face.z + 0.0125, false);
  const lit = new T.MeshBasicMaterial({ color: "#ffb45a", toneMapped: false }), off = new T.MeshPhysicalMaterial({ color: "#3a2a1c", roughness: 0.3, clearcoat: 1 });
  const lamps = jobs.map(({ done }, i) => {
    add(group, new T.TorusGeometry(0.058, 0.012, 12, 48), mat.steel, -0.47, rowY(i), face.z + 0.016, false);
    const lamp = add(group, new T.SphereGeometry(0.046, 28, 20), done ? lit : off, -0.47, rowY(i), face.z + 0.02, false);
    return { lamp, done };
  });

  // The clock shows the real time in UTC. One turn of the hand is a whole day.
  const clock = new T.Group(); clock.position.set(0, h + 0.5, 0.1); group.add(clock);
  add(group, new T.CylinderGeometry(0.05, 0.07, 0.16, 32), mat.dark, 0, h + 0.12, 0.1);
  flat(add(clock, new T.CylinderGeometry(0.36, 0.36, 0.12, 72), mat.gold));
  add(clock, new T.TorusGeometry(0.34, 0.03, 16, 80), mat.gold, 0, 0, 0.06);
  const dial = print(512, 512, (g, s) => {
    g.fillStyle = INK; g.fillRect(0, 0, s, s); g.translate(s / 2, s / 2);
    for (let i = 0; i < 24; i++) {
      g.save(); g.rotate((i / 24) * 2 * Math.PI); g.fillStyle = BONE;
      const big = i % 6 === 0; g.fillRect(big ? -6 : -3, -236, big ? 12 : 6, big ? 44 : 24); g.restore();
    }
    g.save(); g.rotate((startHour / 24) * 2 * Math.PI); g.fillStyle = "#ff9a3c";
    g.beginPath(); g.moveTo(0, -182); g.lineTo(-24, -136); g.lineTo(24, -136); g.fill(); g.restore();
    g.fillStyle = BONE; g.font = "700 54px Archivo, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("UTC", 0, 92);
  });
  add(clock, new T.CylinderGeometry(0.33, 0.33, 0.01, 72), mat.dark, 0, 0, 0.055, false).rotation.x = Math.PI / 2;
  add(clock, new T.PlaneGeometry(0.655, 0.655), new T.MeshStandardMaterial({ map: dial, roughness: 0.5, alphaMap: print(256, 256, (g, s) => { g.fillStyle = "#000"; g.fillRect(0, 0, s, s); g.fillStyle = "#fff"; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, 7); g.fill(); }), alphaTest: 0.5 }), 0, 0, 0.063, false);
  const hand = new T.Group(); hand.position.z = 0.078; clock.add(hand);
  add(hand, new T.RoundedBoxGeometry(0.02, 0.27, 0.012, 2, 0.005), mat.eye, 0, 0.1, 0, false);
  flat(add(clock, new T.CylinderGeometry(0.03, 0.03, 0.03, 32), mat.gold, 0, 0, 0.082, false));

  const warm = new T.Color("#ffb45a"), bright = new T.Color("#ffe2b8");
  return {
    group, tops: [{ id: "server", x: 0, y: h + 0.98, z: 0.1 }],
    act(time, still) {
      const now = new Date();
      hand.rotation.z = -((now.getUTCHours() + now.getUTCMinutes() / 60) / 24) * 2 * Math.PI;
      if (!still) lit.color.lerpColors(warm, bright, 0.5 + 0.5 * Math.sin(time / 700));
    },
    lamps,
  };
}

/** One tray of paper for each news source, and a tray with a magnifying glass for the headlines that turn out to help. */
export function makeNews(sources, perSheet, mat) {
  const group = new T.Group(), gap = 0.92, rnd = random(9);
  const places = [...sources, { id: "useful", saved: 0 }];
  const paper = new T.MeshStandardMaterial({ color: "#fbf6ec", roughness: 0.85 });
  const wire = (g, points) => add(g, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), true, "catmullrom", 0.06), 120, 0.013, 8, true), mat.steel);
  const tops = places.map(({ id, name, saved }, i) => {
    const g = new T.Group(), x = (i - (places.length - 1) / 2) * gap, useful = id === "useful"; g.position.x = x; group.add(g);
    add(g, new T.RoundedBoxGeometry(0.8, 0.07, 1.06, 5, 0.03), useful ? mat.shell : mat.dark, 0, 0.035);
    for (const y of [0.16, 0.27]) wire(g, [[-0.36, y, 0.1], [-0.36, y, -0.49], [0.36, y, -0.49], [0.36, y, 0.1], [0.36, y - 0.02, 0.47], [0.2, y - 0.06, 0.49], [-0.2, y - 0.06, 0.49], [-0.36, y - 0.02, 0.47]]);
    for (const [px, pz] of [[-0.36, -0.49], [0.36, -0.49], [-0.36, 0.44], [0.36, 0.44]]) add(g, new T.CylinderGeometry(0.013, 0.013, 0.24, 10), mat.steel, px, 0.16, pz);
    const sheets = Math.min(70, Math.ceil(saved / perSheet)), thick = 0.016;
    if (sheets) {
      const pile = new T.InstancedMesh(new T.BoxGeometry(0.6, 0.009, 0.84), paper, sheets), m = new T.Matrix4();
      for (let s = 0; s < sheets; s++) pile.setMatrixAt(s, m.makeRotationY(rnd() * 0.1).setPosition(rnd() * 0.03, 0.082 + s * thick, rnd() * 0.03));
      pile.castShadow = pile.receiveShadow = true; g.add(pile);
      const page = print(384, 538, (c, cw, ch) => {
        c.fillStyle = "#fbf6ec"; c.fillRect(0, 0, cw, ch); c.fillStyle = INK;
        c.font = "800 52px Archivo, sans-serif"; c.fillText(name, 28, 74, cw - 56); c.fillRect(28, 96, cw - 56, 5);
        c.globalAlpha = 0.3; for (let l = 0; l < 13; l++) c.fillRect(28, 128 + l * 30, (cw - 56) * (l % 4 === 3 ? 0.6 : 1), 11);
      });
      const top = add(g, new T.PlaneGeometry(0.6, 0.84), new T.MeshStandardMaterial({ map: page, roughness: 0.85 }), 0, 0.082 + sheets * thick, 0, false);
      top.rotation.set(-Math.PI / 2, 0, 0.03);
    }
    if (useful) { // the magnifying glass leans on the back of its tray
      const lens = new T.Group(); lens.position.set(0.02, 0.56, -0.16); lens.rotation.set(-0.42, 0, -0.5); g.add(lens);
      add(lens, new T.TorusGeometry(0.25, 0.026, 18, 80), mat.gold);
      flat(add(lens, new T.CylinderGeometry(0.245, 0.245, 0.02, 64), new T.MeshPhysicalMaterial({ color: "#fff6ea", roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.7 }), 0, 0, 0, false));
      add(lens, new T.CylinderGeometry(0.03, 0.03, 0.09, 24), mat.steel, 0, -0.31);
      add(lens, new T.CapsuleGeometry(0.043, 0.26, 8, 28), mat.paint, 0, -0.5);
    }
    return sheets || useful ? { id, x, y: useful ? 0.98 : Math.max(0.46, 0.24 + sheets * thick), z: 0.1 } : { id, x, y: 0, z: 0.9, below: true };
  });
  return { group, tops };
}

/** The exam: one rod for each practice run and a gold bar at the score to beat. Light balls passed, dark ones did not. */
export function makeExam(runs, places, bar, mat) {
  const group = new T.Group(), gap = 0.27, wide = (places - 1) * gap, barY = 1.12;
  const highest = Math.max(bar * 1.65, ...runs), height = (score) => T.MathUtils.clamp((score / highest) * barY * 1.65, 0.13, barY * 1.65);
  const line = height(bar), tall = 1.95;
  const light = new T.MeshPhysicalMaterial({ color: BONE, roughness: 0.25, clearcoat: 1 }), dark = new T.MeshPhysicalMaterial({ color: INK, roughness: 0.22, clearcoat: 1 });
  add(group, new T.RoundedBoxGeometry(wide + 0.95, 0.1, 0.62, 6, 0.045), mat.shell, 0, 0.05);
  for (let i = 0; i < places; i++) {
    const x = i * gap - wide / 2;
    add(group, new T.CylinderGeometry(0.075, 0.085, 0.04, 40), mat.dark, x, 0.12, 0);
    add(group, new T.CylinderGeometry(0.011, 0.011, tall - 0.2, 14), mat.steel, x, tall / 2, 0);
    add(group, new T.SphereGeometry(0.02, 20, 14), mat.steel, x, tall - 0.1, 0);
    if (runs[i] !== undefined) add(group, new T.SphereGeometry(0.095, 40, 28), runs[i] > bar ? light : dark, x, height(runs[i]), 0);
  }
  for (const side of [-1, 1]) {
    add(group, new T.CylinderGeometry(0.035, 0.045, line + 0.16, 32), mat.paint, side * (wide / 2 + 0.3), (line + 0.16) / 2 + 0.08, 0);
    add(group, new T.SphereGeometry(0.06, 32, 22), mat.gold, side * (wide / 2 + 0.3), line + 0.27, 0);
  }
  add(group, new T.CylinderGeometry(0.022, 0.022, wide + 0.6, 24), mat.gold, 0, line, 0.13).rotation.z = Math.PI / 2;
  return { group, tops: [{ id: "bar", x: 0, y: tall + 0.1, z: 0 }] };
}
