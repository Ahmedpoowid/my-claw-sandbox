// The film: one 1080x1920 page. window.renderOut(t) draws second t as a pure
// function of t. Nothing here reads a clock, so any second can be rendered alone.
import * as THREE from 'three';

const W = 1080, H = 1920;
const VO = window.VO;                       // from data/vo.js (made by vo/make_vo.py)
const SENT = VO.sentences;
const TOTAL = VO.duration;
const RESET_T = TOTAL - 1.2;                // the puff hides the set here; it empties

// ---------- timing helpers (all cues come from the spoken words) ----------
function wordAt(sentIdx, word) {
  const s = SENT[sentIdx];
  const i = s.words.findIndex(w => w.w.toLowerCase().replace(/[^a-z]/g, '').includes(word));
  return i < 0 ? s.s : s.words[i].s;
}
function sentAt(t) {
  let k = 0;
  for (let i = 0; i < SENT.length; i++) if (SENT[i].s <= t) k = i;
  return k;
}
const clamp01 = x => Math.max(0, Math.min(1, x));
const backOut = p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const easeIO = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

// ---------- the scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.setClearColor(0xbfe0cc, 1);
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(2, 4, 5);
scene.add(sun);

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1d2320, side: THREE.BackSide });
// Ink line: a dark, slightly bigger copy drawn behind the shape (inverted hull).
function solid(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], ink = true) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color }));
  g.add(m);
  if (ink) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(1.035); g.add(o); }
  g.position.set(...pos);
  g.rotation.set(...rot);
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Room: back wall, floor, cabinet
const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshToonMaterial({ color: 0xbfe0cc }));
wall.position.set(0, 0.5, -1.4);
scene.add(wall);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshToonMaterial({ color: 0xc9a77a }));
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -2.25, 1.5);
scene.add(floor);
scene.add(solid(box(4.8, 1.0, 2.6), 0x9b6b3f, [0, -1.75, 0]));  // cabinet under tank

// Tank: glass walls (faint tint) plus a dark frame and a lid
const glassMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 });
const tankW = 4.2, tankH = 2.6, tankD = 2.2, tankBottom = -1.2;
const glassBack = new THREE.Mesh(new THREE.PlaneGeometry(tankW, tankH), glassMat);
glassBack.position.set(0, tankBottom + tankH / 2, -tankD / 2);
scene.add(glassBack);
const tankBase = new THREE.Mesh(box(tankW, 0.06, tankD), new THREE.MeshToonMaterial({ color: 0xd8c39a }));
tankBase.position.set(0, tankBottom, 0);
scene.add(tankBase);
for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
  scene.add(solid(box(0.08, tankH, 0.08), 0x262b28, [x * tankW / 2, tankBottom + tankH / 2, z * tankD / 2], [0, 0, 0], false));
}
const lidGroup = new THREE.Group();
lidGroup.add(solid(box(tankW + 0.2, 0.1, tankD + 0.2), 0x2b312e, [0, 0, 0]));
for (let i = -3; i <= 3; i++) lidGroup.add(solid(box(0.06, 0.12, tankD + 0.2), 0x515a55, [i * 0.6, 0.02, 0], [0, 0, 0], false));
lidGroup.position.set(0, tankBottom + tankH + 0.05, 0);
scene.add(lidGroup);

// Sand, always there from the start of the set (the sand bed item adds the bed)
const sandFloorY = -0.3;
// Props: each is a group; visibility and scale are set per second in renderOut
const items = {};
function prop(key, group, pos, base = 1) {
  group.position.set(...pos);
  group.userData = { base };
  group.scale.setScalar(0.0001);
  group.visible = false;
  scene.add(group);
  const puffs = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
    const a = (i / 6) * Math.PI * 2;
    p.position.set(Math.cos(a) * 0.9, 0.25 + Math.sin(a) * 0.3, Math.sin(a) * 0.5);
    scene.add(p);
    puffs.push(p);
  }
  items[key] = { group, pos, base, puffs };
}

