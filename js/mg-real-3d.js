import * as T from './vendor/three/three.module.min.js';

const HOSTS = [...document.querySelectorAll('[data-mg-3d]')];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const coarse = matchMedia('(pointer: coarse)');
const clamp = T.MathUtils.clamp;
const TAU = Math.PI * 2;
const W = 1024,
  H = 768;
const DESKTOP_FPS = [24, 18, 12, 8];
const MOBILE_FPS = [18, 14, 10, 6];
const DESKTOP_DPR_CAPS = [1.25, 0.8, 0.6, 0.5];
const DESKTOP_PIXEL_CAPS = [300000, 195000, 120000, 90000];
// The first mobile quality drops lower FPS while retaining 1.5x rendering on capable devices.
const MOBILE_DPR_CAPS = [1.5, 1.5, 1.25, 1];
const MOBILE_PIXEL_CAPS = [450000, 450000, 300000, 150000];
const MOBILE_CAMERA_PROFILES = {
  hero: { fov: 32, zoom: 1.2 },
  rikaz: { fov: 34, zoom: 1.18 },
  plansi: { fov: 33, zoom: 1.2 },
  schedora: { fov: 34, zoom: 1.18 },
  'arabic-nlp': { fov: 36, zoom: 1.16 },
  'smart-meeting-room': { fov: 38, zoom: 1.15 },
  predictai: { fov: 33, zoom: 1.2 },
  lead: { fov: 33, zoom: 1.2 },
};
const state = {
  renderer: null,
  env: null,
  records: [],
  raf: 0,
  last: 0,
  lost: false,
  owner: null,
  scrolling: false,
  scrollTimer: 0,
  moving: null,
  submittedAt: 0,
  slowRaf: false,
  teardown: [],
};
const paused = () => reduced.matches || root.classList.contains('mg-motion-paused');
const lightTheme = () => (root.dataset.theme || document.body?.dataset.theme) === 'light';
function materials() {
  const metal = (color, roughness = .24, metalness = .84) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.1 });
  const solid = (color, roughness = .42, metalness = .15) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: .9 });
  return {
    plum: metal(0x50324f, .31, .52),
    lilac: metal(0xb5a6cc, .29, .60),
    violet: metal(0x77529a, .30, .55),
    silver: metal(0xd3d0dc, .19, .93),
    dark: metal(0x27212e, .35, .65),
    rose: metal(0xa7789c, .32, .55),
    cyan: solid(0x9dc7cc, .32, .25),
    glass: new T.MeshStandardMaterial({
      color: 0x806098, metalness: .20, roughness: .25,
      transparent: true, opacity: .33, depthWrite: false,
      side: T.FrontSide, envMapIntensity: 1.15
    }),
    gem: new T.MeshStandardMaterial({
      color: 0xe5dcef, metalness: .75, roughness: .12,
      flatShading: true, envMapIntensity: 1.35
    }),
    glow: new T.MeshStandardMaterial({
      color: 0xbca3dd, emissive: 0x704599,
      emissiveIntensity: .38, roughness: .45, metalness: .12
    }),
    white: solid(0xe8e4ed, .36),
    matte: solid(0x302738, .82, .02)
  };
}
let M;
const geoCache = new Map();
function cached(key, fn) {
  if (!geoCache.has(key)) geoCache.set(key, fn());
  return geoCache.get(key);
}
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geometry, material);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function roundedGeometry(w, h, d, r = 0.12) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const x = -w / 2,
    y = -h / 2;
  const bevel = Math.min(r * 0.38, d * 0.22);
  const q = new T.Shape();
  q.moveTo(x + r, y);
  q.lineTo(x + w - r, y);
  q.quadraticCurveTo(x + w, y, x + w, y + r);
  q.lineTo(x + w, y + h - r);
  q.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  q.lineTo(x + r, y + h);
  q.quadraticCurveTo(x, y + h, x, y + h - r);
  q.lineTo(x, y + r);
  q.quadraticCurveTo(x, y, x + r, y);
  const g = new T.ExtrudeGeometry(q, {
    depth: d - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 6,
  });
  g.center();
  return g;
}
function box(p, w, h, d, m, x = 0, y = 0, z = 0, r = 0.12) {
  return mesh(
    p,
    cached(`box:${w}:${h}:${d}:${r}`, () => roundedGeometry(w, h, d, r)),
    m,
    x,
    y,
    z,
  );
}
function sphere(p, r, m, x = 0, y = 0, z = 0) {
  return mesh(
    p,
    cached(`s:${r}`, () => new T.SphereGeometry(r, 32, 20)),
    m,
    x,
    y,
    z,
  );
}
function torus(p, r, t, m, x = 0, y = 0, z = 0) {
  return mesh(
    p,
    cached(`t:${r}:${t}`, () => new T.TorusGeometry(r, t, 10, 64)),
    m,
    x,
    y,
    z,
  );
}
function cylinder(p, rt, rb, h, m, x = 0, y = 0, z = 0) {
  return mesh(
    p,
    cached(`c:${rt}:${rb}:${h}`, () => new T.CylinderGeometry(rt, rb, h, 48)),
    m,
    x,
    y,
    z,
  );
}
function line(p, a, b, r, m) {
  const A = new T.Vector3(...a),
    B = new T.Vector3(...b),
    v = B.clone().sub(A);
  const o = mesh(p, new T.CylinderGeometry(r, r, v.length(), 8), m);
  o.position.copy(A.clone().add(B).multiplyScalar(0.5));
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
  return o;
}
function tube(p, points, r, m) {
  const c = new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a)));
  return mesh(p, new T.TubeGeometry(c, 32, r, 8, false), m);
}
function tick(p, x, y, z, scale = 1, m = M.lilac) {
  const g = group(p, x, y, z);
  g.scale.setScalar(scale);
  line(g, [-0.2, 0, 0], [-0.05, -0.15, 0], 0.043, m);
  line(g, [-0.05, -0.15, 0], [0.24, 0.17, 0], 0.043, m);
  return g;
}
function plate(p, x, y, z, w = 0.72, h = 0.62) {
  const g = group(p, x, y, z);
  box(g, w, h, 0.16, M.plum);
  box(g, w * 0.88, h * 0.85, 0.055, M.dark, 0, 0, 0.105);
  return g;
}
function diamond(p, r, m, x, y, z) {
  return mesh(
    p,
    cached(`d:${r}`, () => new T.OctahedronGeometry(r, 0)),
    m,
    x,
    y,
    z,
  );
}
function pedestal(p, r = 1.65, y = -1.25) {
  const g = group(p, 0, y, 0);
  cylinder(g, r * 0.96, r, 0.085, M.dark, 0, -0.08, 0);
  cylinder(g, r * 0.9, r * 0.96, 0.075, M.dark, 0, 0, 0);
  const a = torus(g, r * 0.85, 0.011, M.glow, 0, 0.046, 0);
  a.rotation.x = Math.PI / 2;
  cylinder(g, r * 0.77, r * 0.77, 0.02, M.dark, 0, 0.047, 0);
  return g;
}
function codeMark(p) {
  line(p, [-0.09, 0.14, 0.17], [-0.25, 0, 0.17], 0.024, M.lilac);
  line(p, [-0.25, 0, 0.17], [-0.09, -0.14, 0.17], 0.024, M.lilac);
  line(p, [0.1, 0.14, 0.17], [0.25, 0, 0.17], 0.024, M.lilac);
  line(p, [0.25, 0, 0.17], [0.1, -0.14, 0.17], 0.024, M.lilac);
  line(p, [-0.06, -0.17, 0.17], [0.06, 0.17, 0.17], 0.021, M.white);
}
function databaseMark(p) {
  for (let i = 0; i < 3; i++) {
    const a = cylinder(p, 0.17, 0.17, 0.065, M.silver, 0, -0.13 + i * 0.12, 0.18);
    a.rotation.x = 0.1;
  }
}
function floatAt(o, y, t, amp = 0.08, rate = 1, phase = 0) {
  o.position.y = y + amp * Math.sin(t * rate + phase);
}

