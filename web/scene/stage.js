// The studio: lights, the painted desk, the data objects on it, and the camera that follows the page.
import * as T from "../vendor/three.js";
import { makeBot, makeCoin, materials } from "./bot.js";
import { add, BONE, INK, random, V } from "./tools.js";
import { makeExam, makeNews, makeServer } from "./workshop.js";

const ORANGE = "#e9860f";
const COIN_WORTH = 500; // each coin in the account stacks stands for this many dollars

// Where things stand along the desk. The robot starts at 0. While the reader is at the accounts it moves, unseen, to its
// second place, so the camera never has to rush back along the desk.
const AT = { tubes: -5.5, tray: 5, stacks: 9.5, server: 17, news: 22, robot: 27, exam: 35 };
const MOVE = 14;

// Where the camera stands and looks in each part of the page, in page order.
const SHOTS = {
  top: { from: V(0.5, 1.5, 6.6), to: V(0, 1.12, -0.5) },
  forecast: { from: V(-5.2, 1.9, 7.3), to: V(AT.tubes, 0.86, 0.2) },
  coin: { from: V(2.3, 1.5, 4.9), to: V(0.3, 1.25, -0.6) },
  hundred: { from: V(5.1, 2.9, 6.7), to: V(AT.tray, 0.6, 0.3) },
  accounts: { from: V(10, 1.75, 6.4), to: V(AT.stacks, 0.6, 0.2) },
  day: { from: V(AT.server + 1.6, 2, 7.4), to: V(AT.server, 1.4, 0.2) },
  news: { from: V(AT.news + 0.5, 3.3, 9), to: V(AT.news + 0.05, 0.5, 0.2) },
  learning: { from: V(AT.robot - 1.5, 1.95, 3.3), to: V(AT.robot, 1.72, -0.9) },
  practice: { from: V(AT.exam + 1.1, 2, 8.8), to: V(AT.exam + 0.05, 0.98, 0.2) },
};

function studioLight(renderer) {
  const room = new T.Scene();
  const wall = new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: "#7d5430", side: T.BackSide }));
  const lamp = (w, h, x, y, z, power) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power * 0.97, power * 0.92), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  room.add(wall);
  const flag = (w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: "#0d0703", side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  flag(3, 9, 6.5, 1, 7); flag(3, 9, -6.5, 1, -5); flag(14, 3, 0, -4, 8); // dark boards give the white shell clear edges
  lamp(9, 5, -2, 5.7, 3, 7); lamp(2, 8, -8.5, 2, 4, 9); lamp(1.2, 8, 8.5, 2, 1, 6); lamp(5, 1.2, 3, 1.5, 9, 2.5);
  const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, 0.015).texture;
  maker.dispose();
  return map;
}

/** One glass tube per day. The tube is the forecast range and the ball is what really happened. */
function makeTubes(days, next, mat) {
  const group = new T.Group(), all = [...days, { ...next, isNext: true }];
  const scale = 1.75 / Math.max(...all.flatMap((d) => [d.high, d.actual ?? 0])), step = 0.275;
  const glass = new T.MeshPhysicalMaterial({ color: "#fff6ea", roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.27, side: T.DoubleSide, forceSinglePass: true, depthWrite: false, envMapIntensity: 1.6 });
  const inside = new T.MeshPhysicalMaterial({ color: BONE, roughness: 0.25, clearcoat: 1 });
  const outside = new T.MeshPhysicalMaterial({ color: INK, roughness: 0.22, clearcoat: 1 });
  const items = all.map((d, i) => {
    const g = new T.Group(); g.position.x = (i - (all.length - 1) / 2) * step; group.add(g);
    const low = d.low * scale + 0.06, high = d.high * scale + 0.06, top = Math.max(high, d.actual ? d.actual * scale + 0.06 : 0);
    add(g, new T.CylinderGeometry(0.1, 0.115, 0.05, 48), mat.dark, 0, 0.025, 0);
    add(g, new T.CylinderGeometry(0.0085, 0.0085, top, 14), mat.steel, 0, top / 2, 0);
    add(g, new T.CylinderGeometry(0.1, 0.1, high - low, 48, 1, true), glass, 0, (low + high) / 2, 0, false).renderOrder = 2;
    for (const y of [low, high]) add(g, new T.TorusGeometry(0.1, d.isNext ? 0.016 : 0.01, 12, 56), d.isNext ? mat.shell : mat.steel, 0, y, 0).rotation.x = Math.PI / 2;
    if (!d.isNext) add(g, new T.SphereGeometry(0.076, 40, 28), d.inside ? inside : outside, 0, d.actual * scale + 0.06, 0);
    const hit = add(g, new T.BoxGeometry(step, 2.2, 0.5), new T.MeshBasicMaterial({ visible: false }), 0, 1, 0, false);
    hit.userData.index = i;
    return { group: g, hit, top: top + 0.14 };
  });
  const ring = add(group, new T.TorusGeometry(0.145, 0.012, 12, 64), mat.shell, 0, 0.012, 0); ring.rotation.x = Math.PI / 2;
  return { group, items, ring };
}