const sandBed = solid(box(3.8, 0.8, 2.0), 0xd9b77a, [0, 0, 0], [0, 0, 0], true);
prop('sand', sandBed, [0.2, sandFloorY - 0.4, 0], 1);

const heatMat = solid(box(1.7, 0.05, 1.7), 0xd9742a, [0, 0, 0], [0, 0, 0], true);
prop('heat', heatMat, [-1.2, tankBottom + 0.03, 0.0], 1);

const hut = new THREE.Group();
hut.add(solid(box(0.9, 0.7, 0.8), 0x8a5a36, [0, 0.35, 0]));
hut.add(solid(box(0.28, 0.3, 0.1), 0x1d2320, [0, 0.22, 0.42], [0, 0, 0], false));
hut.add(solid(box(0.3, 0.22, 0.3), 0x9acb6b, [0.9, 0.1, 0.4]));
prop('hut', hut, [-1.2, tankBottom + 0.06, -0.2], 1);

const shellBox = new THREE.Group();
shellBox.add(solid(box(0.9, 0.55, 0.8), 0x6d8fa3, [0, 0.27, 0]));
for (let i = 0; i < 3; i++) {
  shellBox.add(solid(new THREE.ConeGeometry(0.18, 0.34, 10), 0xe8c79a, [-0.25 + i * 0.25, 0.7, 0.2], [0, 0, 0.1], true));
}
prop('shellbox', shellBox, [1.25, sandFloorY, 0.25], 1);

const dish = new THREE.Group();
dish.add(solid(new THREE.CylinderGeometry(0.55, 0.6, 0.14, 20), 0xeeeeea, [0, 0.07, 0]));
dish.add(solid(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 20), 0x4aa3d9, [0, 0.13, 0], [0, 0, 0], false));
dish.add(solid(box(0.42, 0.1, 0.3), 0x8c8f8a, [0.68, 0.12, 0.0]));
prop('dish', dish, [0.1, sandFloorY, -0.55], 1);

// ---------- the hermit crab ----------
const crab = new THREE.Group();
const crabShell = new THREE.Group();
const shellMesh = solid(new THREE.ConeGeometry(0.42, 0.95, 12), 0xc8703a, [0, 0, 0], [0, 0, Math.PI / 2 + 0.25]);
crabShell.add(shellMesh);
const stripe = solid(new THREE.TorusGeometry(0.2, 0.05, 8, 16), 0x7a3f1e, [-0.2, 0, 0], [0, Math.PI / 2, 0], false);
crabShell.add(stripe);
crab.add(crabShell);
const body = solid(new THREE.SphereGeometry(0.3, 14, 12), 0xe9b48a, [-0.3, 0.05, 0]);
crab.add(body);
const claws = [];
for (const z of [-0.22, 0.22]) {
  const c = solid(new THREE.SphereGeometry(0.16, 12, 10), 0xe9785a, [0.3, 0.02, z]);
  crab.add(c);
  claws.push(c);
}
const legs = [];
for (let i = 0; i < 6; i++) {
  const l = solid(box(0.42, 0.05, 0.05), 0x8a4e2a, [-0.2 + (i % 3) * 0.1, -0.2, (i < 3 ? -0.2 : 0.2)], [0, 0, 0], false);
  crab.add(l);
  legs.push(l);
}
const eyes = [];
for (const z of [-0.12, 0.12]) {
  const e = solid(new THREE.SphereGeometry(0.06, 8, 6), 0x101010, [0.18, 0.3, z], [0, 0, 0], false);
  crab.add(e);
  eyes.push(e);
}
scene.add(crab);