/* Eight builders. They return a function of active time, not wall-clock time. */
function hero(p) {
  // Precision-machined dark base; intentionally thin and no solid purple disk.
  const base = group(p,0,-1.30,0);
  cylinder(base,1.32,1.37,.065,M.dark,0,-.095,0);
  cylinder(base,1.27,1.32,.048,M.silver,0,-.041,0);
  cylinder(base,1.23,1.27,.038,M.dark,0,.002,0);
  const edge = torus(base,1.255,.010,M.glow,0,.023,0);
  edge.rotation.x = Math.PI/2;

  const center = group(p,0,.24,0);
  const innerMaterial = new T.MeshStandardMaterial({
    color:0x3e254e, metalness:.77, roughness:.24, envMapIntensity:1.45
  });
  const core = sphere(center,.61,innerMaterial);
  const wireGeometry = new T.IcosahedronGeometry(.681,2);
  const wireframe = new T.WireframeGeometry(wireGeometry);
  wireGeometry.dispose();
  const lattice = new T.LineSegments(wireframe,new T.LineBasicMaterial({
    color:0xb89ad7, transparent:true, opacity:.30, depthWrite:false
  }));
  center.add(lattice);
  const optical = new T.MeshPhysicalMaterial({
    color:0x8d72a3, metalness:.05, roughness:.16,
    transparent:true, opacity:.26, depthWrite:false,
    clearcoat:.82, clearcoatRoughness:.14,
    side:T.FrontSide, envMapIntensity:1.35
  });
  const shell = mesh(center,new T.SphereGeometry(.76,48,32),optical);
  shell.renderOrder=3;
  // Separate slim metal bands, with contrasting edge reflections.
  const ringA = group(center);
  mesh(ringA,new T.TorusGeometry(.99,.023,12,96),M.silver);
  mesh(ringA,new T.TorusGeometry(1.025,.009,8,96),M.lilac);
  const ringB = group(center);
  mesh(ringB,new T.TorusGeometry(1.16,.026,12,96),M.silver);
  mesh(ringB,new T.TorusGeometry(1.195,.008,8,96),M.glow);
  const ringC = group(center);
  mesh(ringC,new T.TorusGeometry(1.32,.016,10,96),M.lilac);
  // A few fine orbiting metal beads; no dense particle effect.
  const points = [];
  for(let i=0;i<5;i++) points.push(sphere(center,.027,i%2?M.silver:M.glow));

  // Thin smoked-glass plaques, not thick bordered plastic squares.
  function token(x,y,z,w=.58,h=.48) {
    const g = group(center,x,y,z);
    box(g,w,h,.050,M.dark,0,0,0,.075);
    box(g,w*.94,h*.94,.020,M.glass,0,0,.036,.065);
    return g;
  }
  const a=token(1.37,.45,.22);
  const code=group(a,0,0,-.10); code.scale.setScalar(.82); codeMark(code);
  const b=token(-1.38,-.19,.19);
  const db=group(b,0,0,-.11); db.scale.setScalar(.77); databaseMark(db);
  const c=token(.15,1.31,-.12,.46,.40);
  // API node glyph: small dots and connecting edges instead of generic check icon.
  const nodes=[[-.12,-.08,.07],[0,.10,.07],[.12,-.08,.07]];
  for(const n of nodes) sphere(c,.029,M.silver,...n);
  line(c,nodes[0],nodes[1],.009,M.lilac);
  line(c,nodes[1],nodes[2],.009,M.lilac);
  line(c,nodes[2],nodes[0],.009,M.lilac);

  return t=>{
    floatAt(center,.24,t,.065,.65);
    core.rotation.y=t*.13;
    lattice.rotation.y=-t*.12;
    lattice.rotation.x=.24+t*.045;
    ringA.rotation.set(.83+.10*Math.sin(t*.32),.20+t*.16,.42);
    ringB.rotation.set(1.04,-.68+t*.12,-.32+.06*Math.sin(t*.41));
    ringC.rotation.set(.25,-.46,.64+t*.10);
    a.rotation.y=.10+.09*Math.sin(t*.53);
    b.rotation.y=-.12+.08*Math.sin(t*.41);
    c.rotation.z=.06*Math.sin(t*.45);
    floatAt(a,.45,t,.035,.70,.4);
    floatAt(b,-.19,t,.03,.62,1.2);
    floatAt(c,1.31,t,.035,.55,2);
    points.forEach((o,i)=>{
      const q=t*.38+i*TAU/points.length;
      o.position.set(Math.cos(q)*1.16,Math.sin(q*1.1)*.57,Math.sin(q)*.94);
    });
  };
}
function rikaz(p) {
  pedestal(p, 1.72, -1.27);
  const bag = group(p, 0.83, -0.08, -0.25);
  bag.rotation.y = -0.18;
  box(bag, 1.15, 1.62, 0.61, M.matte, 0, 0.08, 0, 0.17);
  box(bag, 1.02, 0.13, 0.61, M.dark, 0, 0.86, 0);
  for (const z of [0.29, -0.29])
    tube(
      bag,
      [
        [-0.32, 0.84, z],
        [-0.3, 1.12, z],
        [0, 1.28, z],
        [0.3, 1.12, z],
        [0.32, 0.84, z],
      ],
      0.035,
      M.silver,
    );
  diamond(bag, 0.16, M.silver, 0, 0.12, 0.36);
  const jewelBox = group(p, -0.66, -0.66, 0.45);
  jewelBox.rotation.y = 0.15;
  box(jewelBox, 1.22, 0.47, 0.93, M.matte, 0, -0.12, 0);
  box(jewelBox, 1.09, 0.055, 0.82, M.silver, 0, 0.16, 0);
  const lid = box(jewelBox, 1.22, 0.85, 0.14, M.matte, 0, 0.55, -0.39);
  lid.rotation.x = -0.33;
  const ring = group(p, -0.65, 0.17, 0.55);
  torus(ring, 0.37, 0.066, M.silver);
  diamond(ring, 0.23, M.gem, 0, 0.44, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4;
    sphere(ring, 0.055, M.silver, Math.cos(a) * 0.16, 0.43, Math.sin(a) * 0.11);
  }
  const star = diamond(p, 0.1, M.glow, 1.45, 0.95, 0.15);
  return (t) => {
    ring.rotation.y = 0.45 + Math.sin(t * 0.75) * 0.65;
    floatAt(ring, 0.17, t, 0.075, 0.9);
    floatAt(star, 0.95, t, 0.11, 1.4);
    star.rotation.y = t * 0.6;
  };
}
function plansi(p) {
  pedestal(p, 1.58, -1.25);
  const board = group(p, -0.28, 0.05, 0);
  board.rotation.y = -0.16;
  box(board, 2.06, 2.02, 0.12, M.matte, 0, 0, 0, 0.18);
  box(board, 1.89, 1.84, 0.04, M.dark, 0, 0, 0.075);
  box(board, 1.53, 0.16, 0.05, M.lilac, 0, 0.64, 0.2);
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const g = group(board, 0, 0.25 - i * 0.51, 0.23);
    box(g, 1.59, 0.4, 0.045, M.glass);
    box(g, 0.28, 0.28, 0.07, M.plum, -0.57, 0, 0.09);
    tick(g, -0.57, 0, 0.15, 0.48, M.white);
    box(g, 0.64, 0.075, 0.045, M.plum, 0.04, 0.06, 0.09);
    box(g, 0.42, 0.055, 0.04, M.silver, -0.07, -0.075, 0.1);
    rows.push(g);
  }
  const status = plate(p, 1.12, 0.18, 0.64, 0.86, 0.93);
  for (let i = 0; i < 3; i++)
    box(
      status,
      0.13,
      0.21 + i * 0.15,
      0.13,
      [M.cyan, M.rose, M.lilac][i],
      -0.22 + i * 0.22,
      -0.18 + i * 0.075,
      0.16,
    );
  return (t) => {
    floatAt(board, 0.05, t, 0.045, 0.9);
    rows.forEach((o, i) => {
      o.position.z = 0.23 + 0.075 * (1 + Math.sin(t * 1.4 - i * 0.95));
    });
    floatAt(status, 0.18, t, 0.1, 1.05);
    status.rotation.y = 0.2 + 0.13 * Math.sin(t * 0.8);
  };
}
function schedora(p) {
  pedestal(p, 1.58, -1.25);
  const cal = group(p, -0.37, 0.05, 0);
  cal.rotation.y = -0.16;
  box(cal, 1.9, 1.86, 0.27, M.lilac, 0, 0, 0, 0.16);
  box(cal, 1.82, 0.4, 0.1, M.plum, 0, 0.66, 0.16);
  for (const x of [-0.56, 0.56]) {
    const r = torus(cal, 0.17, 0.026, M.silver, x, 0.95, 0.03);
    r.rotation.y = Math.PI / 2;
  }
  let selected;
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      const is = row === 1 && col === 2;
      const o = box(
        cal,
        0.29,
        0.27,
        0.055,
        is ? M.plum : M.silver,
        -0.57 + col * 0.38,
        0.24 - row * 0.37,
        0.17,
        0.045,
      );
      if (is) {
        selected = o;
        tick(cal, -0.57 + col * 0.38, 0.24 - row * 0.37, 0.24, 0.48, M.white);
      }
    }
  const clock = group(p, 1.05, 0.3, 0.55);
  const rim = cylinder(clock, 0.51, 0.51, 0.09, M.silver);
  rim.rotation.x = Math.PI / 2;
  const face = cylinder(clock, 0.47, 0.47, 0.035, M.dark, 0, 0, 0.058);
  face.rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    let a = (i * TAU) / 12;
    sphere(clock, 0.024, M.lilac, Math.sin(a) * 0.37, Math.cos(a) * 0.37, 0.15);
  }
  const hour = group(clock, 0, 0, 0.18),
    minute = group(clock, 0, 0, 0.19);
  line(hour, [0, 0, 0], [0, 0.2, 0], 0.03, M.silver);
  line(minute, [0, 0, 0], [0, 0.33, 0], 0.023, M.glow);
  sphere(clock, 0.045, M.lilac, 0, 0, 0.21);
  const check = plate(p, 0.93, -0.64, 0.77, 0.54, 0.48);
  tick(check, 0, 0, 0.17, 0.7, M.cyan);
  return (t) => {
    floatAt(cal, 0.05, t, 0.04, 0.85);
    hour.rotation.z = -1.05 - t * 0.12;
    minute.rotation.z = 0.85 - t * 0.65;
    floatAt(clock, 0.3, t, 0.09, 1.1);
    selected.scale.setScalar(1 + 0.07 * Math.sin(t * 2));
    floatAt(check, -0.64, t, 0.06, 1.3);
  };
}
function glyph(p, char) {
  const tile = plate(p, 0, 0, 0, 0.46, 0.46);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#f4e8ff';
  ctx.font = 'bold 88px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 64, 67);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  mesh(
    tile,
    new T.PlaneGeometry(0.43, 0.43),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    0,
    0,
    0.15,
  );
  return tile;
}
function nlp(p) {
  pedestal(p, 1.58, -1.25);
  const network = group(p, 0, 0.17, 0);
  const pts = [];
  const nodes = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    pts.push([Math.cos(a) * r * 0.83, y * 0.83, Math.sin(a) * r * 0.83]);
  }
  pts.forEach((a, i) => {
    nodes.push(sphere(network, 0.075, i % 4 === 0 ? M.cyan : M.lilac, ...a));
    for (let j = i + 1; j < n; j++)
      if (new T.Vector3(...a).distanceTo(new T.Vector3(...pts[j])) < 0.61)
        line(network, a, pts[j], 0.011, M.silver);
  });
  sphere(network, 0.32, M.dark);
  const shell = sphere(network, 0.94, M.glass);
  shell.renderOrder = 2;
  const ring = torus(p, 1.16, 0.028, M.silver, 0, 0.17, 0);
  ring.rotation.x = 1.07;
  const letters = ['ع', 'م', 'ل', 'ن'].map((ch) => glyph(p, ch));
  return (t) => {
    network.rotation.y = t * 0.24;
    floatAt(network, 0.17, t, 0.06, 0.8);
    nodes.forEach((o, i) => o.scale.setScalar(1 + 0.18 * Math.sin(t * 2 + i * 0.7)));
    ring.rotation.y = 0.22 * Math.sin(t * 0.6);
    letters.forEach((o, i) => {
      const a = t * 0.29 + (i * TAU) / letters.length;
      o.position.set(Math.cos(a) * 1.42, 0.22 + 0.66 * Math.sin(a + 0.3), 0.72 * Math.sin(a));
      o.rotation.y = 0.35 * Math.sin(a);
    });
  };
}
function meeting(p) {
  const room = group(p, 0, -0.22, 0);
  room.rotation.y = -0.42;
  box(room, 3.0, 0.18, 2.22, M.dark, 0, -0.92, 0, 0.1);
  box(room, 2.95, 1.64, 0.13, M.glass, 0, -0.02, -1.04, 0.06);
  box(room, 0.13, 1.64, 2.15, M.plum, -1.42, -0.02, 0, 0.06);
  for (const x of [-1.34, 0, 1.34]) box(room, 0.05, 1.6, 0.06, M.silver, x, -0.02, -0.96);
  box(room, 1.26, 0.74, 0.09, M.dark, 0, 0.25, -0.88, 0.07);
  box(room, 1.12, 0.6, 0.03, M.lilac, 0, 0.25, -0.82);
  const screen = box(room, 0.74, 0.06, 0.035, M.plum, 0, 0.35, -0.79);
  box(room, 1.57, 0.15, 0.75, M.silver, 0, -0.22, 0.1, 0.1);
  for (const x of [-0.49, 0.49]) cylinder(room, 0.08, 0.1, 0.62, M.plum, x, -0.59, 0.1);
  for (const z of [-0.53, 0.73])
    for (const x of [-0.53, 0, 0.53]) {
      const chair = group(room, x, -0.59, z);
      if (z < 0) chair.rotation.y = Math.PI;
      box(chair, 0.36, 0.1, 0.34, M.lilac, 0, 0, 0, 0.06);
      box(chair, 0.35, 0.43, 0.09, M.plum, 0, 0.22, 0.14, 0.05);
      cylinder(chair, 0.045, 0.07, 0.25, M.silver, 0, -0.15, 0);
    }
  box(room, 0.37, 0.045, 0.26, M.dark, -0.25, -0.1, 0.08);
  box(room, 0.37, 0.24, 0.045, M.plum, -0.25, 0.02, -0.04);
  const hub = cylinder(room, 0.15, 0.15, 0.1, M.glow, 0.34, -0.09, 0.12);
  const waves = [];
  for (let i = 0; i < 3; i++) {
    const r = torus(room, 0.18 + i * 0.07, 0.018, M.cyan, 0.34, 0.08 + i * 0.14, 0.12);
    r.rotation.x = Math.PI / 2;
    waves.push(r);
  }
  return (t) => {
    screen.scale.x = 0.82 + 0.18 * Math.sin(t * 1.1);
    hub.rotation.y = t * 0.5;
    waves.forEach((o, i) => {
      const a = (t * 0.55 + i / 3) % 1;
      o.position.y = 0.02 + a * 0.55;
      o.scale.setScalar(0.75 + a * 0.7);
    });
  };
}
function predict(p) {
  pedestal(p, 1.6, -1.27);
  const chart = group(p, -0.2, -0.2, 0.08);
  chart.rotation.y = -0.15;
  const bars = [];
  [0.76, 1.08, 1.48].forEach((h, i) => {
    const g = group(chart, -0.61 + i * 0.61, -0.86, 0);
    box(g, 0.43, h, 0.49, [M.plum, M.violet, M.lilac][i], 0, h / 2, 0, 0.09);
    bars.push(g);
  });
  const cap = group(p, 0.59, 0.8, 0.24);
  cylinder(cap, 0.43, 0.39, 0.32, M.dark, 0, -0.12, 0);
  const top = box(cap, 0.94, 0.94, 0.1, M.plum, 0, 0.11, 0, 0.06);
  top.rotation.x = Math.PI / 2;
  top.rotation.z = Math.PI / 4;
  tube(
    cap,
    [
      [0, 0.19, 0],
      [0.45, 0.19, 0.35],
      [0.55, -0.14, 0.39],
    ],
    0.025,
    M.silver,
  );
  cylinder(cap, 0.052, 0.07, 0.16, M.rose, 0.55, -0.22, 0.39);
  const points = group(p);
  const positions = [
    [-1.22, 0.28, 0.15],
    [-0.62, 0.68, 0.12],
    [-0.03, 0.54, 0.12],
    [0.57, 1.0, 0.13],
  ];
  positions.forEach((a, i) => {
    sphere(points, 0.063, M.glow, ...a);
    if (i) line(points, positions[i - 1], a, 0.022, M.silver);
  });
  const particles = [sphere(p, 0.04, M.silver, -1.05, 0.93, 0.24), sphere(p, 0.035, M.glow, 0.02, 0.88, 0.62)];
  return (t) => {
    bars.forEach((g, i) => (g.scale.y = 1 + 0.065 * Math.sin(t * 1.55 + i * 0.85)));
    floatAt(cap, 0.8, t, 0.1, 0.85);
    cap.rotation.y = 0.28 * Math.sin(t * 0.8);
    points.rotation.y = 0.1 * Math.sin(t * 0.8);
    particles.forEach((o, i) => floatAt(o, 0.93 - i * 0.05, t, 0.1, 0.8, i));
  };
}
function lead(p) {
  pedestal(p, 1.56, -1.27);
  const funnel = group(p, -0.19, 0.05, 0);
  for (let i = 0; i < 4; i++) {
    const rt = 1.0 - i * 0.21,
      rb = rt - 0.17;
    const y = 0.72 - i * 0.4;
    mesh(
      funnel,
      new T.CylinderGeometry(rt, rb, 0.32, 48, 1, true),
      new T.MeshStandardMaterial({
        color: [0x563d67, 0x705780, 0x867094, 0x4b354f][i],
        roughness: 0.32,
        metalness: 0.28,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        side: T.FrontSide,
      }),
      0,
      y,
      0,
    );
    const rim = torus(funnel, rt, 0.014, M.silver, 0, y + 0.16, 0);
    rim.rotation.x = Math.PI / 2;
  }
  cylinder(funnel, 0.17, 0.17, 0.31, M.silver, 0, -0.67, 0);
  const beads = [];
  for (let i = 0; i < 8; i++) beads.push(sphere(p, 0.075, i % 3 === 0 ? M.cyan : M.glow));
  const out = plate(p, 1.12, -0.4, 0.55, 0.7, 0.73);
  tick(out, 0, 0.05, 0.17, 0.85, M.white);
  box(out, 0.35, 0.05, 0.04, M.lilac, 0, -0.19, 0.15);
  const orbit = torus(p, 1.26, 0.025, M.lilac, 0, 0.99, 0);
  orbit.rotation.x = 1.35;
  return (t) => {
    beads.forEach((b, i) => {
      const q = (t * 0.24 + i / 8) % 1;
      const a = i * 2.4 + t * 0.8;
      const r = 1.05 * (1 - q) + 0.08;
      b.position.set(-0.19 + r * Math.cos(a), 1.38 - q * 2.14, r * Math.sin(a));
    });
    orbit.rotation.y = 0.28 * Math.sin(t * 0.88);
    floatAt(out, -0.4, t, 0.085, 0.9);
    out.rotation.y = 0.22 * Math.sin(t * 0.8);
  };
}
const builders = {
  hero,
  rikaz,
  plansi,
  schedora,
  'arabic-nlp': nlp,
  'smart-meeting-room': meeting,
  predictai: predict,
  lead,
};