/** A tray of 100 balls: the light ones landed inside the forecast. */
function makeTray(share, mat) {
  const group = new T.Group(), tilt = 0.62, size = 2.46;
  const stand = new T.BoxGeometry(size * 0.9, 1, size * 0.72).toNonIndexed(), p = stand.attributes.position, rise = Math.tan(tilt) * size * 0.72;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) < 0 ? 0 : p.getZ(i) < 0 ? rise + 0.06 : 0.06);
  stand.computeVertexNormals(); add(group, stand, mat.paint, 0, 0, 0.02);
  const tray = new T.Group(); tray.rotation.x = tilt; tray.position.y = rise / 2 + 0.13; group.add(tray);
  add(tray, new T.RoundedBoxGeometry(size, 0.12, size, 6, 0.05), mat.dark);
  const balls = new T.InstancedMesh(new T.SphereGeometry(0.098, 24, 16), new T.MeshPhysicalMaterial({ roughness: 0.24, clearcoat: 1 }), 100);
  balls.castShadow = balls.receiveShadow = true; tray.add(balls);
  let seed = 11; const order = [...Array(100).keys()];
  for (let i = 99; i > 0; i--) { seed = (seed * 16807) % 2147483647; const j = seed % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const light = new Set(order.slice(0, Math.round(share)));
  const bone = new T.Color(BONE), ink = new T.Color("#3a1703"), at = new T.Matrix4();
  const pose = (shown) => {
    for (let i = 0; i < 100; i++) {
      const t = T.MathUtils.clamp(shown * 2.2 - (i % 10 + Math.floor(i / 10)) / 15, 0, 1), fall = 1 - t, drop = fall * fall * 1.6;
      at.makeScale(t ? 1 : 0.0001, t ? 1 : 0.0001, t ? 1 : 0.0001).setPosition((i % 10 - 4.5) * 0.232, 0.13 + drop, (Math.floor(i / 10) - 4.5) * 0.232);
      balls.setMatrixAt(i, at);
    }
    balls.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < 100; i++) balls.setColorAt(i, light.has(i) ? bone : ink);
  pose(1);
  return { group, pose };
}