// Crab position and pose for each sentence. Returns {x,y,z,hidden,lift,...}
function crabPose(k, t) {
  const b = SENT[k].beat;
  const local = t - SENT[k].s;
  if (k <= 2) return { x: Math.sin(t * 0.8) * 1.1, z: 0.4, y: sandFloorY + 0.3, hidden: false, walk: 1 };
  if (k <= 7) return { x: -1.5 + Math.sin(t * 30) * 0.05, z: 0.9, y: sandFloorY + 0.3, hidden: false, dig: 1 };
  if (k <= 12) return { x: -0.4, z: 0.2, y: sandFloorY + 0.3, hidden: false, still: 1, shellIn: 0.35 };
  if (k <= 17) {
    const p = easeIO(clamp01(local / 1.5));
    return { x: -0.4 + (1.25 - -0.4) * p, z: 0.3, y: sandFloorY + 0.3, hidden: false, swap: Math.floor(t * 2) % 3 };
  }
  if (k <= 22) {
    const p = easeIO(clamp01(local / 1.5));
    return { x: 1.25 + (0.1 - 1.25) * p, z: -0.55, y: sandFloorY + 0.3 + (p > 0.9 ? 0.12 : 0), hidden: false, walk: 0.3 };
  }
  if (k <= 29) {
    return { x: -1.0 + Math.sin(t * 0.7) * 0.9, z: 0.5 + Math.sin(t) * 0.15, y: sandFloorY + 0.3, hidden: false, walk: 1, happy: 1 };
  }
  if (k <= 34) return { x: 0.0, z: 0.3, y: sandFloorY + 0.05, hidden: true, shellIn: 1 };
  return { x: 0.0, z: 0.0, y: sandFloorY + 0.3, hidden: false, walk: 0.3 };  // loop reset pose
}

function applyCrab(k, t) {
  const p = crabPose(k, t);
  crab.position.set(p.x, p.y, p.z);
  crab.rotation.y = Math.sin(t * 0.8) > 0 ? -0.2 : 0.2;
  crab.scale.setScalar(1.35);
  const walkPhase = p.walk ? Math.sin(t * 9) * 0.25 * p.walk : 0;
  legs.forEach((l, i) => { l.position.y = -0.2 + ((i % 2) ? walkPhase : -walkPhase); l.visible = !p.hidden; });
  claws.forEach((c, i) => { c.visible = !p.hidden; c.position.z = (i ? 0.22 : -0.22) + (p.dig ? Math.sin(t * 40) * 0.08 : 0); c.position.x = p.shellIn ? 0.15 : 0.3; });
  eyes.forEach(e => { e.visible = !p.hidden; });
  crabShell.rotation.z = p.hidden ? 0.35 : 0;
  crabShell.position.y = p.hidden ? 0.05 : 0;
  const shellColors = [0xc8703a, 0xa6b84f, 0xd9a25b];
  shellMesh.children[0].material.color.setHex(p.swap !== undefined ? shellColors[p.swap] : 0xc8703a);
  if (p.happy) crab.position.y += Math.abs(Math.sin(t * 6)) * 0.08;
}

// ---------- camera: one slow move per sentence, never still ----------
function applyCamera(k, t) {
  const s = SENT[k];
  const p = clamp01((t - s.s) / (s.e - s.s));
  const A = { x: -0.4, y: 0.9, z: 10.0, lx: 0, ly: 0.1 };
  const B = { x: 0.5, y: 1.1, z: 9.4, lx: 0.2, ly: 0.0 };
  const from = k % 2 ? B : A, to = k % 2 ? A : B;
  const e = easeIO(p);
  camera.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, from.z + (to.z - from.z) * e);
  camera.lookAt(from.lx + (to.lx - from.lx) * e, from.ly + (to.ly - from.ly) * e, 0);
}