const studioLooks = {
  hero: { key: 0xfff3ff, rim: 0xb98cf0, fill: 0xd8e3ff, environment: 1.14 },
  rikaz: { key: 0xfff1e1, rim: 0xd8b5eb, fill: 0xe8e4f4, environment: 1.2 },
  plansi: { key: 0xf5efff, rim: 0xa996d8, fill: 0xb7d9dc, environment: 1.02 },
  schedora: { key: 0xfff3e9, rim: 0xc595d2, fill: 0xa8d7cd, environment: 1.04 },
  'arabic-nlp': { key: 0xeeeaff, rim: 0x8d9ee4, fill: 0x9ed8df, environment: 1.08 },
  'smart-meeting-room': { key: 0xfff0df, rim: 0xa99bc7, fill: 0xc8dfdf, environment: 1.02 },
  predictai: { key: 0xeaf1ff, rim: 0x9b8cdb, fill: 0xadd9e6, environment: 1.08 },
  lead: { key: 0xffeefa, rim: 0xc08add, fill: 0xc3d9ee, environment: 1.06 },
};

/* Studio reflection map made procedurally; no network images. */
function environment(renderer) {
  const studio = new T.Scene();
  studio.background = new T.Color(0x141219);
  function panel(w,h,x,y,z,color,energy) {
    const p = new T.Mesh(new T.PlaneGeometry(w,h),
      new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(energy), side: T.DoubleSide }));
    p.position.set(x,y,z); p.lookAt(0,0,0); studio.add(p);
  }
  panel(2.2,6,-4,2,4,0xfff7f3,3.2);
  panel(1.1,5,4,1.5,-1,0xbfa4ef,2.8);
  panel(5,1.4,0,5,-2,0xf1ebff,2.0);
  panel(3,3,-2,0,-5,0x9d6ecb,1.4);
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio,.035,.1,25,{ size: 128 });
  pmrem.dispose();
  studio.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  return env;
}
function shadowTexture() {
  const size = 256;
  const center = size / 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(center, center, 8, center, center, center - 4);
  g.addColorStop(0, 'rgba(46,19,65,.45)');
  g.addColorStop(0.55, 'rgba(46,19,65,.17)');
  g.addColorStop(1, 'rgba(46,19,65,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return new T.CanvasTexture(cv);
}
let shadow;
const shadowViewport = { value: new T.Vector2() };
function shadowMaterial() {
  const material = new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.36 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.shadowViewport = shadowViewport;
    shader.fragmentShader = `uniform vec2 shadowViewport;\n${shader.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       // Feather every viewport edge because the perspective camera can crop the shadow quad.
       float edgeX = min(gl_FragCoord.x, shadowViewport.x - gl_FragCoord.x);
       float edgeY = min(gl_FragCoord.y, shadowViewport.y - gl_FragCoord.y);
       float edge = min(edgeX, edgeY);
       float edgeScale = min(shadowViewport.x, shadowViewport.y);
       float featherStart = edgeScale * 0.035;
       float feather = edgeScale * 0.16;
       diffuseColor.a *= smoothstep(featherStart, featherStart + feather, edge);`,
    );
  };
  return material;
}
function build(rec) {
  const scene = new T.Scene();
  const look = studioLooks[rec.id] ?? studioLooks.hero;
  scene.environment = state.env.texture;
  scene.environmentIntensity = look.environment;
  const hemi = new T.HemisphereLight(0xf5e5ff, 0x5e3b73, 0.55);
  scene.add(hemi);
  const key = new T.DirectionalLight(look.key, 1.65);
  key.position.set(-4, 6, 5);
  scene.add(key);
  const rim = new T.DirectionalLight(look.rim, 1.1);
  rim.position.set(4, 3, -4);
  scene.add(rim);
  const fill = new T.DirectionalLight(look.fill, 0.35);
  fill.position.set(3, 1, 6);
  scene.add(fill);
  const stage = group(scene),
    model = group(stage);
  const sh = mesh(
    stage,
    cached('stage-shadow', () => new T.PlaneGeometry(4.2, 4.2)),
    M.shadow,
    0,
    -1.6,
    0,
  );
  sh.rotation.x = -Math.PI / 2;
  const animate = builders[rec.id](model);
  const animatedBounds = new T.Box3().makeEmpty();
  const meshBounds = new Map();
  const fitMeshes = [];
  model.traverse((object) => {
    if (!object.geometry) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    if (!object.geometry.boundingBox) return;
    fitMeshes.push(object);
    meshBounds.set(object, new T.Box3().makeEmpty());
  });
  for (let time = 0; time <= 64; time += 0.5) {
    animate(time);
    model.updateMatrixWorld(true);
    animatedBounds.union(new T.Box3().setFromObject(model));
    for (const object of fitMeshes) {
      meshBounds.get(object).union(
        object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld),
      );
    }
  }
  animate(0);
  model.updateMatrixWorld(true);
  const center = animatedBounds.getCenter(new T.Vector3());
  const size = animatedBounds.getSize(new T.Vector3());
  model.position.sub(center);
  sh.position.y = animatedBounds.min.y - center.y - 0.09;
  const fitPadding = new T.Vector3(
    Math.max(size.x * 0.025, 0.04),
    Math.max(size.y * 0.025, 0.04),
    Math.max(size.z * 0.025, 0.04),
  );
  const offset = center.clone().negate();
  animatedBounds.expandByVector(fitPadding);
  rec.fitBounds = animatedBounds.translate(offset.clone());
  rec.fitBoxes = [...meshBounds.values()]
    .filter((bounds) => !bounds.isEmpty())
    .map((bounds) => bounds.clone().translate(offset).expandByVector(fitPadding));
  const camera = new T.PerspectiveCamera(34, 1, 0.1, 80);
  rec.scene = scene;
  rec.stage = stage;
  rec.camera = camera;
  rec.animate = animate;
  rec.hemi = hemi;
  rec.time = 0;
  rec.lastTick = 0;
}
function createRecord(host) {
  const surface = document.createElement('div');
  surface.className = 'mg-3d-surface';
  surface.setAttribute('aria-hidden', 'true');
  host.append(surface);
  const rec = {
    host,
    id: host.getAttribute('data-mg-3d'),
    surface,
    near: false,
    visible: 0,
    hovered: false,
    needsStill: false,
    failed: false,
    timeout: 0,
    quality: 0,
    badFrames: 0,
    goodFrames: 0,
    px: 0,
    py: 0,
    rx: 0,
    ry: 0,
  };
  const move = (e) => {
    if (!fine.matches || paused() || state.scrolling || e.pointerType === 'touch') return;
    const b = rec.box;
    if (!b?.width || !b.height) return;
    rec.px = clamp(((e.clientX - b.left) / b.width) * 2 - 1, -1, 1);
    rec.py = clamp(((e.clientY - b.top) / b.height) * 2 - 1, -1, 1);
  };
  const enter = (e) => {
    if (!fine.matches || e.pointerType === 'touch') return;
    rec.hovered = true;
    schedule();
  };
  const leave = () => {
    rec.px = rec.py = 0;
    rec.needsStill ||= rec.hovered && ready(rec) && rec.id !== 'hero';
    rec.hovered = false;
    schedule();
  };
  listen(host, 'pointerenter', enter);
  listen(host, 'pointermove', move, { passive: true });
  listen(host, 'pointerleave', leave);
  listen(host, 'pointercancel', leave);
  return rec;
}
const ready = (rec) => rec.host.dataset.mg3dState === 'ready';