/** One stack of coins for each account, and an empty place for the learning agent until it has its own account. */
function makeStacks(accounts, mat) {
  const group = new T.Group(), thick = 0.052;
  const shape = new T.LatheGeometry([[0, -0.026], [0.283, -0.026], [0.3, -0.017], [0.3, 0.017], [0.283, 0.026], [0, 0.026]].map(([x, y]) => new T.Vector2(x, y)), 72);
  const places = [...accounts.map((a) => ({ id: a.id, coins: Math.min(70, Math.round(a.value / COIN_WORTH)) }))];
  if (!accounts.some((a) => a.id === "agent")) places.push({ id: "agent", coins: 0 });
  const rnd = random(5);
  const tops = places.map(({ id, coins }, i) => {
    const g = new T.Group(), x = (i - (places.length - 1) / 2) * 0.9; g.position.x = x; group.add(g);
    add(g, new T.CylinderGeometry(0.39, 0.41, 0.05, 72), mat.dark, 0, 0.025, 0);
    add(g, new T.TorusGeometry(0.375, 0.01, 10, 80), coins ? mat.steel : mat.shell, 0, 0.052, 0).rotation.x = Math.PI / 2;
    if (!coins) return { id, x, y: 0, z: 0.42, below: true };
    const pile = new T.InstancedMesh(shape, mat.gold, coins), m = new T.Matrix4();
    for (let c = 0; c < coins; c++) pile.setMatrixAt(c, m.makeRotationY(rnd() * 6).setPosition(rnd() * 0.022, 0.076 + c * thick, rnd() * 0.022));
    pile.castShadow = pile.receiveShadow = true; g.add(pile);
    const lid = makeCoin(mat, 0.3, 0.05); lid.position.y = 0.076 + coins * thick - 0.0015; lid.rotation.y = -1.25; g.add(lid);
    return { id, x, y: 0.24 + (coins + 1) * thick, z: 0 };
  });
  return { group, tops, spread: Math.max(1, (places.length * 0.9) / 2.7) }; // 2.7 is how much fits without stepping back
}

// Lets the browser scroll and react between two pieces of heavy work.
const pause = () => new Promise((done) => setTimeout(done));