// ---------- items: pop in on the spoken word, puff, then stay ----------
const CUES = {
  sand:    { sent: 5,  word: 'sand',     tagSent: 7,  tag: 'sand bed' },
  hut:     { sent: 10, word: 'humidity', tagSent: 12, tag: 'humidity hut' },
  shellbox:{ sent: 15, word: 'shell',    tagSent: 17, tag: 'shell box' },
  dish:    { sent: 20, word: 'shallow',  tagSent: 22, tag: 'water dish' },
  heat:    { sent: 27, word: 'heat',     tagSent: 29, tag: 'heat mat' },
};
function applyItems(t) {
  for (const key of Object.keys(CUES)) {
    const c = CUES[key];
    const cue = wordAt(c.sent, c.word);
    const it = items[key];
    const live = t >= cue && t < RESET_T;
    const p = clamp01((t - cue) / 0.4);
    it.group.visible = live;
    it.group.scale.setScalar(live ? Math.max(0.0001, backOut(p) * it.base) : 0.0001);
    it.group.position.set(...it.pos);
    it.puffs.forEach(pf => {
      const q = clamp01((t - cue) / 0.5);
      const on = t >= cue && t < cue + 0.5 && t < RESET_T;
      pf.visible = on;
      pf.scale.setScalar(0.4 + q * 1.6);
      pf.material.opacity = 1 - q;
    });
  }
}

// ---------- 2D overlay: captions, name tags, thought bubbles, ticks ----------
const ov = document.createElement('canvas');
ov.width = W; ov.height = H;
document.getElementById('stage').appendChild(ov);
const g = ov.getContext('2d');
const FONT = '900 84px Arial, Helvetica, sans-serif';