function setStatus(rec, status, reason) {
  clearTimeout(rec.timeout);
  rec.timeout = 0;
  if (reason && rec.host.dataset.mg3dState !== status) state.debug?.(status, rec.id, reason);
  rec.host.dataset.mg3dState = status;
}
function fail(rec, reason) {
  rec.failed = true;
  setStatus(rec, 'fallback', reason);
}
function waitForFrame(rec) {
  if (rec.host.dataset.mg3dState !== 'fallback') setStatus(rec, 'loading');
  rec.timeout = setTimeout(() => fail(rec, 'no first WebGL frame within 8 s'), 8000);
}

function parkCanvas() {
  const rec = state.owner;
  if (!rec) return;
  state.owner = null;
  const source = state.renderer.domElement;
  if (!ready(rec)) {
    source.remove();
    return;
  }
  rec.snapshot ??= document.createElement('canvas');
  const snapshot = rec.snapshot;
  const ctx = snapshot.getContext('2d', { alpha: true });
  if (!ctx) {
    source.remove();
    fail(rec, 'could not create a 2D context for the last WebGL frame');
    return;
  }
  if (snapshot.width !== source.width) snapshot.width = source.width;
  if (snapshot.height !== source.height) snapshot.height = source.height;
  try {
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(source, 0, 0);
    source.replaceWith(snapshot);
  } catch (error) {
    source.remove();
    fail(rec, `could not preserve the last WebGL frame: ${error.message}`);
    console.warn('[MG 3D] snapshot fallback:', rec.id, error);
  }
}