/** Builds everything out of sight and only then shows it, so nothing has to be prepared while the reader scrolls. */
export async function createStage(canvas, { days, next, share, accounts, jobs, startHour, news, perSheet, exam }, { onPick, labels, still }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 0.1, 60);
  scene.environment = studioLight(renderer);
  scene.environmentIntensity = 0.55;
  await pause();
  const sun = new T.DirectionalLight("#fff6ea", 2.7);
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(sun, sun.target);

  const mat = materials();
  mat.gold.envMap = scene.environment; // gold gets its own, brighter reflections
  const painted = new T.MeshStandardMaterial({ color: ORANGE, roughness: 0.62, envMapIntensity: 0.9 });
  add(scene, new T.RoundedBoxGeometry(70, 7, 2.5, 6, 0.06), painted, 14, -3.5, 0.72);
  const wall = add(scene, new T.PlaneGeometry(90, 16), new T.ShadowMaterial({ color: "#7a2c00", opacity: 0.3 }), 14, 4, -3.1, false);
  wall.renderOrder = -1;

  const bot = makeBot(mat), { body, head, eyes, coinArm, restArm } = bot;
  bot.root.position.set(0, 0.72, -1.1); scene.add(bot.root);
  add(bot.root, new T.CylinderGeometry(0.36, 0.4, 1.6, 48), mat.rubber, 0, -1.3, 0);
  const coin = makeCoin(mat); scene.add(coin);
  await pause();

  const tubes = makeTubes(days, next, mat); tubes.group.position.set(AT.tubes, 0, 0.3); scene.add(tubes.group);
  const tray = makeTray(share, mat); tray.group.position.set(AT.tray, 0, 0.35); scene.add(tray.group);
  const stacks = makeStacks(accounts, mat); const middle = AT.stacks + (stacks.spread - 1) * 3; // a wider row stands further right, away from the tray
  stacks.group.position.set(middle, 0, 0.3); scene.add(stacks.group);
  await pause();
  const server = makeServer(jobs, startHour, mat); server.group.position.set(AT.server, 0, 0.2); server.group.rotation.y = 0.1; scene.add(server.group);
  const papers = makeNews(news, perSheet, mat); papers.group.position.set(AT.news, 0, 0.35); scene.add(papers.group);
  const test = makeExam(exam.runs, exam.places, exam.bar, mat); test.group.position.set(AT.exam, 0, 0.3); scene.add(test.group);
  // The things that carry labels: where they stand, and the label for each place.
  const marked = [
    { shot: "accounts", x: middle, z: 0.3, tops: stacks.tops, labels: labels.accounts },
    { shot: "day", x: AT.server, z: 0.2, tops: server.tops, labels: labels.day },
    { shot: "news", x: AT.news, z: 0.35, tops: papers.tops, labels: labels.news },
    { shot: "practice", x: AT.exam, z: 0.3, tops: test.tops, labels: labels.practice },
  ];

  await pause();

  const SUN = V(-3.4, 6.4, 5.2), DOT = 8 / 1536, sunAt = V(0, 0, 0);
  const sunSides = [V(0, 1, 0).cross(SUN).normalize()]; sunSides.push(SUN.clone().normalize().cross(sunSides[0]), SUN.clone().normalize());

  const shots = Object.values(SHOTS).map(({ from, to }) => ({ from: from.clone(), to: to.clone() })), names = Object.keys(SHOTS);
  const row = shots[names.indexOf("accounts")];
  row.from.x += middle - AT.stacks; row.to.x = middle;
  row.from.sub(row.to).multiplyScalar(stacks.spread).add(row.to); // the more accounts, the further back the camera stands
  const lookFrom = shots[0].from.clone(), lookTo = shots[0].to.clone(), pointer = new T.Vector2(), gaze = V(0, 1.6, 6), look = V(0, 1.6, 6), HEAD = V(0, 2, -1.1);
  let mouse = false, place = 0, width = 0, height = 0, picked = days.length, shown = still ? 1 : 0, awake = still ? 1 : 0, last = 0, running = false, frame = 0;
  let sharp = 1, ready = false;

  // A label that stays above an object in the scene. It moves with the picture and fades in and out.
  const pins = new Map([labels.tube, ...marked.flatMap((m) => Object.values(m.labels))].map((el) => [el, { half: 0, tall: 0, lift: 0, on: false }]));
  const measure = () => { pins.forEach((pin, el) => { pin.half = el.offsetWidth / 2 + 12; pin.tall = el.offsetHeight; }); if (width) arrange(); };
  const spot = V(0, 0, 0);
  const onScreen = (x, half) => T.MathUtils.clamp(((x + 1) / 2) * width, half, width - half);
  const away = () => (width >= 900 ? Math.max(1, 1.62 / camera.aspect) : Math.max(1.5, 0.86 / camera.aspect));

  // Labels of things that stand close together would cover each other, so some move up. Worked out once per layout.
  const eye = new T.PerspectiveCamera();
  function arrange() {
    eye.copy(camera);
    for (const { shot, x: left, z: deep, tops, labels: own } of marked) {
      const { from, to } = shots[names.indexOf(shot)], placed = [];
      eye.position.copy(from).sub(to).multiplyScalar(away()).add(to); eye.lookAt(to); eye.updateMatrixWorld();
      for (const top of tops) {
        const pin = pins.get(own[top.id]), side = top.below ? -1 : 1; // labels under a thing move down instead
        if (!pin) continue;
        spot.set(left + top.x, top.y, deep + top.z).project(eye);
        const x = onScreen(spot.x, pin.half), y = ((1 - spot.y) / 2) * height;
        pin.lift = top.below ? -pin.tall - 10 : 0;
        for (let hit = true; hit; ) {
          hit = placed.find((p) => Math.abs(p.x - x) < p.half + pin.half - 14 && Math.abs(p.y - (y - pin.lift)) < pin.tall + 6);
          if (hit) pin.lift = y - hit.y + side * (pin.tall + 8);
        }
        placed.push({ x, y: y - pin.lift, half: pin.half });
      }
    }
  }
  const place3d = (el, x, y, z, on) => {
    const pin = pins.get(el);
    if (on !== pin.on) { pin.on = on; el.classList.toggle("on", on); }
    if (!on) return;
    spot.set(x, y, z).project(camera);
    el.style.transform = `translate(${onScreen(spot.x, pin.half).toFixed(1)}px, ${(((1 - spot.y) / 2) * height - pin.lift).toFixed(1)}px) translate(-50%, -100%)`;
  };

  function setSharpness() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, width < 700 ? 2 : 1.6) * sharp);
    renderer.setSize(width, height, false);
  }

  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    setSharpness();
    camera.aspect = width / height;
    const wide = width >= 900;
    camera.setViewOffset(width, height, wide ? -width * 0.235 : 0, wide ? 0 : height * 0.2, width, height);
    camera.updateProjectionMatrix();
    measure();
    if (ready) draw(performance.now());
  }

  function aim(dt) {
    const i = Math.min(Math.floor(place), shots.length - 2), s = T.MathUtils.smoothstep(place - i, 0.1, 0.9);
    const to = shots[i].to.clone().lerp(shots[i + 1].to, s), from = shots[i].from.clone().lerp(shots[i + 1].from, s);
    from.sub(to).multiplyScalar(away()).add(to);
    if (!still) { from.x += pointer.x * 0.14; from.y -= pointer.y * 0.08; }
    const k = still || !ready ? 1 : 1 - Math.exp(-dt * 10);
    lookFrom.lerp(from, k); lookTo.lerp(to, k);
    camera.position.copy(lookFrom); camera.lookAt(lookTo);
    // The light travels with the camera in whole shadow dots. Moving it by parts of a dot makes shadow edges flicker.
    sunAt.set(0, 0, 0);
    for (const side of sunSides) sunAt.addScaledVector(side, Math.round(lookTo.dot(side) / DOT) * DOT);
    sun.target.position.copy(sunAt); sun.position.copy(sunAt).add(SUN);
  }

  function act(time, dt) {
    const near = names[Math.round(place)], home = lookTo.x > MOVE ? AT.robot : 0;
    if (home !== HEAD.x) { gaze.x += home - HEAD.x; look.x += home - HEAD.x; HEAD.x = bot.root.position.x = home; bot.root.updateMatrixWorld(true); }
    if (at("day", 1)) server.act(time, still);
    awake = Math.min(1, awake + dt / 1.1);

    // Coin toss: the hand dips, throws and catches.
    const cycle = still ? 1.69 : (time / 1000) % 3.6, up = T.MathUtils.clamp((cycle - 1) / 1.25, 0, 1), flying = up > 0 && up < 1;
    const dip = cycle < 1 ? -0.09 * Math.sin(Math.max(0, cycle - 0.55) / 0.45 * Math.PI * 0.5) : cycle < 1.16 ? -0.09 + 0.15 * ((cycle - 1) / 0.16) : cycle < 2.2 ? 0.06 * Math.max(0, 1 - (cycle - 1.16) / 0.7) : -0.07 * Math.exp(-(cycle - 2.25) * 5) * Math.sin(Math.max(0, cycle - 2.2) * 16);
    const palm = V(0.66, -0.1 + dip, 0.93);
    coinArm.reach(palm, [-0.12, -0.4, 0], V(0.9, -0.55, -0.45)); coinArm.hand.curl(flying ? 0.24 : 0.36);
    restArm.reach(V(-0.72, -0.635, 0.66), [0.02, 0.22, Math.PI], V(-0.9, 0.05, -0.5)); restArm.hand.curl(0.2);
    body.updateMatrixWorld(true);
    const rest = coinArm.hand.localToWorld(V(0.0, 0.082, 0.17));
    coin.position.copy(rest); coin.rotation.set(-0.12, -0.4, 0);
    if (flying) { coin.position.y += 1.12 * 4 * up * (1 - up); coin.rotation.set(-0.12 + up * Math.PI * 2 * 5, -0.4 + up * 0.5, 0); }

    // The head follows the mouse. Without one (on a phone) it watches the coin, or looks at the reader.
    if (mouse) look.set(pointer.x, -pointer.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(lookFrom.distanceTo(HEAD) * 0.48).add(camera.position);
    else if (flying || near === "coin") look.copy(coin.position);
    else look.set(lookFrom.x, 1.75, lookFrom.z);
    gaze.lerp(look, still ? 1 : 1 - Math.exp(-dt * (mouse || flying ? 9 : 4.5)));
    const d = gaze.clone().sub(HEAD);
    const yaw = T.MathUtils.clamp(Math.atan2(d.x, d.z), -1.15, 1.15), pitch = T.MathUtils.clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.46, 0.5);
    const sleepy = 1 - T.MathUtils.smoothstep(awake, 0, 1), breath = still ? 0 : Math.sin(time / 1150);
    head.rotation.set(pitch + sleepy * 0.4, yaw * 0.88, still ? 0 : Math.sin(time / 2300) * 0.018);
    body.rotation.y = yaw * 0.12; body.position.y = breath * 0.005;
    const blink = still ? 1 : 1 - Math.max(0, 1 - Math.abs(((time / 1000) % 5.3) - 5.1) / 0.09);
    for (const eye of eyes) eye.position.set(yaw * 0.022, -pitch * 0.045, 0.005);
    for (const eye of eyes) eye.scale.y = Math.max(0.05, blink * T.MathUtils.smoothstep(awake, 0.45, 0.85));

    // The balls drop into the tray the first time it is in view.
    if (ready && shown < 1 && at("hundred", 0.4)) { shown = Math.min(1, shown + dt / 1.5); tray.pose(shown); }
  }

  const at = (name, reach = 0.3) => Math.abs(place - names.indexOf(name)) < reach;

  function draw(time) {
    if (!width) return;
    const dt = T.MathUtils.clamp((time - last) / 1000, 0, 0.05); // a browser can report a time slightly in the past
    last = time;
    aim(dt); act(time, dt);
    camera.updateMatrixWorld();
    const item = tubes.items[picked]; tubes.ring.position.x = item.group.position.x;
    const around = tubes.items.slice(Math.max(0, picked - 3), picked + 4); // high enough to clear the tubes next to it
    place3d(labels.tube, AT.tubes + item.group.position.x, Math.max(...around.map((t) => t.top)), 0.3, at("forecast"));
    for (const { shot, x, z, tops, labels: own } of marked) {
      for (const top of tops) if (own[top.id]) place3d(own[top.id], x + top.x, top.y, z + top.z, at(shot));
    }
    renderer.render(scene, camera);
  }

  const tick = (time) => { frame = requestAnimationFrame(tick); draw(time); };
  const run = (on) => {
    if (on === running) return;
    running = on;
    if (on && !still) { last = performance.now(); frame = requestAnimationFrame(tick); } else cancelAnimationFrame(frame);
  };

  const ray = new T.Raycaster();
  const hitAt = (x, y) => {
    if (!at("forecast", 0.4)) return -1;
    ray.setFromCamera(new T.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    return ray.intersectObjects(tubes.items.map((t) => t.hit))[0]?.object.userData.index ?? -1;
  };
  const seek = (event) => {
    if (event.pointerType === "mouse") { mouse = true; pointer.set((event.clientX / width) * 2 - 1, (event.clientY / height) * 2 - 1); }
    const index = event.target.closest?.("a, button, input, .slab") ? -1 : hitAt(event.clientX, event.clientY);
    document.documentElement.classList.toggle("on-tube", index >= 0);
    if (index >= 0 && index !== picked) onPick(index);
  };
  addEventListener("pointermove", seek, { passive: true });
  addEventListener("pointerdown", seek, { passive: true });
  resize();

  // Prepare every part of the scene now: first the graphics programs, then one picture from each camera spot.
  await renderer.compileAsync(scene, camera);
  const gl = renderer.getContext(), dot = new Uint8Array(4);
  for (let i = shots.length - 1; i >= 0; i--) { place = i; last = 0; draw(0); await pause(); }
  // Time a few pictures. A slow graphics chip gets a slightly less sharp picture, chosen once and then left alone.
  const times = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    draw(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    times.push(performance.now() - start); await pause();
  }
  const cost = times.sort((a, b) => a - b)[2];
  if (cost > 11) { sharp = Math.max(0.6, Math.sqrt(11 / cost)); setSharpness(); }
  if (!still) { tray.pose(0); awake = 0; gaze.set(0, 1.6, 6); }
  document.fonts.ready.then(measure);
  ready = true;
  new ResizeObserver(resize).observe(canvas);

  return {
    names, run,
    go(value) { place = T.MathUtils.clamp(value, 0, shots.length - 1); if (still) draw(performance.now()); },
    pick(index) { picked = index; pins.get(labels.tube).half = labels.tube.offsetWidth / 2 + 12; if (still) draw(performance.now()); },
  };
}