function toScreen(v) {
  const p = v.clone().project(camera);
  return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H];
}
function drawCaption(t) {
  const k = sentAt(t);
  const s = SENT[k];
  if (t < s.s || t > s.e + 0.1) return;
  const spoken = s.words.filter(w => w.s <= t);
  if (!spoken.length) return;
  const chunkIdx = Math.floor((spoken.length - 1) / 3);
  const chunk = s.words.slice(chunkIdx * 3, chunkIdx * 3 + 3).filter(w => w.s <= t);
  const last = chunk[chunk.length - 1];
  const pop = easeIO(clamp01((t - last.s) / 0.12));
  const text = chunk.map(w => w.w.toLowerCase().replace(/[^a-z0-9' ,.-]/g, '')).join(' ');
  g.save();
  g.font = FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.translate(W / 2, H * 0.6);
  g.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
  g.lineJoin = 'round';
  g.lineWidth = 18;
  g.strokeStyle = '#1d2320';
  g.strokeText(text, 0, 0);
  g.fillStyle = '#ffffff';
  g.fillText(text, 0, 0);
  g.restore();
}
function drawTags(t) {
  for (const key of Object.keys(CUES)) {
    const c = CUES[key];
    const start = SENT[c.tagSent].s;
    if (t < start) continue;
    const typed = c.tag.slice(0, Math.min(c.tag.length, Math.floor((t - start) / 0.6 * c.tag.length) + 1));
    const [x, y] = toScreen(new THREE.Vector3(...items[key].pos).add(new THREE.Vector3(0, 0.9, 0.2)));
    g.save();
    g.font = '700 46px Arial, Helvetica, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd23f';
    g.strokeStyle = '#1d2320';
    g.lineWidth = 10;
    g.strokeText(typed, x, y);
    g.fillText(typed, x, y);
    g.restore();
  }
}
function drawTicks(t) {
  const on = t >= SENT[23].s && t < SENT[30].s;
  if (!on) return;
  for (const key of Object.keys(CUES)) {
    if (t < wordAt(CUES[key].sent, CUES[key].word)) continue;
    const [x, y] = toScreen(new THREE.Vector3(...items[key].pos).add(new THREE.Vector3(0.8, 0.5, 0.4)));
    g.save();
    g.strokeStyle = '#3fbf5f';
    g.lineWidth = 16;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - 22, y);
    g.lineTo(x - 6, y + 16);
    g.lineTo(x + 24, y - 20);
    g.stroke();
    g.restore();
  }
}
function drawBubble(k, t) {
  const pictos = { 4: 'dune', 9: 'drop', 14: 'spiral', 19: 'wave', 25: 'snow' };
  if (pictos[k] === undefined) return;
  const [cx, cy] = toScreen(crab.position.clone().add(new THREE.Vector3(0.6, 1.0, 0.2)));
  const pop = easeIO(clamp01((t - SENT[k].s) / 0.25));
  g.save();
  g.translate(cx, cy);
  g.scale(pop, pop);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#1d2320';
  g.lineWidth = 8;
  g.beginPath(); g.arc(0, 0, 120, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = '#1d2320';
  g.fillStyle = '#c9a77a';
  g.lineWidth = 10;
  const kind = pictos[k];
  g.beginPath();
  if (kind === 'dune') { g.moveTo(-70, 30); g.quadraticCurveTo(0, -60, 70, 30); g.closePath(); g.fill(); g.stroke(); }
  if (kind === 'drop') { g.fillStyle = '#4aa3d9'; g.moveTo(0, -70); g.quadraticCurveTo(70, 10, 0, 60); g.quadraticCurveTo(-70, 10, 0, -70); g.fill(); g.stroke(); }
  if (kind === 'spiral') { for (let r = 15; r <= 60; r += 15) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 1.6); g.stroke(); } }
  if (kind === 'wave') { g.strokeStyle = '#4aa3d9'; g.moveTo(-80, 0); for (let x = -80; x <= 80; x += 10) g.lineTo(x, Math.sin(x / 12) * 18); g.stroke(); }
  if (kind === 'snow') { g.strokeStyle = '#4aa3d9'; for (let a = 0; a < 3; a++) { g.beginPath(); g.moveTo(0, -60); g.lineTo(0, 60); g.stroke(); g.rotate(Math.PI / 3); } }
  g.restore();
}
function drawQuestion(t) {
  const k = sentAt(t);
  if (k < 30 || k > 31) return;
  const [x, y] = toScreen(crab.position.clone().add(new THREE.Vector3(0, 0.9, 0)));
  g.save();
  g.font = '900 120px Arial, Helvetica, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.strokeStyle = '#1d2320'; g.lineWidth = 14;
  g.strokeText('?', x, y); g.fillText('?', x, y);
  g.restore();
}
function drawNumber(t) {
  if (t < SENT[26].s || t > SENT[27].e) return;
  const [x, y] = toScreen(new THREE.Vector3(-1.2, tankBottom + 0.8, 1.1));
  g.save();
  g.font = '700 52px Arial, Helvetica, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const label = '24 to 29 °C';
  const w = g.measureText(label).width + 40;
  g.fillStyle = '#ffffff'; g.strokeStyle = '#1d2320'; g.lineWidth = 6;
  g.fillRect(x - w / 2, y - 40, w, 80); g.strokeRect(x - w / 2, y - 40, w, 80);
  g.fillStyle = '#1d2320';
  g.fillText(label, x, y);
  g.restore();
}
function drawRewind(t) {
  const k = sentAt(t);
  if (k !== 31) return;
  g.save();
  g.font = '700 54px Arial, Helvetica, sans-serif';
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillText('<< rewind', 60, 120);
  g.restore();
}
function drawPuffScreen(t) {
  // Puff at the end: a white cover that hides the set, then clears.
  const a = t > RESET_T - 0.5 ? clamp01((t - (RESET_T - 0.5)) / 0.5) : 0;
  const fade = t > RESET_T ? clamp01(1 - (t - RESET_T) / 0.7) : 0;
  const alpha = Math.max(a, fade) * (t > RESET_T ? 1 : 1);
  if (alpha > 0) {
    g.save();
    g.globalAlpha = Math.min(1, alpha);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(W / 2, H / 2, Math.max(W, H) * (0.4 + 0.9 * a), 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

// ---------- the one function the renderer calls ----------
window.renderOut = function (t) {
  const k = sentAt(t);
  applyCamera(k, t);
  applyCrab(k, t);
  applyItems(t);
  renderer.render(scene, camera);
  g.clearRect(0, 0, W, H);
  drawBubble(k, t);
  drawQuestion(t);
  drawTicks(t);
  drawTags(t);
  drawNumber(t);
  drawRewind(t);
  drawCaption(t);
  drawPuffScreen(t);
  return true;
};
window.renderReady = true;