function draw(rec, now, animate) {
  const r = state.renderer;
  if (state.owner !== rec) parkCanvas();
  const mobile = coarse.matches;
  const dpr = (mobile ? MOBILE_DPR_CAPS : DESKTOP_DPR_CAPS)[rec.quality];
  const pixels = (mobile ? MOBILE_PIXEL_CAPS : DESKTOP_PIXEL_CAPS)[rec.quality];
  const { width, height } = rec.box;
  const scale = Math.min(dpr, devicePixelRatio || 1, W / width, H / height,
    Math.sqrt(pixels / (width * height)));
  const w = Math.max(2, Math.round(width * scale));
  const h = Math.max(2, Math.round(height * scale));
  if (r.domElement.width !== w || r.domElement.height !== h) {
    r.setSize(w, h, false);
    r.setScissor(0, 0, w, h);
  }
  const dt = rec.lastTick ? Math.min(0.2, (now - rec.lastTick) / 1000) : 0;
  rec.lastTick = animate ? now : 0;
  if (animate) {
    rec.time += dt;
    rec.rx += (rec.py * 0.12 - rec.rx) * 0.1;
    rec.ry += (rec.px * 0.19 - rec.ry) * 0.1;
  } else {
    rec.rx = rec.ry = 0;
  }
  rec.animate(rec.time);
  rec.stage.rotation.x = rec.rx;
  rec.stage.rotation.y = rec.ry;
  const camera = rec.camera;
  const mobileProfile = MOBILE_CAMERA_PROFILES[rec.id];
  const targetFov = mobile ? mobileProfile.fov : 34;
  if (camera.aspect !== w / h || camera.fov !== targetFov || !rec.framed) {
    camera.aspect = w / h;
    camera.fov = targetFov;
    const halfV = T.MathUtils.degToRad(camera.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
    const meetingRoom = rec.id === 'smart-meeting-room';
    const viewDirection = new T.Vector3(meetingRoom ? 0.27 : 0.13, meetingRoom ? 0.42 : 0.18, 1).normalize();
    const viewRight = new T.Vector3(0, 1, 0).cross(viewDirection).normalize();
    const viewUp = viewDirection.clone().cross(viewRight).normalize();
    const tiltX = [-0.12, -0.09, -0.06, -0.03, 0, 0.03, 0.06, 0.09, 0.12];
    const tiltY = [-0.19, -0.152, -0.114, -0.076, -0.038, 0, 0.038, 0.076, 0.114, 0.152, 0.19];
    const fitBounds = mobile && rec.fitBoxes?.length ? rec.fitBoxes : [rec.fitBounds];
    const corners = [];
    for (const bounds of fitBounds) {
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) corners.push(new T.Vector3(x, y, z));
        }
      }
    }
    let requiredDistance = 0;
    for (const rx of tiltX) {
      for (const ry of tiltY) {
        const tilt = new T.Euler(rx, ry, 0);
        for (const corner of corners) {
          const point = corner.clone().applyEuler(tilt);
          const depth = point.dot(viewDirection);
          requiredDistance = Math.max(
            requiredDistance,
            depth + Math.abs(point.dot(viewRight)) / Math.tan(halfH),
            depth + Math.abs(point.dot(viewUp)) / Math.tan(halfV),
          );
        }
      }
    }
    let zoom = 1;
    if (mobile) {
      const fitsAtZoom = (candidate) => {
        const distance = (requiredDistance * 1.08) / candidate;
        for (const rx of tiltX) {
          for (const ry of tiltY) {
            const tilt = new T.Euler(rx, ry, 0);
            for (const corner of corners) {
              const point = corner.clone().applyEuler(tilt);
              const depth = distance - point.dot(viewDirection);
              if (depth <= 0 ||
                  Math.abs(point.dot(viewRight)) > depth * Math.tan(halfH) * 0.95 ||
                  Math.abs(point.dot(viewUp)) > depth * Math.tan(halfV) * 0.95) return false;
            }
          }
        }
        return true;
      };
      let low = 1;
      let high = mobileProfile.zoom;
      if (fitsAtZoom(high)) low = high;
      else {
        for (let i = 0; i < 12; i++) {
          const mid = (low + high) / 2;
          if (fitsAtZoom(mid)) low = mid;
          else high = mid;
        }
      }
      zoom = low;
    }
    camera.position.copy(viewDirection).multiplyScalar((requiredDistance * 1.08) / zoom);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    rec.framed = true;
  }
  rec.hemi.intensity = state.light ? 0.8 : 0.55;
  shadowViewport.value.set(w, h);
  r.clear(true, true, true);
  r.render(rec.scene, camera);
  if (r.getContext().isContextLost()) return false;
  if (state.owner !== rec) {
    rec.surface.replaceChildren(r.domElement);
    state.owner = rec;
  }
  rec.needsStill = false;
  if (!ready(rec)) {
    setStatus(rec, 'ready');
    rec.motionAfter = performance.now() + (rec.host.hasAttribute('data-mg-poster-ready') ? 200 : 0);
    if (state.debug) {
      const { calls, triangles } = r.info.render;
      setTimeout(() => {
        const { visibility, opacity, display, zIndex } = getComputedStyle(rec.surface);
        state.debug('frame', rec.id, { calls, triangles, width: w, height: h, visibility, opacity, display, zIndex });
      }, 300);
    }
  }
  return true;
}

const PROJECT_MARGIN = 120;
function refreshViewport() {
  if (state.scrolling || document.hidden) return;
  for (const rec of state.records) {
    if (!rec.near && rec !== state.records[0]) continue;
    const b = rec.host.getBoundingClientRect();
    rec.box = b;
    rec.visible = b.right > 0 && b.left < innerWidth
      ? Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(b.top, 0))
      : 0;
  }
  schedule();
}

function chooseWork() {
  const hero = state.records[0];
  if (!hero.failed && !ready(hero) && hero.box?.width > 2 && hero.box.height > 2) return hero;
  let still, viewport, hovered;
  for (const rec of state.records) {
    if (!rec.near || rec.failed || !rec.box || rec.box.width <= 2 || rec.box.height <= 2) continue;
    if ((!ready(rec) || rec.needsStill && rec.visible) && (!still || rec.visible > still.visible)) still = rec;
    if (!rec.visible) continue;
    if (rec.hovered && fine.matches) hovered ??= rec;
    if (!viewport || rec.visible > viewport.visible ||
        rec.visible === viewport.visible && rec === state.moving) viewport = rec;
  }
  if (still || paused()) return still;
  if (coarse.matches) return viewport;
  return hovered || (hero.visible && !hero.failed ? hero : null);
}

function schedule() {
  if (!state.raf && state.renderer && !state.lost && !state.scrolling && !document.hidden) {
    state.raf = requestAnimationFrame(frame);
  }
}
function invalidate() {
  for (const rec of state.records) rec.needsStill = ready(rec);
  schedule();
}
function setMoving(rec) {
  if (state.moving === rec) return;
  if (state.moving) state.moving.lastTick = 0;
  state.moving = rec;
  state.submittedAt = 0;
  state.slowRaf = false;
}
function noteCost(rec, cost, fpsLimits) {
  const budget = 1000 / fpsLimits[rec.quality];
  if (cost > Math.min(50, budget * 0.65) || state.slowRaf) {
    rec.goodFrames = 0;
    if (++rec.badFrames >= 8) {
      rec.quality = Math.min(rec.quality + 1, fpsLimits.length - 1);
      rec.badFrames = 0;
    }
    return;
  }
  rec.badFrames = Math.max(0, rec.badFrames - 1);
  if (!rec.quality) return;
  const fasterBudget = 1000 / fpsLimits[rec.quality - 1];
  rec.goodFrames = cost < fasterBudget * 0.45 ? rec.goodFrames + 1 : 0;
  if (rec.goodFrames >= 72) {
    rec.quality--;
    rec.goodFrames = rec.badFrames = 0;
  }
}

function frame(now) {
  state.raf = 0;
  if (state.lost || state.scrolling || document.hidden) return;
  const rec = chooseWork();
  if (!rec) {
    setMoving(null);
    return;
  }
  const fpsLimits = coarse.matches ? MOBILE_FPS : DESKTOP_FPS;
  const interval = 1000 / fpsLimits[rec.quality];
  const animate = ready(rec) && !rec.needsStill && !paused();
  setMoving(animate ? rec : null);
  if (animate && state.submittedAt) {
    // Sample the callback immediately after a draw, excluding waits at the FPS cap.
    state.slowRaf = now - state.submittedAt > interval + 18;
    state.submittedAt = 0;
  }
  if (now - state.last < interval || animate && now < rec.motionAfter) {
    schedule();
    return;
  }
  if (!ready(rec) && !rec.timeout) {
    waitForFrame(rec);
    schedule();
    return;
  }
  if (!state.env) {
    try {
      if (!M) {
        M = materials();
        shadow = shadowTexture();
        M.shadow = shadowMaterial();
      }
      state.env = environment(state.renderer);
      for (const record of state.records) if (record.scene) record.scene.environment = state.env.texture;
    } catch (error) {
      dispose(`could not generate studio reflections: ${error.message}`);
      console.warn('[MG 3D] studio fallback:', error);
    }
    // Give the browser a paint opportunity after generating the reflection map.
    schedule();
    return;
  }
  try {
    if (!rec.scene) {
      build(rec);
      // Keep geometry construction separate from first-draw shader and buffer work.
      schedule();
      return;
    }
    state.last = now;
    const start = performance.now();
    if (!draw(rec, now, animate)) return;
    // First-frame shader compilation is excluded from sustained frame cost.
    if (animate) {
      noteCost(rec, performance.now() - start, fpsLimits);
      state.submittedAt = now;
    }
    state.slowRaf = false;
  } catch (error) {
    fail(rec, `scene initialization or render failed: ${error.message}`);
    console.warn('[MG 3D] scene fallback:', rec.id, error);
  }
  schedule();
}

function listen(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  state.teardown.push(() => target.removeEventListener(type, fn, opts));
}
function stop() {
  if (state.raf) cancelAnimationFrame(state.raf);
  state.raf = 0;
  state.last = 0;
  setMoving(null);
}
function dispose(reason) {
  stop();
  clearTimeout(state.scrollTimer);
  state.teardown.splice(0).forEach((fn) => fn());
  const geometries = new Set(geoCache.values()),
    mats = new Set(Object.values(M || {})),
    textures = new Set(shadow ? [shadow] : []);
  for (const r of state.records) {
    setStatus(r, 'fallback', reason);
    r.surface.remove();
    r.scene?.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          mats.add(m);
          if (m.map) textures.add(m.map);
        }
      }
    });
  }
  geometries.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
  geoCache.clear();
  state.env?.dispose();
  state.env = null;
  state.renderer?.dispose();
  state.renderer?.forceContextLoss();
  state.renderer = null;
  state.records = [];
  state.owner = null;
  M = shadow = null;
}
function init(source, context) {
  const renderer = new T.WebGLRenderer({
    canvas: source,
    context,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  state.renderer = renderer;
  state.light = lightTheme();
  renderer.setPixelRatio(1);
  renderer.setSize(1, 1, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  renderer.setScissorTest(true);
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error(
      gl.getProgramInfoLog(program) ||
        gl.getShaderInfoLog(vertex) ||
        gl.getShaderInfoLog(fragment) ||
        'Shader compilation failed',
    );
  };
  state.records = HOSTS.map(createRecord);
  const records = new Map(state.records.map((rec) => [rec.host, rec]));
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const rec = records.get(entry.target);
      rec.near = entry.isIntersecting;
      if (!rec.near) {
        rec.needsStill ||= rec.hovered && ready(rec) && rec.id !== 'hero';
        rec.hovered = false;
        rec.visible = 0;
        rec.px = rec.py = 0;
        if (rec.id !== 'hero' && rec.host.dataset.mg3dState === 'loading') setStatus(rec, 'idle');
      }
    }
    refreshViewport();
  }, { rootMargin: `${PROJECT_MARGIN}px 0px` });
  state.records.forEach((r) => io.observe(r.host));
  state.teardown.push(() => io.disconnect());
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const rec = records.get(entry.target);
        if (ready(rec)) rec.needsStill = true;
      }
      refreshViewport();
    });
    state.records.forEach((r) => ro.observe(r.host));
    state.teardown.push(() => ro.disconnect());
  }
  let wasPaused = paused();
  const mo = new MutationObserver(() => {
    const light = lightTheme();
    const pause = paused();
    if (light === state.light && pause === wasPaused) return;
    if (pause !== wasPaused) stop();
    state.light = light;
    wasPaused = pause;
    invalidate();
  });
  mo.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  state.teardown.push(() => mo.disconnect());
  listen(reduced, 'change', () => {
    stop();
    invalidate();
  });
  const updateLayout = () => {
    stop();
    for (const rec of state.records) {
      rec.hovered = false;
      rec.px = rec.py = 0;
      rec.framed = false;
    }
    invalidate();
  };
  listen(coarse, 'change', updateLayout);
  listen(fine, 'change', updateLayout);
  listen(window, 'resize', refreshViewport, { passive: true });
  listen(window, 'scroll', () => {
    if (!state.scrolling) stop();
    state.scrolling = true;
    clearTimeout(state.scrollTimer);
    state.scrollTimer = setTimeout(() => {
      state.scrolling = false;
      refreshViewport();
    }, 200);
  }, { passive: true });
  listen(document, 'visibilitychange', () => {
    if (document.hidden) stop();
    else refreshViewport();
  });
  listen(source, 'webglcontextlost', (e) => {
    e.preventDefault();
    state.lost = true;
    stop();
    for (const rec of state.records) setStatus(rec, 'fallback', 'WebGL context lost');
  });
  // Three.js restores the context. Rebuild GPU-only reflections in the next render slot.
  listen(source, 'webglcontextrestored', () => {
    state.env?.dispose();
    state.env = null;
    renderer.setScissor(0, 0, source.width, source.height);
    renderer.setScissorTest(true);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    state.lost = false;
    refreshViewport();
  });
  listen(window, 'pagehide', (e) => {
    if (e.persisted) stop();
    else dispose();
  });
  listen(window, 'pageshow', refreshViewport);
  waitForFrame(state.records[0]);
  refreshViewport();
}
export function start(source, context, debug) {
  state.debug = debug;
  try {
    init(source, context);
  } catch (err) {
    if (state.renderer) dispose();
    else context.getExtension('WEBGL_lose_context')?.loseContext();
    throw err;
  }
}
