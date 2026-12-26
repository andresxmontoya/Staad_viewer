/* Visor STAAD: ventanas, selección y despliegue. Usa window.parseStaad (staad-parser.js) y three.js.
   Las coordenadas de dibujo tienen siempre Z vertical; `ax` traduce a los ejes globales de STAAD. */
{
const $ = s => document.querySelector(s), el = (t, h, c) => { const e = document.createElement(t); if (h != null) e.innerHTML = h; if (c) e.className = c; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(...a), unit: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const nf = (v, d = 3) => { const a = Math.abs(v); return (a >= 1e10 || (a && a < 10 ** -d)) ? v.toExponential(3) : v.toLocaleString('en-US', { maximumFractionDigits: a >= 1e5 ? 0 : a >= 1000 ? 1 : d }); };
const fi = n => n.toLocaleString('en-US');
const xl = v => String(v).replace('.', (1.1).toLocaleString()[1]); /* decimal del equipo, para que Excel lea la tabla */
const calm = matchMedia('(prefers-reduced-motion:reduce)'), narrow = () => innerWidth <= 860;
const store = { get: k => { try { return localStorage.getItem('visor.' + k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem('visor.' + k, v); } catch (_) { } } };

/* ---------- Unidades ---------- */
const UN = [['tonf · m', 9.80665, 1, 'tonf', 'm'], ['kN · m', 1, 1, 'kN', 'm'], ['kgf · cm', .00980665, .01, 'kgf', 'cm'], ['N · mm', .001, .001, 'N', 'mm'], ['kip · ft', 4.4482216, .3048, 'kip', 'ft'], ['kip · in', 4.4482216, .0254, 'kip', 'in']];
let U = UN[0];
const L_ = (v, d) => nf(v / U[2], d) + ' ' + U[4], F_ = (v, d) => nf(v / U[1], d) + ' ' + U[3], q_ = (v, f, l, d) => nf(v / U[1] ** f / U[2] ** l, d);
const FLu = (f, l) => { const p = (u, e) => e === 1 ? u : u + (e === 2 ? '²' : '³'); const a = []; if (f) a.push(U[3]); if (l > 0) a.push(p(U[4], l)); return a.join('·') + (l < 0 ? '/' + p(U[4], -l) : ''); };
const Q_ = (v, f, l, d) => q_(v, f, l, d) + ' ' + FLu(f, l);

/* ---------- Estado ---------- */
let shot = 0; const dpr = () => shot || devicePixelRatio || 1; /* `shot`: escala al exportar */
let M = null, ax, N, F, S, sel, hid, prev = null, fileText = '', fileName = '', color = {}, facts = {};
const KIND = ['n', 'f', 's'], NAME = { n: ['joint', 'joints'], f: ['member', 'members'], s: ['plate', 'plates'] };
const O = { ext: false, fill: true, shrink: false, nodes: true, sup: true, axes: false, rel: true, ln: false, lf: false, ls: false, lsec: false, loads: true, vals: true, sapY: true, by: 'sec', fr: true, sh: true, persp: false, minus: false };
const O0 = { ...O };
let pre = null; /* objetos señalados desde el explorador */
let tool = 'sel', cs = '', nP = 2, panes = [], act = 0, lim = [[null, null], [null, null], [null, null]], big = -1;
const css = n => getComputedStyle(probe[n]).color, probe = {};
for (const n of ['pane', 'zone', 'edge', 'ink', 'dim', 'act', 'sel', 'mesh', 'load', 'sup', 'pos', 'neg']) { probe[n] = el('i'); probe[n].style.cssText = `display:none;color:var(--${n})`; document.body.append(probe[n]); }
let C = {}; const readC = () => { for (const n in probe) C[n] = css(n); const d = isDark(); PAL = d ? PD : PL; };
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };
const PL = ['#1240e0', '#c25a00', '#00806a', '#7a3fd0', '#8a6d00', '#0085b8', '#a03a5a', '#4d7a16', '#5a5f78', '#b04ac0'], PD = ['#7f9bff', '#ff9d4a', '#36cfae', '#bb90ff', '#dcc04a', '#53c6f2', '#f08aa6', '#9fd05a', '#aab1cc', '#e08af0'];
let PAL = PL;
const rgb = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

/* ---------- Modelo ---------- */
function loadText(text, name, keep) {
  let m; try { m = parseStaad(text); } catch (e) { return fail('Could not read the file: ' + e.message); }
  if (!m.nodes.size) return fail('The file has no STAAD joint coordinates (JOINT COORDINATES).');
  M = m; an = null; ENV.txt = ''; RV.on = ''; resBar(); fileText = text; fileName = name; pre = null; rows = []; document.body.classList.remove('empty'); document.title = name + ' · STAAD Viewer';
  ax = M.zUp ? { n: ['X', 'Y', 'Z'], to: p => p, from: p => p, sg: [1, 1, 1], ix: [0, 1, 2] } : { n: ['X', 'Z', 'Y'], to: p => [p[0], -p[2], p[1]], from: p => [p[0], p[2], -p[1]], sg: [1, -1, 1], ix: [0, 2, 1] };
  N = [...M.nodes].map(([id, p]) => ({ id, p: ax.to(p) })); const ni = new Map(N.map((n, i) => [n.id, i]));
  F = [...M.members].map(([id, m]) => ({ id, a: ni.get(m.a), b: ni.get(m.b), m, sec: M.sections.get(m.sec), mat: M.materials.get(m.mat.toUpperCase()) }));
  S = [...M.plates].map(([id, m]) => ({ id, n: m.n.map(x => ni.get(x)), m, mat: M.materials.get(m.mat.toUpperCase()), sec: m.th ? `Plate t=${+m.th.toFixed(3)} m` : 'Plate without thickness' }));
  const inv = {}; inv.n = ni; inv.f = new Map(F.map((f, i) => [f.id, i])); inv.s = new Map(S.map((f, i) => [f.id, i])); M.ix = inv;
  F.forEach(f => { const a = N[f.a].p, b = N[f.b].p; f.L = V.len(V.sub(b, a)); f.c = V.mul(V.add(a, b), .5); f.grp = []; });
  S.forEach(s => { const p = s.n.map(i => N[i].p); s.c = V.mul(p.reduce((a, b) => V.add(a, b)), 1 / p.length); s.v = p.length > 3 ? V.cross(V.sub(p[2], p[0]), V.sub(p[3], p[1])) : V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])); s.A = V.len(s.v) / 2; s.v = V.unit(s.v); s.grp = []; });
  const gs = [...M.groups].sort((a, b) => a[1].M.size + a[1].E.size - b[1].M.size - b[1].E.size);
  gs.forEach(([k, g]) => { g.M.forEach(id => inv.f.has(id) && F[inv.f.get(id)].grp.push(k)); g.E.forEach(id => inv.s.has(id) && S[inv.s.get(id)].grp.push(k)); });
  sel = { n: new Uint8Array(N.length), f: new Uint8Array(F.length), s: new Uint8Array(S.length) }; hid = { n: new Uint8Array(N.length), f: new Uint8Array(F.length), s: new Uint8Array(S.length) }; prev = null;
  lim = [[null, null], [null, null], [null, null]]; M.pl = planes();
  const u = UN.findIndex(u => Math.abs(u[1] / M.unit[0] - 1) < .001 && Math.abs(u[2] / M.unit[1] - 1) < .001); if (!keep) { U = UN[u < 0 ? 1 : u]; $('#units').value = UN.indexOf(U); }
  const mx = N.length ? N[0].p.map((_, k) => [N.reduce((m, n) => Math.min(m, n.p[k]), 1e99), N.reduce((m, n) => Math.max(m, n.p[k]), -1e99)]) : 0; M.box = mx; const szs = [...F.map(f => f.L), ...S.map(s => Math.sqrt(s.A))].sort((a, b) => a - b); M.sz = szs[szs.length >> 2] || 1; M.R = V.len(mx.map(a => a[1] - a[0])) / 2 || 1;
  cs = ''; $('#case').innerHTML = '<option value="">No loads</option>' + (M.loads.length ? '<optgroup label="Envelope"><option value="E">Envelope</option>' + GOV.map(([k, t]) => `<option value="E${k}">${t}, concurrent values</option>`).join('') + '</optgroup>' : '') + '<optgroup label="Load cases">' + M.loads.map(l => `<option value="${esc(l.id)}">${esc(l.id + ' ' + l.title)}</option>`).join('') + '</optgroup>' + (M.combos.length ? '<optgroup label="Combinations">' + M.combos.map(l => `<option value="C${esc(l.id)}">${esc(l.id + ' ' + l.title)}</option>`).join('') + '</optgroup>' : '');
  $('#fname').textContent = name; $('#wait').hidden = true; colors(); closeInfo(); layout(true); side(); status(); selBar();
}

/* Planos de cada dirección que contienen barras o placas completas */
function planes() {
  return [0, 1, 2].map(k => {
    const m = new Map(), put = (v, w) => { const q = Math.round(v * 1000) / 1000 || 0; m.set(q, (m.get(q) || 0) + w); };
    F.forEach(f => { const a = N[f.a].p, b = N[f.b].p; if (Math.abs(a[k] - b[k]) < .002) put(a[k], Math.abs(a[2] - b[2]) < f.L * .9 ? 1000 : 1); else if (k === 2 && orient(f) === 'Vertical members') { put(a[2], 1); put(b[2], 1); } });
    S.forEach(s => { if (s.n.every(i => Math.abs(N[i].p[k] - s.c[k]) < .002)) put(s.c[k], 1000); });
    if (!m.size) N.forEach(n => put(n.p[k], 1));
    const list = [...m.keys()].sort((a, b) => a - b); let best = list[0]; m.forEach((w, v) => { if (w > m.get(best)) best = v; });
    return { list, best };
  });
}

/* Colores por categoría */
const catF = f => O.by === 'sec' ? f.m.sec || 'No section' : O.by === 'mat' ? f.m.mat || 'No material' : O.by === 'grp' ? f.grp[0] || 'No group' : O.by === 'type' ? orient(f) : 'Members';
const catS = s => O.by === 'sec' ? s.sec : O.by === 'mat' ? s.m.mat || 'No material' : O.by === 'grp' ? s.grp[0] || 'No group' : 'Plates';
const orient = f => { const d = Math.abs(N[f.a].p[2] - N[f.b].p[2]) / (f.L || 1); return d > .95 ? 'Vertical members' : d < .26 ? 'Horizontal members' : 'Inclined members'; };
function colors() { readC(); color = {}; let i = 0; const put = k => { if (!(k in color)) color[k] = PAL[i++ % PAL.length]; }; F.forEach(f => put(catF(f))); S.forEach(s => put(catS(s))); }

/* Ejes locales. lit=true: convención literal de STAAD; si no, la orientación de dibujo elegida. */
function axes(f, lit) {
  const x = V.unit(V.sub(N[f.b].p, N[f.a].p)), vert = Math.hypot(x[0], x[1]) < 1e-3; let y, z;
  if (M.zUp && (lit || !O.sapY)) { if (vert) y = [0, 1, 0]; else y = V.unit(V.cross([0, 0, 1], x)); z = V.cross(x, y); }
  else if (M.zUp && vert) { y = [1, 0, 0]; z = V.cross(x, y); }
  else { z = vert ? [0, -1, 0] : V.unit(V.cross(x, [0, 0, 1])); y = V.cross(z, x); }
  const b = f.m.beta * Math.PI / 180; if (b) { const c = Math.cos(b), s = Math.sin(b), y2 = V.add(V.mul(y, c), z, s); z = V.add(V.mul(z, c), y, -s); y = y2; }
  return [x, y, z];
}
const gdir = s => { const k = 'XYZ'.indexOf(s), e = [0, 0, 0]; e[k] = 1; return ax.to(e); };

/* ---------- WebGL ---------- */
const canvas = $('#gl'); let R;
try { R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false }); R.setScissorTest(true); } catch (e) { R = null; }
const fat = new THREE.ShaderMaterial({
  vertexColors: true, uniforms: { vp: { value: new THREE.Vector2(1, 1) }, bias: { value: .0004 } }, side: THREE.DoubleSide,
  vertexShader: `attribute vec3 q;attribute vec4 k;uniform vec2 vp;uniform float bias;varying vec3 c;varying float u;varying float w;varying float d;
  void main(){vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.),b=projectionMatrix*modelViewMatrix*vec4(q,1.);
  if(projectionMatrix[2][3]!=0.){float n=.01;if(a.w<n&&b.w>n)a=mix(a,b,(n-a.w)/(b.w-a.w));else if(b.w<n&&a.w>n)b=mix(b,a,(n-b.w)/(a.w-b.w));}
  vec2 A=a.xy/a.w*vp*.5,B=b.xy/b.w*vp*.5,t=B-A;float l=length(t);t=l>1e-4?t/l:vec2(1.,0.);vec2 nn=vec2(-t.y,t.x);
  vec4 p=k.y<.5?a:b;p.xy+=(nn*k.x*k.z*.5)/vp*2.*p.w;p.z-=bias*p.w*(1.+k.w);c=color;w=p.w;u=(k.y<.5?0.:l)*p.w;d=k.w;gl_Position=p;}`,
  fragmentShader: `varying vec3 c;varying float u;varying float w;varying float d;void main(){if(d>.5&&mod(u/w,11.)>8.)discard;gl_FragColor=vec4(c,1.);}`
});
const mFill = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .3, depthWrite: false });
const mSolid = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const mPts = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true });

function fatGeo(list) { /* [a,b,rgb,ancho,punteada] */
  const n = list.length, p = new Float32Array(n * 12), q = new Float32Array(n * 12), k = new Float32Array(n * 16), c = new Float32Array(n * 12), ix = new Uint32Array(n * 6);
  list.forEach(([a, b, col, w, d], i) => {
    for (let j = 0; j < 4; j++) { p.set(a, (i * 4 + j) * 3); q.set(b, (i * 4 + j) * 3); c.set(col, (i * 4 + j) * 3); k.set([j % 2 ? 1 : -1, j > 1 ? 1 : 0, w, d ? 1 : 0], (i * 4 + j) * 4); }
    ix.set([0, 1, 2, 2, 1, 3].map(x => x + i * 4), i * 6);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 4)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}

/* ---------- Ventanas ---------- */
const VT = () => { return [['3d', '3D'], ['p2', 'Plan ' + pn(2)], ['p1', 'Elevation ' + pn(1)], ['p0', 'Elevation ' + pn(0)]]; };
const pn = k => (ax ? ax.n : ['X', 'Y', 'Z']).filter((_, i) => i !== k).sort().join('');
class Pane {
  constructor(type) {
    this.type = type; this.at = null; this.cam = { t: [0, 0, 0], az: -55, el: 25, s: 1 };
    const d = this.d = el('div', '', 'pane'), b = this.bar = el('div', '', 'bar'), v = this.v = el('div', '', 'view');
    this.c = el('canvas'); v.append(this.c); d.append(b, v); this.x = this.c.getContext('2d'); this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c0dc, .95)); this.sun = new THREE.DirectionalLight(0xffffff, .35); this.scene.add(this.sun, this.sun.target);
    this.root = new THREE.Group(); this.scene.add(this.root); this.o = new THREE.OrthographicCamera(); this.pc = new THREE.PerspectiveCamera(35, 1, .1, 1e4);
    d.addEventListener('pointerdown', () => setAct(panes.indexOf(this)), true); bind(this);
  }
  get gap() { return M.sz / this.cam.s; }
  get k() { return this.type === '3d' ? -1 : +this.type[1]; }
  set(type, at) { this.land(); const c0 = { ...this.cam }; this.type = type; const k = this.k; if (k >= 0) { this.at = at === undefined ? (k === 2 ? M.pl[k].best : null) : at; Object.assign(this.cam, k === 2 ? { az: -90, el: 90 } : k === 1 ? { az: -90, el: 0 } : { az: 0, el: 0 }); } else { this.at = null; Object.assign(this.cam, { az: -55, el: 25 }); } this.head(); this.build(); this.fit(false, c0); syncTools(); }
  head() {
    const k = this.k, list = k >= 0 ? M.pl[k].list : [], sg = k >= 0 ? ax.sg[k] : 1;
    this.bar.innerHTML = `<select aria-label="View type">${VT().map(([v, n]) => `<option value="${v}" ${v === this.type ? 'selected' : ''}>${n}</option>`).join('')}</select>` + (k >= 0 ? `<select class="pl" aria-label="Plane">${`<option value="">All (projection)</option>` + list.map(v => `<option value="${v}" ${v === this.at ? 'selected' : ''}>${ax.n[k]} = ${L_(v * sg)}</option>`).join('')}</select><button data-s="-1" data-tip="Previous plane" aria-label="Previous plane"><svg viewBox="0 0 16 16"><path d="M3 6l5 5 5-5"/></svg></button><button data-s="1" data-tip="Next plane" aria-label="Next plane"><svg viewBox="0 0 16 16"><path d="M3 10l5-5 5 5"/></svg></button>` : '') +
      `<span class="cnt"></span><button data-s="max" data-tip="Maximize or restore the view" aria-label="Maximize or restore the view"><svg viewBox="0 0 16 16"><path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3"/></svg></button>`;
    const [a, b] = this.bar.querySelectorAll('select'); a.onchange = () => this.set(a.value); if (b) b.onchange = () => { this.at = b.value === '' ? null : +b.value; this.build(); draw(); };
    this.bar.querySelectorAll('button').forEach(x => x.onclick = () => { if (x.dataset.s === 'max') { big = big >= 0 ? -1 : panes.indexOf(this); layout(); } else this.step(+x.dataset.s); });
  }
  step(d) { const k = this.k; if (k < 0) return toast('Activate a plan or elevation view to change planes.'); const l = M.pl[k].list, i = l.indexOf(this.at); this.at = i < 0 ? l[d > 0 ? 0 : l.length - 1] : l[Math.max(0, Math.min(l.length - 1, i + d))]; this.head(); this.build(); draw(); }
  size() { this.w = this.v.clientWidth; this.h = this.v.clientHeight; const r = dpr(); this.c.width = this.w * r; this.c.height = this.h * r; }
  basis() { const a = this.cam.az * Math.PI / 180, e = this.cam.el * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e); return { d: [ce * ca, ce * sa, se], r: [-sa, ca, 0], u: [-se * ca, -se * sa, ce] }; }
  /* cam.s = metros por píxel en el objetivo */
  camera() {
    const { d, r, u } = this.basis(), s = this.cam.s, persp = O.persp && this.k < 0; let c, D;
    if (persp) { c = this.pc; D = this.h / 2 * s / Math.tan(17.5 * Math.PI / 180); c.aspect = this.w / this.h; c.near = Math.max(D * .01, D - M.R * 4); c.far = D + M.R * 4; }
    else { c = this.o; D = M.R * 4 + this.h * s; c.left = -this.w / 2 * s; c.right = -c.left; c.top = this.h / 2 * s; c.bottom = -c.top; c.near = .001; c.far = D + M.R * 4; }
    const p = V.add(this.cam.t, d, D); c.matrixAutoUpdate = false; c.matrix.makeBasis(new THREE.Vector3(...r), new THREE.Vector3(...u), new THREE.Vector3(...d)).setPosition(...p); c.matrixWorld.copy(c.matrix); c.matrixWorldNeedsUpdate = true; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    this.sun.position.set(...V.add(V.add(d, u, .8), r, -.5)); this.B = { d, r, u, p, persp, D }; return c;
  }
  P(q) { const B = this.B, v = V.sub(q, this.cam.t), a = V.dot(v, B.r), b = V.dot(v, B.u), z = B.D - V.dot(v, B.d); if (B.persp && z < B.D * .01) return [NaN, NaN, z, 1]; const k = (B.persp ? B.D / z : 1) / this.cam.s; return [this.w / 2 + a * k, this.h / 2 - b * k, z, k]; }
  un(x, y) { const B = this.B, s = this.cam.s; return V.add(V.add(this.cam.t, B.r, (x - this.w / 2) * s), B.u, -(y - this.h / 2) * s); }
  /* Movimiento de cámara: `cam` recorre el camino desde c0 hasta su valor actual */
  fly(c0) {
    if (calm.matches || !this.seen || !(c0.s > 0)) { this.seen = 1; return draw(); }
    const to = { ...this.cam }; let da = ((to.az - c0.az) % 360 + 540) % 360 - 180;
    this.anim = { c0, to, da, t0: performance.now() }; Object.assign(this.cam, c0); draw();
  }
  tick() {
    const a = this.anim; if (!a) return; const t = Math.min(1, (performance.now() - a.t0) / 320), e = 1 - (1 - t) ** 3, { c0, to } = a; if (t >= 1) return this.land();
    this.cam.t = V.add(c0.t, V.sub(to.t, c0.t), e); this.cam.s = c0.s * (to.s / c0.s) ** e; this.cam.az = c0.az + a.da * e; this.cam.el = c0.el + (to.el - c0.el) * e; draw();
  }
  land() { if (this.anim) { Object.assign(this.cam, this.anim.to); this.anim = null; } }
  look(d) { this.land(); const c0 = { ...this.cam }, h = Math.hypot(d[0], d[1]); this.cam.el = Math.atan2(d[2], h) * 180 / Math.PI; this.cam.az = h < 1e-6 ? -90 : Math.atan2(d[1], d[0]) * 180 / Math.PI; this.fit(false, c0); }
  fit(only, c0) {
    this.land(); c0 = c0 || { ...this.cam }; this.size(); if (!this.w || !this.h) return; const { d, r, u } = this.basis(); let b = [1e99, -1e99, 1e99, -1e99, 1e99, -1e99], ok = 0;
    const add = i => { const p = N[i].p; ok = 1;[r, u, d].forEach((e, k) => { const v = V.dot(p, e); b[k * 2] = Math.min(b[k * 2], v); b[k * 2 + 1] = Math.max(b[k * 2 + 1], v); }); };
    if (only) { sel.n.forEach((v, i) => v && add(i)); sel.f.forEach((v, i) => v && (add(F[i].a), add(F[i].b))); sel.s.forEach((v, i) => v && S[i].n.forEach(add)); }
    else { this.fv.forEach(i => { add(F[i].a); add(F[i].b); }); this.sv.forEach(i => S[i].n.forEach(add)); if (!ok) this.nv.forEach(add); }
    if (!ok) return; const m = k => (b[k * 2] + b[k * 2 + 1]) / 2; this.cam.t = V.add(V.add(V.mul(r, m(0)), u, m(1)), d, m(2));
    this.cam.s = Math.max((b[1] - b[0]) / Math.max(40, this.w - 90), (b[3] - b[2]) / Math.max(40, this.h - 90), only ? .004 : .0005) * (O.persp && this.k < 0 ? 1.12 : 1); this.fly(c0);
  }
  build() { /* objetos visibles y geometría */
    this.hov = null;
    const k = this.k, on = p => k < 0 || this.at === null || Math.abs(p[k] - this.at) < .003;
    const inL = p => lim.every(([a, b], j) => { const v = p[j] * ax.sg[j]; return (a === null || v >= a - 1e-4) && (b === null || v <= b + 1e-4); });
    const ok = i => on(N[i].p) && inL(N[i].p); this.fv = []; this.sv = []; this.nv = []; const un = new Uint8Array(N.length), nh = M.orphanSet || (M.orphanSet = new Set(M.orphans));
    if (O.fr) F.forEach((f, i) => { if (!hid.f[i] && ok(f.a) && ok(f.b)) { this.fv.push(i); un[f.a] = un[f.b] = 1; } });
    if (O.sh) S.forEach((s, i) => { if (!hid.s[i] && s.n.every(ok)) { this.sv.push(i); s.n.forEach(j => un[j] = 1); } });
    N.forEach((n, i) => { if (!hid.n[i] && ((un[i] || nh.has(n.id) || hid.iso) && ok(i) || (k >= 0 && this.at !== null && ok(i) && O.fr))) this.nv.push(i); });
    this.bar.querySelector('.cnt').textContent = `${fi(this.nv.length)} joints, ${fi(this.fv.length)} members, ${fi(this.sv.length)} plates`;
    if (!R) return; this.root.traverse(o => o.geometry && o.geometry.dispose()); this.root.clear();
    const cs_ = rgb(C.sel), me = rgb(C.mesh), cc = {}; for (const c in color) cc[c] = rgb(color[c]);
    const ln = [], tri = [], tc = [], t3 = (a, b, c, col) => { tri.push(...a, ...b, ...c); tc.push(...col, ...col, ...col); }, edge = new Set();
    this.fv.forEach(i => {
      const f = F[i], s = sel.f[i], col = s ? cs_ : RV.on ? me : cc[catF(f)]; let a = N[f.a].p, b = N[f.b].p; if (O.shrink) { const d = V.sub(b, a); a = V.add(a, d, .1); b = V.add(b, d, -.1); }
      if (O.ext && f.sec) {
        const [, y, z] = axes(f), P = f.sec.poly, at = (o, q) => V.add(V.add(o, y, q[0]), z, q[1]), A = P.map(q => at(a, q)), B = P.map(q => at(b, q)), n = P.length;
        const caps = f.sec.caps || (f.sec.caps = THREE.ShapeUtils.triangulateShape(P.map(q => new THREE.Vector2(...q)), []));
        for (let j = 0; j < n; j++) { const m = (j + 1) % n; t3(A[j], B[j], B[m], col); t3(A[j], B[m], A[m], col); }
        caps.forEach(([p, q, r]) => { t3(A[p], A[q], A[r], col); t3(B[p], B[r], B[q], col); });
        const ec = s ? cs_ : col.map(v => v * .55); for (let j = 0; j < n; j++) { const m = (j + 1) % n; ln.push([A[j], A[m], ec, 1], [B[j], B[m], ec, 1]); if (n <= 12) ln.push([A[j], B[j], ec, 1]); }
      } else ln.push([a, b, col, s ? 4 : 2.2, s]);
    });
    if (k === 2 && this.at !== null && O.fr) F.forEach((f, i) => { /* corte de columnas y pilotes en el nivel */
      if (hid.f[i] || !f.sec || orient(f) !== 'Vertical members') return; const a = N[f.a].p, b = N[f.b].p, z = this.at; if (Math.min(a[2], b[2]) > z + .003 || Math.max(a[2], b[2]) < z - .003 || !inL(a) || !inL(b)) return;
      const c = V.add(a, V.sub(b, a), Math.max(0, Math.min(1, (z - a[2]) / (b[2] - a[2])))), [, y, w] = axes(f), Q = f.sec.poly.map(q => V.add(V.add(c, y, q[0]), w, q[1])), col = sel.f[i] ? cs_ : cc[catF(f)]; Q.forEach((q, j) => ln.push([q, Q[(j + 1) % Q.length], col, 2]));
    });
    this.sv.forEach(i => {
      const p = S[i], s = sel.s[i], col = s ? cs_ : RV.on ? me : cc[catS(p)]; let Q = p.n.map(j => N[j].p); if (O.shrink) Q = Q.map(q => V.add(q, V.sub(p.c, q), .15)); const n = Q.length;
      if (O.ext && p.m.th) { const h = p.m.th / 2, T = Q.map(q => V.add(q, p.v, h)), D = Q.map(q => V.add(q, p.v, -h)); for (let j = 1; j < n - 1; j++) { t3(T[0], T[j], T[j + 1], col); t3(D[0], D[j + 1], D[j], col); } for (let j = 0; j < n; j++) { const m = (j + 1) % n, a = p.n[j], b = p.n[m]; if (O.shrink || (M.ec || edgeCount()).get(a < b ? a * 1e7 + b : b * 1e7 + a) < 2 || hid.any) { t3(T[j], D[j], D[m], col); t3(T[j], D[m], T[m], col); } } if (s) for (let j = 0; j < n; j++) ln.push([T[j], T[(j + 1) % n], cs_, 2]); else for (let j = 0; j < n; j++) ln.push([T[j], T[(j + 1) % n], col.map(v => v * .6), 1], [D[j], D[(j + 1) % n], col.map(v => v * .6), 1]); }
      else { if (O.fill || s) for (let j = 1; j < n - 1; j++) t3(Q[0], Q[j], Q[j + 1], col); for (let j = 0; j < n; j++) { const m = (j + 1) % n; if (s) ln.push([Q[j], Q[m], cs_, 2.4, 1]); else { const a = p.n[j], b = p.n[m], e = a < b ? a * 1e7 + b : b * 1e7 + a; if (O.shrink || !edge.has(e)) { edge.add(e); ln.push([Q[j], Q[m], me, 1]); } } } }
    });
    if (tri.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); if (O.ext) g.computeVertexNormals(); this.root.add(new THREE.Mesh(g, O.ext ? mSolid : mFill)); }
    if (ln.length) { const m = new THREE.Mesh(fatGeo(ln), fat); m.frustumCulled = false; this.root.add(m); }
    if (O.nodes && this.nv.length) { const g = new THREE.BufferGeometry(), p = [], c = [], a = rgb(C.ink); this.nv.forEach(i => { p.push(...N[i].p); c.push(...(sel.n[i] ? cs_ : a)); }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.root.add(new THREE.Points(g, mPts)); }
  }
  over() { /* símbolos y textos en 2D */
    const x = this.x, r = dpr(), w = this.w, h = this.h; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.font = '500 12px Inter,sans-serif'; x.textBaseline = 'middle';
    const pr = this.pr || (this.pr = []); pr.length = N.length; for (let i = 0; i < N.length; i++) pr[i] = null; const at = i => pr[i] || (pr[i] = this.P(N[i].p)); this.at2 = at;
    const vis = p => p[0] > -20 && p[0] < w + 20 && p[1] > -20 && p[1] < h + 20, occ = new Set();
    const text = (s, px, py, col, al, pad = this.pad) => { const tw = x.measureText(s).width; px = al ? px - tw / 2 : px; if (!(px > -tw && px < w && py > 0 && py < h)) return; const a = Math.floor(px / 7), b = Math.floor((px + tw) / 7), c = Math.floor((py - 6) / 7), d = Math.floor((py + 6) / 7); for (let i = a - pad; i <= b + pad; i++) for (let j = c - (pad >> 1); j <= d + (pad >> 1); j++) if (occ.has(i * 9973 + j)) { this.cut = true; return; } for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) occ.add(i * 9973 + j); x.lineWidth = 3; x.strokeStyle = C.pane; x.lineJoin = 'round'; x.strokeText(s, px, py); x.fillStyle = col; x.fillText(s, px, py); };
    if (O.sup) { x.strokeStyle = C.sup; x.fillStyle = C.pane; x.lineWidth = 1.4; const m = Math.min(1, Math.max(.3, this.gap / 26)); x.globalAlpha = m < .6 ? .55 : 1; x.beginPath();
      this.nv.forEach(i => { const s = M.supports.get(N[i].id); if (!s) return; const p = at(i); if (!vis(p)) return; const [a, b] = p; const vz = !s.free.includes(M.zUp ? 'FZ' : 'FY');
        if (s.type === 'Fixed') { x.rect(a - 5, b, 10, 7); } else if (s.type === 'Spring' || s.type === 'Elastic') { if (this.k === 2) x.rect(a - 3 * m, b - 3 * m, 6 * m, 6 * m); else { x.moveTo(a, b); for (let q = 1; q <= 5; q++) x.lineTo(a + (3 + q * 2.4) * m, b + (q % 2 ? -3.5 : 3.5) * m); x.lineTo(a + 18 * m, b); if (vz) { x.moveTo(a, b + .01); x.lineTo(a - 6, b + 10); x.lineTo(a + 6, b + 10); x.lineTo(a, b); } } } else { x.moveTo(a, b); x.lineTo(a - 6, b + 10); x.lineTo(a + 6, b + 10); x.closePath(); if (s.type === 'Partial') { x.moveTo(a - 6, b + 13); x.lineTo(a + 6, b + 13); } } }); x.stroke(); x.globalAlpha = 1; }
    if (O.rel) { x.strokeStyle = C.ink; x.fillStyle = C.pane; x.lineWidth = 1.3; this.fv.forEach(i => { const q = F[i].m.rel; if (!q) return; const a = at(F[i].a), b = at(F[i].b), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(.4, 10 / l); [['START', t], ['END', 1 - t]].forEach(([e, t]) => { if (q[e] || q.BOTH) { x.beginPath(); x.arc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 3.4, 0, 7); x.fill(); x.stroke(); } }); }); }
    const xs = Math.max(1.6, Math.min(5, this.gap * .28)); x.strokeStyle = C.sel; x.lineWidth = xs < 3 ? 1.2 : 2; x.beginPath(); this.nv.forEach(i => { if (sel.n[i]) { const p = at(i); if (vis(p)) { x.moveTo(p[0] - xs, p[1] - xs); x.lineTo(p[0] + xs, p[1] + xs); x.moveTo(p[0] + xs, p[1] - xs); x.lineTo(p[0] - xs, p[1] + xs); } } }); x.stroke();
    /* Los valores principales guardan distancia entre sí; el resto aparece al acercarse */
    this.tags = null; this.cut = false; this.pad = RV.on ? (RV.vals === 'main' ? this.k < 0 ? 6 : 3 : 0) : this.k < 0 ? 3 : 0;
    if (RV.on) { const l = drawRes(this, x, at, vis, text); strip = [`<b>${resName(RV.on)}</b>`, ...(cs ? [esc(caseName())] : []), ...l]; } else if (O.loads && cs) strip = this.loads(x, at, vis, text);
    if (this.cut && this.pad && strip) stripCut = true; this.pad = 0;
    if (O.axes) this.fv.forEach(i => { const f = F[i], c = this.P(f.c); if (!vis(c)) return; axes(f).forEach((d, j) => arrow(x, c, dirPx(this, f.c, d, 24), ['#e0342a', '#12a150', '#2f6bff'][j], 5)); });
    if (O.lf || O.lsec) this.fv.forEach(i => { const f = F[i], c = this.P(f.c); if (vis(c)) text([O.lf && f.id, O.lsec && (f.m.sec || 'no section')].filter(Boolean).join('  '), c[0], c[1] - 9, color[catF(f)], 1); });
    if (O.ln) this.nv.forEach(i => { const p = at(i); if (vis(p)) text(String(N[i].id), p[0] + 6, p[1] - 8, C.ink); });
    if (O.ls || (O.lsec && this.sv.length)) this.sv.forEach(i => { const c = this.P(S[i].c); if (vis(c)) text([O.ls && S[i].id, O.lsec && S[i].sec].filter(Boolean).join('  '), c[0], c[1], C.dim, 1); });
    if (pre) { const on = this.on2 && this.on2.pre === pre && this.on2.fv === this.fv ? this.on2 : (this.on2 = { pre, fv: this.fv, n: new Set(this.nv), f: new Set(this.fv), s: new Set(this.sv) }); KIND.forEach(q => (pre[q] || []).forEach(i => on[q].has(i) && this.glow(x, at, q, i))); }
    if (this.hov && !shot) this.hint(x, at);
    if (!shot) this.cube(x, r);
    const B = this.B, o = [48, h - 48]; [0, 1, 2].forEach(k => { const e = [0, 0, 0]; e[k] = ax.sg[k]; const d = [V.dot(e, B.r) * 24, -V.dot(e, B.u) * 24]; if (Math.hypot(...d) < 3) return; arrow(x, o, d, C.ink, 5); x.fillStyle = C.ink; x.textAlign = 'center'; x.fillText(ax.n[k], o[0] + d[0] * 1.42, o[1] + d[1] * 1.42); x.textAlign = 'left'; });
    if (this.rb) { const [a, b, c, d] = this.rb, win = c >= a || this.rbT === 'zoom'; x.strokeStyle = C.act; x.lineWidth = 1.4; x.setLineDash(win ? [] : [6, 4]); if (this.rbT === 'cut') { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); } else { x.globalAlpha = .1; x.fillStyle = C.act; x.fillRect(a, b, c - a, d - b); x.globalAlpha = 1; x.strokeRect(a, b, c - a, d - b); } x.setLineDash([]); }
  }
  glow(x, at, k, i) { /* contorno del objeto señalado */
    x.strokeStyle = x.fillStyle = C.act; x.lineCap = x.lineJoin = 'round';
    if (k === 'n') { const p = at(i); x.lineWidth = 2; x.beginPath(); x.arc(p[0], p[1], 6, 0, 7); x.stroke(); }
    else { const q = k === 'f' ? [at(F[i].a), at(F[i].b)] : S[i].n.map(at); if (q.some(p => isNaN(p[0]))) return; x.beginPath(); q.forEach((p, j) => j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); if (k === 's') { x.closePath(); x.globalAlpha = .22; x.fill(); x.globalAlpha = 1; x.lineWidth = 2; x.stroke(); } else { x.lineWidth = 9; x.globalAlpha = .3; x.stroke(); x.globalAlpha = 1; x.lineWidth = 2.5; if (!sel.f[i]) x.stroke(); } }
    x.lineCap = 'butt';
  }
  hint(x, at) { /* nombre del objeto bajo el cursor */
    const { o, q } = this.hov; this.glow(x, at, o.k, o.i);
    const rs = resAt(o, q, at), s = rs ? `${NAME[o.k][0][0].toUpperCase() + NAME[o.k][0].slice(1)} ${(o.k === 'n' ? N : F)[o.i].id}, ${rs}` : label(o) + (o.k === 'f' ? ', ' + L_(F[o.i].L, 2) : ''), w = x.measureText(s).width + 16, a = Math.max(4, Math.min(q[0] + 14, this.w - w - 4)), b = q[1] + 44 > this.h ? q[1] - 32 : q[1] + 18;
    x.fillStyle = C.ink; x.beginPath(); x.roundRect ? x.roundRect(a, b, w, 24, 5) : x.rect(a, b, w, 24); x.fill(); x.fillStyle = C.pane; x.fillText(s, a + 8, b + 12.5);
  }
  /* Cubo de vistas: cada cara, arista y esquina lleva a su orientación */
  faces() {
    if (this.k >= 0 || this.w < 240 || this.h < 200) return []; const B = this.B, c = [this.w - 56, 58], z = 24, out = [];
    for (const k of [0, 1, 2]) for (const s of [1, -1]) {
      const n = [0, 0, 0]; n[k] = s; if (V.dot(n, B.d) < .02) continue; const v = k === 2 ? [0, 1, 0] : [0, 0, 1], u = V.cross(v, n);
      out.push({ n, u, v, z, tx: k === 2 ? (s > 0 ? 'TOP' : 'BOT') : (s * ax.sg[k] > 0 ? '+' : '−') + ax.n[k], m: [V.dot(u, B.r), -V.dot(u, B.u), -V.dot(v, B.r), V.dot(v, B.u), c[0] + V.dot(n, B.r) * z, c[1] - V.dot(n, B.u) * z] });
    }
    return out;
  }
  cubeAt(q) {
    if (!M || !this.B) return null;
    for (const f of this.faces()) {
      const [a, b, c, d, e, g] = f.m, D = a * d - b * c, x = q[0] - e, y = q[1] - g; if (Math.abs(D) < .03) continue; const X = (d * x - c * y) / D, Y = (a * y - b * x) / D; if (Math.abs(X) > f.z || Math.abs(Y) > f.z) continue;
      const side = v => Math.abs(v) > f.z * .52 ? Math.sign(v) : 0, i = side(X), j = -side(Y); return { id: f.n.join() + i + j, n: f.n, i, j, d: V.add(V.add(f.n, f.u, i), f.v, j) };
    }
    return null;
  }
  cube(x, r) {
    const h = this.ch, z0 = .52; x.save(); x.textAlign = 'center'; x.lineJoin = 'round';
    this.faces().forEach(f => {
      const { z, m } = f; x.setTransform(...m.slice(0, 4).map(v => v * r), m[4] * r, m[5] * r); x.beginPath(); x.rect(-z, -z, 2 * z, 2 * z); x.fillStyle = C.zone; x.fill();
      if (h) { /* la zona señalada puede tocar varias caras */
        const a = V.dot(h.d, f.u), b = -V.dot(h.d, f.v), span = v => v > .5 ? [z * z0, z] : v < -.5 ? [-z, -z * z0] : [-z * z0, z * z0];
        if (V.dot(h.d, f.n) > .5) { const [p, q] = span(a), [s, t] = span(b); x.fillStyle = C.act; x.globalAlpha = .38; x.fillRect(p, s, q - p, t - s); x.globalAlpha = 1; }
      }
      x.lineWidth = 1.2; x.strokeStyle = C.edge; x.stroke(); x.fillStyle = C.ink; x.font = '600 13px Inter,sans-serif'; x.fillText(f.tx, 0, .5);
    });
    x.restore();
  }
  loads(x, at, vis, text) {
    const its = caseItems(), on = this.on || (this.on = {}); on.n = new Set(this.nv); on.f = new Set(this.fv); on.s = new Set(this.sv);
    const notes = []; let mF = 0, mM = 0, mW = 0, mP = 0; const J = new Map();
    its.forEach(({ i, k }) => { if (i.k === 'joint') i.ids.forEach(id => { const j = J.get(id) || {}; J.set(id, j); for (const d in i.f) j[d] = (j[d] || 0) + i.f[d] * k; }); if (i.k === 'member') { const m = Math.max(...i.v.slice(0, i.nv).map(Math.abs)) * Math.abs(k); if (/UNI|LIN|TRAP/.test(i.q)) mW = Math.max(mW, m); else mF = Math.max(mF, m); } if (i.k === 'plate') mP = Math.max(mP, Math.abs(i.p * k)); });
    J.forEach(j => { for (const d in j) if (d[0] === 'F') mF = Math.max(mF, Math.abs(j[d])); else mM = Math.max(mM, Math.abs(j[d])); });
    const ar = (p3, d3, v, m, lab) => { const p = this.P(p3); if (!vis(p) || !v) return; const L = 14 + 30 * Math.abs(v) / m, q = dirPx(this, p3, V.mul(d3, Math.sign(v)), L); if (Math.hypot(...q) < 4) { x.strokeStyle = C.load; x.lineWidth = 1.5; x.beginPath(); x.arc(p[0], p[1], 5, 0, 7); x.moveTo(p[0] - 3, p[1] - 3); x.lineTo(p[0] + 3, p[1] + 3); x.moveTo(p[0] + 3, p[1] - 3); x.lineTo(p[0] - 3, p[1] + 3); x.stroke(); if (lab && O.vals) text(lab, p[0] + 8, p[1] - 8, C.load); return; } arrow(x, [p[0] - q[0], p[1] - q[1]], q, C.load, 5); if (lab && O.vals) text(lab, p[0] - q[0] + 4, p[1] - q[1] - 6, C.load); };
    J.forEach((j, id) => { const i = M.ix.n.get(id); if (i === undefined || !on.n.has(i)) return; for (const d in j) if (d[0] === 'F') ar(N[i].p, gdir(d[1]), j[d], mF, q_(j[d], 1, 0, 2)); else { const p = at(i); if (vis(p)) { x.strokeStyle = C.load; x.lineWidth = 1.6; x.beginPath(); x.arc(p[0], p[1], 10, -2.4, 1.6); x.stroke(); if (O.vals) text(`${d} ${q_(j[d], 1, 1, 2)}`, p[0] + 12, p[1] + 10, C.load); } } });
    const mdir = (f, d) => { const g = /^(G|P)/.test(d), k = 'XYZ'.indexOf(d.slice(-1)); return g ? gdir(d.slice(-1)) : axes(f, true)[k]; };
    its.forEach(({ i, k }) => {
      if (i.k === 'member') i.ids.forEach(id => {
        const fi_ = M.ix.f.get(id); if (fi_ === undefined || !on.f.has(fi_)) return; const f = F[fi_], A = N[f.a].p, D = V.sub(N[f.b].p, A), d = mdir(f, i.dir), v = i.v.map((q, j) => j < i.nv ? q * k : q), px = Math.hypot(...[0, 1].map(j => at(f.b)[j] - at(f.a)[j]));
        if (i.q === 'CON') return ar(V.add(A, D, (v[1] === undefined ? .5 : v[1] / f.L)), d, v[0], mF, q_(v[0], 1, 0, 2));
        if (i.q === 'CMOM' || i.q === 'UMOM') { const c = this.P(f.c); return O.vals && text(`${i.q} ${i.dir} ${q_(v[0], 1, i.q === 'CMOM' ? 1 : 0, 2)}`, c[0], c[1] + 10, C.load, 1); }
        let a = 0, b = f.L, w = t => v[0]; if (i.q === 'UNI') { if (v[2]) { a = v[1]; b = v[2]; } } else if (i.q === 'TRAP') { if (v[3]) { a = v[2]; b = v[3]; } w = t => v[0] + (v[1] - v[0]) * t; } else w = i.nv === 3 && v[2] ? t => v[2] * (1 - Math.abs(2 * t - 1)) : t => v[0] + ((v[1] || 0) - v[0]) * t;
        const n = Math.max(2, Math.min(12, Math.round(px / 26))); x.strokeStyle = C.load; for (let j = 0; j <= n; j++) { const t = j / n; ar(V.add(A, D, (a + (b - a) * t) / f.L), d, w(t), mW, j === n >> 1 ? q_(w(t), 1, -1, 2) : ''); }
      });
      else if (i.k === 'plate') i.ids.forEach(id => { const q = M.ix.s.get(id); if (q === undefined || !on.s.has(q)) return; ar(S[q].c, /^(G|P)?[XYZ]$/.test(i.dir) && i.dir.length > 1 ? gdir(i.dir.slice(-1)) : S[q].v, i.p * k, mP, q_(i.p * k, 1, -2, 2)); });
      else if (i.k === 'temp') i.ids.forEach(id => { const a = M.ix.f.get(id), b = M.ix.s.get(id), s = `ΔT ${i.v.map(q => nf(q * k)).join(' / ')}`; let c = a !== undefined && on.f.has(a) ? F[a].c : b !== undefined && on.s.has(b) ? S[b].c : null; if (c) { c = this.P(c); if (vis(c)) text(s, c[0], c[1] + 9, C.load, 1); } });
      else if (i.k === 'self') notes.push(`Self weight ${i.dir} × ${nf(i.f * k)}`); else if (i.k === 'text') notes.push((k !== 1 ? nf(k) + ' × ' : '') + i.raw);
    });
    return [`<b>${esc(caseName())}</b>`, mF || mW || mP || mM ? `Values in ${U[3]}, ${U[4]}` : '', ...notes.map(esc)].filter(Boolean);
  }
}
function edgeCount() { const m = new Map(); S.forEach(s => s.n.forEach((a, j) => { const b = s.n[(j + 1) % s.n.length], k = a < b ? a * 1e7 + b : b * 1e7 + a; m.set(k, (m.get(k) || 0) + 1); })); return M.ec = m; }
const dirPx = (p, o, d, L) => { const B = p.B; return [V.dot(d, B.r) * L, -V.dot(d, B.u) * L]; };
function arrow(x, a, d, col, s) { const l = Math.hypot(...d); if (l < 2) return; const u = [d[0] / l, d[1] / l], e = [a[0] + d[0], a[1] + d[1]]; x.strokeStyle = x.fillStyle = col; x.lineWidth = 1.5; x.beginPath(); x.moveTo(...a); x.lineTo(e[0] - u[0] * s, e[1] - u[1] * s); x.stroke(); x.beginPath(); x.moveTo(...e); x.lineTo(e[0] - u[0] * s * 1.6 - u[1] * s * .7, e[1] - u[1] * s * 1.6 + u[0] * s * .7); x.lineTo(e[0] - u[0] * s * 1.6 + u[1] * s * .7, e[1] - u[1] * s * 1.6 - u[0] * s * .7); x.fill(); }
/* Menú Cargas: qué contiene cada caso, y cambio de caso */
const LK = { self: 'Self weight', joint: 'On joints', member: 'On members', plate: 'On plates', temp: 'Temperature' };
const loadKinds = l => [...new Set(l.items.map(i => LK[i.k] || (/^SPECTRUM/i.test(i.raw) ? 'Spectrum' : 'Other')))].join(', ') || 'Empty';
function setCase(v) {
  if (v[0] === 'E' && !CMP[RV.on] && (v !== 'E' || RV.on !== 'reac')) { cs = v; return showRes('M3'); }
  cs = v; if (RV.on) { if (!v) return showRes(''); $('#case').value = v; if (tab === 'vis') pVis(); return showRes(RV.on); } O.loads = true; $('#case').value = v; if (tab === 'vis') pVis(); draw();
  $('#toast').classList.remove('on');
  if (v && !caseItems().some(({ i }) => /^(joint|member|plate|temp)$/.test(i.k))) toast('This case has no loads on joints, members or plates. Its contents are listed above the views.');
}
function stepCase(d) { const s = $('#case'), n = s.options.length; let i = (s.selectedIndex + d + n) % n; while (s.options[i].value[0] === 'E' || (RV.on && !s.options[i].value)) i = (i + d + n) % n; setCase(s.options[i].value); }
function loadMenu() {
  if (!M) return [['open', 'Open a .std file first…']]; if (!M.loads.length && !M.combos.length) return [['', 'The model has no load cases']];
  const on = O.loads ? cs : '', c = on && curCase();
  return [['lc_', 'No loads', , 2, !on], 0, ...M.loads.map(l => ['lc_' + l.id, l.id + ' ' + l.title, loadKinds(l), 2, on === l.id]),
    ...(M.combos.length ? [0, ['lcomb', c && c.combo && !c.env ? `Combination ${c.id} ${c.title}…` : 'Combination…', fi(M.combos.length), 2, !!(c && c.combo && !c.env)]] : []),
    0, ['lnext', 'Next case', '.'], ['lprev', 'Previous case', ','], 0, ['vals', 'Show values', , 1]];
}
function dlgCombos() {
  const d = $('#dlg'); d.onclose = null; d.innerHTML = '<h2>Choose combination</h2><form class="f" method="dialog"><label for="cq">Search by number or name</label><input type="text" id="cq" autocomplete="off"><div id="cl"></div><div class="btns"><button class="btn" type="button" id="cx">Close</button></div></form>';
  const name = id => (M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id) || {}).title || id;
  const list = () => { const q = $('#cq').value.trim().toUpperCase(), r = M.combos.filter(c => (c.id + ' ' + c.title).toUpperCase().includes(q)); $('#cl').innerHTML = r.slice(0, 100).map(c => `<button type="button" class="row${'C' + c.id === cs ? ' on' : ''}" data-c="C${esc(c.id)}"><span>${esc(c.id + ' ' + c.title)}<br><small>${esc(c.items.map(([id, f]) => `${nf(f)} ${name(id)}`).join(' + ').replace(/\+ -/g, '− '))}</small></span></button>`).join('') + (r.length > 100 ? `<p>${fi(r.length - 100)} more. Type part of the number or name.</p>` : r.length ? '' : '<p>No matching combination.</p>'); };
  const pick = v => { d.close(); setCase(v); };
  $('#cq').oninput = list; $('#cl').onclick = e => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c); }; $('#cx').onclick = () => d.close();
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const b = $('#cl [data-c]'); if (b) pick(b.dataset.c); };
  list(); d.showModal(); $('#cq').focus();
}
const curCase = () => caseBy(cs), caseBy = v => v[0] === 'E' ? { env: true, combo: true, id: '', title: '', items: [] } : v[0] === 'C' ? M.combos.find(c => 'C' + c.id === v) : M.loads.find(l => l.id === v);
function caseItems(v = cs) { const c = caseBy(v); if (!c) return []; const out = [], add = (c, k, d) => { if (d > 6) return; if (!c.combo) c.items.forEach(i => out.push({ i, k })); else c.items.forEach(([id, f]) => { const l = M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id); if (l) add(l, k * f, d + 1); }); }; add(c, 1, 0); return out; }

/* Franja sobre las ventanas: qué se está viendo. Va fuera del dibujo para no taparlo. */
let strip = null, stripCut = false;
function showStrip() {
  const n = $('#info'), h = strip ? strip.map(t => `<span>${t}</span>`).join('') + (stripCut ? '<span class="tip">Zoom in to see more values</span>' : '') : ''; if (n.h === h) return; n.h = h; n.innerHTML = h; n.hidden = !h;
}
$('#info').onclick = e => { const b = e.target.closest('[data-f]'); if (b) goTo('f', +b.dataset.f); };
const caseName = (c = curCase()) => c.env ? (cs.length > 1 ? GOV.find(g => 'E' + g[0] === cs)[1] + ' with concurrent values. ' : '') + envName() : (c.combo ? 'Combination ' : 'Case ') + c.id + ' ' + c.title;
const resName = k => RNAME[k] || `${CMP[k][0]}${CMP[k][0].endsWith(k) ? '' : ', ' + k}`;
const mLink = i => `<button type="button" data-f="${i}" data-tip="Select and zoom">member ${F[i].id}</button>`;

let raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
function render() {
  if (!M) return; strip = null; stripCut = false; const st = $('#stage'), w = st.clientWidth, h = st.clientHeight, r = dpr(), bx = st.getBoundingClientRect();
  if (R) { if (R.w !== w || R.h !== h || R.r !== r) { R.setPixelRatio(r); R.setSize(w, h, false); R.w = w; R.h = h; R.r = r; } }
  panes.forEach((p, i) => { if (big >= 0 && big !== i || i >= nP) return; if (p.w !== p.v.clientWidth || p.h !== p.v.clientHeight || p.c.width !== Math.floor(p.w * r)) p.size(); if (!p.w || !p.h) return; p.tick(); const c = p.camera();
    if (R) { const b = p.v.getBoundingClientRect(), y = h - (b.bottom - bx.top); R.setViewport(b.left - bx.left, y, p.w, p.h); R.setScissor(b.left - bx.left, y, p.w, p.h); R.setClearColor(new THREE.Color(C.pane), 1); R.clear(); fat.uniforms.vp.value.set(p.w, p.h); mPts.size = Math.max(1.2, Math.min(4.5, p.gap * .22)); R.render(p.scene, c); }
    p.over(); });
  if (!shot) showStrip();
}
const rebuild = () => { hid.any = KIND.some(k => hid[k].includes(1)); panes.slice(0, nP).forEach(p => p.build()); hidUI(); draw(); };
function hidUI() { /* aviso y botón mientras haya objetos ocultos */
  const b = $('#hid'); b.hidden = !hid.any; b.innerHTML = `${hid.iso ? 'Selection isolated' : 'Some objects are hidden'} <b>Show all</b>`; const t = $('#tools [data-k=iso]'); if (t) t.setAttribute('aria-pressed', !!hid.any);
}
/* Acciones sobre la selección, en la ventana activa */
function selBar() {
  const TIP = { fitS: 'Zoom to selection', only: 'Show only the selection', hide: 'Hide selection', more: 'Selection totals and lists', clr: 'Clear selection' };
  let b = $('#selbar'); if (!count().some(Boolean) || !panes[act]) return b && b.remove();
  if (!b) { b = el('div', [['fitS', 'Zoom', ICO.zoom], ['only', 'Isolate', ICO.iso], ['hide', 'Hide', ICO.off], ['more', 'Details', ICO.list], ['clr', 'Clear', ICO.x]].map(([k, n, i]) => `<button type="button" data-k="${k}" aria-label="${n}" data-tip="${TIP[k]}">${i}<span>${n}</span></button>`).join('')); b.id = 'selbar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Selection actions'); b.onclick = e => { const k = e.target.closest('button'); if (k) run(k.dataset.k); }; }
  if (b.parentNode !== panes[act].v) panes[act].v.append(b);
}
function setAct(i) { act = i; panes.forEach((p, j) => p.d.classList.toggle('on', j === i)); syncTools(); selBar(); }
function layout(first) {
  const def = ['p2', '3d', 'p1', 'p0'], host = $('#panes'); if (nP === 1 && first && !panes.length) def[0] = '3d';
  while (panes.length < nP) panes.push(new Pane(def[panes.length])), panes[panes.length - 1].fresh = 1;
  if (big >= nP) big = -1; const show = big >= 0 ? [panes[big]] : panes.slice(0, nP); host.dataset.n = show.length; host.replaceChildren(...show.map(p => p.d)); if (big >= 0) act = big; if (act >= nP) act = 0; setAct(act);
  show.forEach(p => { if (first || p.fresh) { p.fresh = 0; p.set(p.type); } else { p.head(); p.build(); p.fit(); } }); hidUI(); draw();
}

/* ---------- Selección ---------- */
const snap = () => ({ n: sel.n.slice(), f: sel.f.slice(), s: sel.s.slice() });
const count = () => KIND.map(k => sel[k].reduce((a, b) => a + b, 0));
function change(fn, quiet) { const b = snap(); fn(); if (KIND.some(k => b[k].some((v, i) => v !== sel[k][i]))) { if (b.n.includes(1) || b.f.includes(1) || b.s.includes(1)) prev = b; afterSel(); } else if (!quiet) toast(O.minus ? 'None of those objects was selected.' : 'There are no new objects to select.'); }
const put = (k, i, v = !O.minus) => { if (!hid[k][i]) sel[k][i] = v ? 1 : 0; };
function afterSel() { rebuild(); status(); side(); selBar(); }
function selText() { const c = count(), t = c.map((v, i) => v ? `${fi(v)} ${NAME[KIND[i]][v > 1 ? 1 : 0]}` : '').filter(Boolean), one = c[0] + c[1] + c[2] === 1; return t.length ? t.join(', ').replace(/, ([^,]*)$/, ' and $1') + (one ? (c[0] ? ' selected' : ' selected') : c[0] && !c[1] && !c[2] ? ' selected' : c[0] ? ' selected' : ' selected') : 'Nothing selected'; }
function status() { $('#s-sel').textContent = selText(); }
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return [Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t), a[2] + (b[2] - a[2]) * t]; };
const inside = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
const segX = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
/* Objetos bajo el cursor, del más probable al menos: nudo, barra, placa */
function hits(p, x, y, tol = 6) {
  const m = [x, y], P = p.at2, a = [], b = [], c = [];
  const nt = Math.min(tol + 1, Math.max(1.5, p.gap * .3)); /* en mallas densas el nudo no le quita el clic a barras y placas */
  if (O.nodes) p.nv.forEach(i => { const q = P(i), d = Math.hypot(q[0] - x, q[1] - y); if (d <= nt) a.push({ k: 'n', i, d, z: q[2] }); });
  p.fv.forEach(i => { const f = F[i], A = P(f.a), B = P(f.b), [d, z] = segD(m, A, B); const w = O.ext && f.sec ? Math.max(tol, Math.min(f.sec.h, f.sec.b) / 2 * A[3]) : tol; if (d <= w) b.push({ k: 'f', i, d, z }); });
  p.sv.forEach(i => { const q = S[i].n.map(P); if (inside(m, q)) c.push({ k: 's', i, d: 0, z: q.reduce((s, v) => s + v[2], 0) / q.length }); });
  const near = (u, v) => Math.abs(u.d - v.d) > 2 && !O.ext ? u.d - v.d : u.z - v.z || u.d - v.d; a.sort(near); b.sort(near); c.sort((u, v) => u.z - v.z);
  let all = [...a, ...b, ...c]; if (O.ext && c.length) { const z = c[0].z - (S[c[0].i].m.th || 0) * 1.5 - .05; const back = all.filter(o => o.k !== 's' && o.z > z + S[c[0].i].m.th * 3 + .3); all = [...all.filter(o => !back.includes(o)), ...back]; } return all;
}
function boxSel(p, [x0, y0, x1, y1]) {
  const win = x1 >= x0, a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1), P = p.at2, inn = q => q[0] >= a && q[0] <= b && q[1] >= c && q[1] <= d, cr = [[a, c], [b, c], [b, d], [a, d]], seg = (u, v) => inn(u) || inn(v) || cr.some((q, i) => segX(u, v, q, cr[(i + 1) % 4]));
  change(() => { if (O.nodes) p.nv.forEach(i => inn(P(i)) && put('n', i)); p.fv.forEach(i => { const u = P(F[i].a), v = P(F[i].b); if (win ? inn(u) && inn(v) : seg(u, v)) put('f', i); }); p.sv.forEach(i => { const q = S[i].n.map(P); if (win ? q.every(inn) : q.some((u, j) => seg(u, q[(j + 1) % q.length])) || inside([a, c], q)) put('s', i); }); }, true);
}
const cutSel = (p, [a, b, c, d]) => { const u = [a, b], v = [c, d], P = p.at2; change(() => { p.fv.forEach(i => segX(u, v, P(F[i].a), P(F[i].b)) && put('f', i)); p.sv.forEach(i => { const q = S[i].n.map(P); if (q.some((w, j) => segX(u, v, w, q[(j + 1) % q.length]))) put('s', i); }); }, true); };
const A_ = {
  all: () => change(() => { sel.n.forEach((_, i) => put('n', i)); sel.f.forEach((_, i) => put('f', i)); sel.s.forEach((_, i) => put('s', i)); }),
  clr: () => change(() => KIND.forEach(k => sel[k].fill(0)), true),
  ps: () => { if (!prev) return toast('There is no previous selection.'); const c = snap(); sel = prev; prev = c; afterSel(); },
  inv: () => change(() => KIND.forEach(k => sel[k].forEach((v, i) => { if (!hid[k][i]) sel[k][i] = 1 - v; }))),
  kind: k => change(() => sel[k].forEach((_, i) => put(k, i))),
  same: () => { const f = new Set(), s = new Set(); sel.f.forEach((v, i) => v && f.add(F[i].m.sec)); sel.s.forEach((v, i) => v && s.add(S[i].sec)); if (!f.size && !s.size) return toast('Select a reference member or plate first.'); change(() => { F.forEach((o, i) => f.has(o.m.sec) && put('f', i, 1)); S.forEach((o, i) => s.has(o.sec) && put('s', i, 1)); }); },
  par: () => { const d = []; sel.f.forEach((v, i) => { if (v) { const u = V.unit(V.sub(N[F[i].b].p, N[F[i].a].p)); if (!d.some(q => Math.abs(V.dot(q, u)) > .99995)) d.push(u); } }); if (!d.length) return toast('Select a reference member first.'); change(() => F.forEach((f, i) => { const u = V.unit(V.sub(N[f.b].p, N[f.a].p)); if (d.some(q => Math.abs(V.dot(q, u)) > .99995)) put('f', i, 1); })); },
  conn: () => { const u = selNodes(); if (!u.size) return toast('Select an object first.'); change(() => { F.forEach((f, i) => (u.has(f.a) || u.has(f.b)) && put('f', i, 1)); S.forEach((s, i) => s.n.some(j => u.has(j)) && put('s', i, 1)); }); },
  nod: () => { const u = selNodes(); if (!u.size) return toast('Select members or plates first.'); change(() => u.forEach(i => put('n', i, 1))); },
  supp: () => change(() => N.forEach((n, i) => M.supports.has(n.id) && put('n', i))),
  plane: k => { const u = [...selNodes()]; if (!u.length) return toast('Select a joint on the plane first.'); const v = [...new Set(u.map(i => Math.round(N[i].p[k] * 1000)))], on = i => v.some(q => Math.abs(N[i].p[k] * 1000 - q) < 3); const on1 = l => v.some(q => l.every(i => Math.abs(N[i].p[k] * 1000 - q) < 3)); change(() => { N.forEach((_, i) => on(i) && put('n', i, 1)); F.forEach((f, i) => on1([f.a, f.b]) && put('f', i, 1)); S.forEach((s, i) => on1(s.n) && put('s', i, 1)); }); },
  only: () => { /* aislar: deja a la vista solo lo seleccionado */
    if (!count().some(Boolean)) return toast('Select the objects to isolate first.'); const u = selNodes(); hid.n = hid.n.map((_, i) => u.has(i) ? 0 : 1); hid.f = sel.f.map(v => 1 - v); hid.s = sel.s.map(v => 1 - v); hid.iso = true; rebuild(); side(); panes.slice(0, nP).forEach(p => p.fit(true)); },
  unhide: () => { KIND.forEach(k => hid[k].fill(0)); hid.iso = false; rebuild(); side(); panes.slice(0, nP).forEach(p => p.fit()); },
  iso: () => hid.any ? A_.unhide() : A_.only(),
  hide: () => { if (!count().some(Boolean)) return toast('Select the objects to hide first.'); KIND.forEach(k => sel[k].forEach((v, i) => { if (v) { hid[k][i] = 1; sel[k][i] = 0; } })); afterSel(); },
  reset: () => { /* como recién abierto; conserva unidades, colores y orientación del peralte */
    if (count().some(Boolean)) prev = snap(); KIND.forEach(k => { sel[k].fill(0); hid[k].fill(0); }); hid.any = hid.iso = false; lim = [[null, null], [null, null], [null, null]];
    RV.on = ''; resBar(); cs = ''; $('#case').value = ''; const { by, sapY } = O; Object.assign(O, O0, { by, sapY }); nP = narrow() ? 1 : 2; big = -1; act = 0;
    panes.forEach((p, i) => p.type = i || nP > 1 ? ['p2', '3d', 'p1', 'p0'][i] : '3d');
    closeInfo(); $('#toast').classList.remove('on'); setTool('sel'); layout(true); side(); status(); syncTools(); selBar(); },
  show: () => { KIND.forEach(k => hid[k].fill(0)); hid.iso = false; lim = [[null, null], [null, null], [null, null]]; side(); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); },
  more: () => { tab = 'sel'; side(); showSide(true); },
  fit: () => panes[act].fit(), fitS: () => count().some(Boolean) ? panes[act].fit(true) : toast('No objects are selected.'),
  zin: () => zoomAt(panes[act], .8), zout: () => zoomAt(panes[act], 1.25)
};
const selNodes = () => { const u = new Set(); sel.n.forEach((v, i) => v && u.add(i)); sel.f.forEach((v, i) => v && (u.add(F[i].a), u.add(F[i].b))); sel.s.forEach((v, i) => v && S[i].n.forEach(j => u.add(j))); return u; };
function zoomAt(p, k, x = p.w / 2, y = p.h / 2) { p.anim = null; const a = p.un(x, y); p.cam.s = Math.max(1e-5, Math.min(M.R, p.cam.s * k)); p.camera(); const b = p.un(x, y); p.cam.t = V.add(p.cam.t, V.sub(a, b)); draw(); }

/* ---------- Ratón y táctil ---------- */
function bind(p) {
  const v = p.v, pt = new Map(); let g = null, pinch = null; const xy = e => { const b = v.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  v.addEventListener('contextmenu', e => e.preventDefault());
  v.addEventListener('wheel', e => { e.preventDefault(); const q = xy(e); zoomAt(p, Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 18 : 1))) * .0035), ...q); }, { passive: false });
  v.addEventListener('pointerdown', e => {
    if (e.target.closest('.info,.pick,#selbar')) return; closeInfo(); p.anim = null; const q = xy(e); point(p, null); pt.set(e.pointerId, q); try { v.setPointerCapture(e.pointerId); } catch (_) { }
    if (e.button === 1) e.preventDefault(); if (pt.size === 2) { g = null; p.rb = null; const [a, b] = [...pt.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; draw(); return; }
    const cu = e.button === 0 && p.cubeAt(q); let m = cu ? 'cube' : e.button === 1 ? (e.shiftKey ? 'rot' : 'pan') : e.button === 2 ? 'ctx' : tool; g = { cu, m, a: q, l: q, mv: false, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey };
    if (e.pointerType === 'touch' && m === 'sel') g.t = setTimeout(() => { if (g && !g.mv) { const h = hits(p, ...g.a, 14)[0]; g = null; if (h) info(p, h, q); } }, 550);
    g.touch = e.pointerType === 'touch';
  });
  v.addEventListener('pointermove', e => {
    const q = xy(e); coord(p, q); if (!pt.has(e.pointerId)) return point(p, e.pointerType === 'touch' || e.target.closest('.info,.pick,#selbar') ? null : q); pt.set(e.pointerId, q);
    if (pinch && pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pan(p, c[0] - pinch.c[0], c[1] - pinch.c[1]); zoomAt(p, pinch.d / (d || 1), ...c); pinch = { d, c }; return; }
    if (!g) return; if (!g.mv && Math.hypot(q[0] - g.a[0], q[1] - g.a[1]) < (g.touch ? 9 : 4)) return; g.mv = true; clearTimeout(g.t); const dx = q[0] - g.l[0], dy = q[1] - g.l[1]; g.l = q;
    let m = g.m === 'ctx' || g.m === 'cube' ? 'rot' : g.m; if (m === 'rot' && p.k >= 0) m = 'pan';
    if (m === 'pan') pan(p, dx, dy); else if (m === 'rot') { p.cam.az -= dx * .4; p.cam.el = Math.max(-90, Math.min(90, p.cam.el + dy * .4)); draw(); } else { p.rb = [...g.a, ...q]; p.rbT = m; draw(); }
  });
  const up = e => {
    if (!pt.delete(e.pointerId)) return; if (pinch) { if (!pt.size) pinch = null; return; } const s = g; g = null; if (!s) return; clearTimeout(s.t); const rb = p.rb; p.rb = null; if (e.type === 'pointercancel') return draw();
    if (s.mv) { if (s.m === 'sel') boxSel(p, rb); else if (s.m === 'cut') cutSel(p, rb); else if (s.m === 'zoom') { const w = Math.abs(rb[2] - rb[0]), h = Math.abs(rb[3] - rb[1]); if (w > 5 && h > 5) { p.cam.t = p.un((rb[0] + rb[2]) / 2, (rb[1] + rb[3]) / 2); p.cam.s *= Math.max(w / p.w, h / p.h); } setTool('sel'); } return draw(); }
    if (s.cu) return p.look(s.cu.d);
    const h = hits(p, ...s.a, s.touch ? 14 : 6); if (s.m === 'ctx') { if (h[0]) { const b = CMP[RV.on] && h.find(o => o.k === 'f'); b ? dlgDiag(b.i) : info(p, h[0], s.a); } return; }
    if (s.m !== 'sel') return; if (s.ctrl && h.length > 1) return picker(p, h, s.a); if (h[0]) { const o = h[0]; change(() => sel[o.k][o.i] ^= 1); }
  };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); v.addEventListener('pointerleave', () => { $('#s-xyz').textContent = ''; point(p, null); });
}
/* Señala lo que hay bajo el cursor. En modelos grandes espacia las búsquedas según lo que tarden. */
let ptr = null, ptT = 0, ptC = 0;
function point(p, q) {
  const go = !ptr && q; ptr = { p, q }; if (!q) { ptr = null; if (p.hov || p.ch) { p.hov = p.ch = null; p.v.classList.remove('ptr'); if (p.B) p.over(); } return; } if (!go) return;
  const step = () => {
    if (!ptr) return; const { p, q } = ptr, t = performance.now(); if (t < ptT) return requestAnimationFrame(step); ptr = null; if (!M || !p.B || !p.at2 || p.anim) return;
    const c = p.cubeAt(q), h = !c && tool === 'sel' ? hits(p, ...q)[0] : null, was = p.hov, key = o => o ? o.k + o.i : ''; ptC = performance.now() - t; ptT = t + (ptC > 6 ? ptC * 5 : 0);
    const same = key(was && was.o) === key(h) && (p.ch || {}).id === (c || {}).id; p.ch = c; if (!same || !h || RV.on) p.hov = h ? { o: h, q } : null; if (same && !(RV.on && h)) return; p.v.classList.toggle('ptr', !!c); p.over();
  };
  requestAnimationFrame(step);
}
const pan = (p, dx, dy) => { const { r, u } = p.basis(), s = p.cam.s; p.cam.t = V.add(V.add(p.cam.t, r, -dx * s), u, dy * s); draw(); };
function coord(p, q) { if (!M || !p.B) return; let t = ''; const n = p.nv.find(i => { const a = p.at2(i); return Math.hypot(a[0] - q[0], a[1] - q[1]) < 6; }), f = v => nf(v / U[2], 3); if (n !== undefined) { const c = ax.from(N[n].p); t = `Joint ${N[n].id}:  X ${f(c[0])}  Y ${f(c[1])}  Z ${f(c[2])} ${U[4]}`; } else if (p.k >= 0) { const c = p.un(...q); t = [0, 1, 2].filter(k => k !== p.k || p.at !== null).map(k => `${ax.n[k]} ${f((k === p.k ? p.at : c[k]) * ax.sg[k])}`).join('  ') + ' ' + U[4]; } $('#s-xyz').textContent = t; }
function closeInfo() { document.querySelectorAll('.info,.pick').forEach(e => e.remove()); }
const place = (e, p, q) => { p.v.append(e); e.style.left = Math.max(8, Math.min(q[0] + 12, p.w - e.offsetWidth - 8)) + 'px'; e.style.top = Math.max(8, Math.min(q[1] + 8, p.h - e.offsetHeight - 8)) + 'px'; };
const label = o => o.k === 'n' ? `Joint ${N[o.i].id}` : o.k === 'f' ? `Member ${F[o.i].id}, ${F[o.i].m.sec || 'no section'}` : `Plate ${S[o.i].id}, ${S[o.i].sec}`;
function picker(p, h, q) { closeInfo(); const e = el('div', `<b>${h.length} objects at this point</b>` + h.slice(0, 40).map((o, i) => `<button data-i="${i}">${sel[o.k][o.i] ? '✓ ' : ''}${esc(label(o))}</button>`).join(''), 'pick'); e.onclick = v => { const b = v.target.closest('button'); if (b) { const o = h[b.dataset.i]; closeInfo(); change(() => sel[o.k][o.i] ^= 1); } }; place(e, p, q); }

/* Información del objeto (clic derecho) */
function info(p, o, q) {
  closeInfo(); let r = [], more = ''; const row = (a, b) => b !== '' && b != null && r.push(`<tr><th>${a}</th><td>${b}</td></tr>`), vec = v => v.map((c, k) => `${'XYZ'[k]} ${nf(c / U[2])}`).join('<br>') + ' ' + U[4];
  const mat = m => { if (!m) return row('Material', 'Not assigned'); row('Material', esc(m.name)); if (m.E) row('Modulus E', Q_(m.E, 1, -2)); if (m.dens) row('Unit weight', Q_(m.dens, 1, -3)); if (m.nu) row('Poisson', nf(m.nu)); };
  const w = weight(o.k, o.i), id = o.k === 'n' ? N[o.i].id : (o.k === 'f' ? F : S)[o.i].id;
  if (o.k === 'n') { row('Coordinates', vec(ax.from(N[o.i].p))); const s = M.supports.get(id); row('Support', s ? s.type : 'Free'); if (s) { row('Releases', s.free.join(' ')); for (const k in s.k) row(k, Q_(s.k[k], 1, k[1] === 'F' ? -1 : 1) + (k[1] === 'M' ? '/deg' : '')); row('STAAD text', esc(s.raw)); } row('Members', F.filter(f => f.a === o.i || f.b === o.i).map(f => f.id).join(', ') || 'None'); row('Plates', S.filter(s => s.n.includes(o.i)).map(s => s.id).join(', ')); row('Groups', [...M.groups].filter(g => g[1].J.has(id)).map(g => esc(g[0])).join('<br>')); }
  else if (o.k === 'f') { const f = F[o.i], s = f.sec; row('Joints', `${N[f.a].id} → ${N[f.b].id}`); row('Length', L_(f.L)); row('Section', esc(f.m.sec || 'Not assigned')); if (s) { row('Type', esc(s.kind)); row('Depth × width', `${nf(s.h / U[2])} × ${nf(s.b / U[2])} ${U[4]}`); row('Area', (s.approx ? '≈ ' : '') + Q_(s.A, 0, 2)); } row('Beta angle', nf(f.m.beta) + '°'); mat(f.mat); row('Weight', w ? F_(w) : ''); row('Releases', f.m.rel ? Object.entries(f.m.rel).map(([a, b]) => esc((a === 'START' ? 'Start' : a === 'END' ? 'End' : 'Both') + ': ' + b)).join('<br>') : 'None'); row('Behavior', esc(f.m.type)); row('Groups', f.grp.map(esc).join('<br>')); }
  else { const s = S[o.i]; row('Joints', s.n.map(i => N[i].id).join(', ')); row('Thickness', s.m.th ? L_(s.m.th) : 'Not assigned'); row('Area', Q_(s.A, 0, 2)); mat(s.mat); row('Weight', w ? F_(w) : ''); row('Center', vec(ax.from(s.c))); row('Groups', s.grp.map(esc).join('<br>')); }
  const lo = M.loads.flatMap(l => l.items.filter(i => i.ids && i.ids.includes(id) && (o.k === 'n' ? i.k === 'joint' : i.k === 'temp' || i.k === (o.k === 'f' ? 'member' : 'plate'))).map(i => `<tr><th>${esc(l.id + ' ' + l.title)}</th><td>${i.k === 'joint' ? Object.entries(i.f).map(([d, v]) => `${d} ${Q_(v, 1, d[0] === 'F' ? 0 : 1)}`).join('<br>') : i.k === 'temp' ? 'ΔT ' + i.v.map(v => nf(v)).join(' / ') : i.k === 'plate' ? `${esc(i.dir)} ${Q_(i.p, 1, -2)}` : `${i.q} ${esc(i.dir)} ${i.v.map((v, j) => j < i.nv ? Q_(v, 1, { CON: 0, UMOM: 0, CMOM: 1 }[i.q] ?? -1) : L_(v)).join(', ')}`}</td></tr>`));
  if (lo.length) more = `<h3>Assigned loads</h3><table>${lo.join('')}</table>`;
  const e = el('div', `<header><span>${o.k === 'n' ? 'Joint' : o.k === 'f' ? 'Member' : 'Plate'} ${id}</span><button aria-label="Close">${ICO.x}</button></header><div><table>${r.join('')}</table>${more}${o.k === 'f' && (M.loads.length || M.combos.length) ? '<button type="button" class="btn dgb">Show diagrams</button>' : ''}</div>`, 'info'); const gb = e.querySelector('.dgb'); if (gb) gb.onclick = () => { closeInfo(); dlgDiag(o.i); }; e.querySelector('button').onclick = closeInfo; place(e, p, q);
}
const weight = (k, i) => k === 'f' ? (F[i].sec && F[i].mat && F[i].mat.dens ? F[i].sec.A * F[i].L * F[i].mat.dens : 0) : k === 's' ? (S[i].mat && S[i].mat.dens ? S[i].A * S[i].m.th * S[i].mat.dens : 0) : 0;

/* Lista en formato STAAD con TO y continuación "-" */
function staadList(ids) { ids = [...ids].sort((a, b) => a - b); const t = []; for (let i = 0; i < ids.length;) { let j = i; while (ids[j + 1] === ids[j] + 1) j++; if (j - i > 1) t.push(`${ids[i]} TO ${ids[j]}`); else for (let k = i; k <= j; k++) t.push(String(ids[k])); i = j + 1; } let out = '', l = ''; t.join(' ').split(' ').forEach(w => { if ((l + ' ' + w).length > 72) { out += l + ' -\n'; l = w; } else l = l ? l + ' ' + w : w; }); return out + l; }

/* ---------- Panel lateral ---------- */
let tab = 'exp';
function side() {
  const n = M ? count().reduce((a, b) => a + b) : 0;
  $('.tabs').innerHTML = [['exp', 'Explorer'], ['sel', 'Selection'], ['vis', 'View']].map(([k, t]) => `<button role="tab" aria-selected="${k === tab}" aria-controls="p-${k}" data-k="${k}">${t}${k === 'sel' && n ? `<b>${fi(n)}</b>` : ''}</button>`).join('');
  $('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.k; side(); $('.tabs [aria-selected=true]').focus(); } };['exp', 'sel', 'vis'].forEach(k => $('#p-' + k).hidden = k !== tab); if (M) ({ exp: pExp, sel: pSel, vis: pVis })[tab]();
}
/* Muestra u oculta el panel: columna en escritorio, cajón en pantallas pequeñas */
function showSide(v) {
  const a = $('#side'), was = narrow() ? a.classList.contains('open') : !a.hidden; if (v === undefined) v = !was; if (v === was) return;
  if (narrow()) { a.hidden = false; a.classList.toggle('open', v); } else a.hidden = !v; syncTools(); requestAnimationFrame(() => { panes.slice(0, nP).forEach(p => p.size()); draw(); });
}
function sideWidth(w) { w = Math.round(Math.max(240, Math.min(560, innerWidth * .5, w))); document.documentElement.style.setProperty('--side', w + 'px'); $('#grip').setAttribute('aria-valuenow', w); return w; }
const tally = (key) => { const m = new Map(); const add = (k, t, i) => { if (!k) return; const o = m.get(k) || { f: [], s: [] }; m.set(k, o); o[t].push(i); }; F.forEach((f, i) => add(key(f, 'f'), 'f', i)); S.forEach((s, i) => add(key(s, 's'), 's', i)); return m; };
let rows = [], folded = new Set();
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const grpRows = () => new Map([...M.groups].map(([k, g]) => [k, { f: [...g.M].map(i => M.ix.f.get(i)).filter(i => i !== undefined), s: [...g.E].map(i => M.ix.s.get(i)).filter(i => i !== undefined), n: [...g.J].map(i => M.ix.n.get(i)).filter(i => i !== undefined) }]));
const setRows = () => ({ sec: tally((o, t) => t === 'f' ? o.m.sec || 'No section' : o.sec), mat: tally(o => o.m.mat || 'No material'), grp: grpRows() });
/* El encabezado y la lista se redibujan; el filtro no, para no perder el foco al escribir */
function pExp() {
  const host = $('#p-exp');
  if (!$('#x-q')) {
    host.innerHTML = `<div id="x-head"></div><div class="xbar"><input id="x-q" type="search" placeholder="Filter" aria-label="Filter sections, groups and materials" autocomplete="off"><select id="o-by" aria-label="Color by"><option value="sec">Color: section</option><option value="mat">Color: material</option><option value="grp">Color: group</option><option value="type">Color: orientation</option><option value="one">Color: type</option></select></div><div id="x-list"></div>`;
    $('#x-q').oninput = xList; $('#o-by').onchange = e => { O.by = e.target.value; colors(); rebuild(); xList(); };
    const over = e => { const b = e.target.closest('.item'), o = b ? rows[b.dataset.r] : null; if (o !== pre) { pre = o; panes.slice(0, nP).forEach(p => p.B && p.over()); } }, L = $('#x-list');
    L.onpointerover = e => e.pointerType === 'mouse' && over(e); L.onpointerleave = () => over({ target: document.body });
    L.onclick = e => {
      const h = e.target.closest('.fold'); if (h) { const t = h.dataset.t; folded.has(t) ? folded.delete(t) : folded.add(t); xList(); $(`#x-list .fold[data-t="${t}"]`).focus(); return; }
      const b = e.target.closest('.item'); if (!b) return; const r = b.dataset.r, o = rows[r], eye = e.target.closest('.eye');
      if (eye) showRows(o, b.classList.contains('off')); else { const on = !b.classList.contains('on') && !O.minus; change(() => KIND.forEach(k => (o[k] || []).forEach(i => put(k, i, on)))); }
      const f = $(`#x-list .item[data-r="${r}"] ${eye ? '.eye' : '.row'}`); if (f) f.focus();
    };
  }
  $('#o-by').value = O.by;
  const bx = M.box.map((b, k) => `${ax.n[k]} ${nf((b[1] - b[0]) / U[2], 2)}`).join(' × ');
  $('#x-head').innerHTML = `<h2>${esc(modelName())}</h2><div class="facts"><div><b>${fi(N.length)}</b>joints</div><div><b>${fi(F.length)}</b>members</div><div><b>${fi(S.length)}</b>plates</div></div><p>${bx} ${U[4]}, vertical axis ${M.zUp ? 'Z' : 'Y'}.<br>${fi(M.loads.length)} ${M.loads.length === 1 ? 'case' : 'cases'} and ${fi(M.combos.length)} ${M.combos.length === 1 ? 'combination' : 'combinations'}.</p>`;
  xList();
}
function xList() {
  const q = plain($('#x-q').value.trim()), T = setRows(); rows = []; pre = null;
  const fold = (t, n, body) => { const open = q || !folded.has(t); return `<button type="button" class="fold" data-t="${t}" aria-expanded="${!!open}">${ICO.down}${t}<em>${fi(n)}</em></button>${open ? body : ''}`; };
  const sect = (t, m, by, eye = true) => {
    const l = [...m].filter(([k]) => plain(k).includes(q)); if (!l.length) return '';
    return fold(t, l.length, l.map(([k, o]) => {
      const has = KIND.some(q => o[q] && o[q].length), all = (z, v) => has && KIND.every(q => !o[q] || o[q].every(i => z[q][i] === v)), on = all(sel, 1), off = eye && has && ['f', 's'].every(q => !o[q] || o[q].every(i => hid[q][i])) && !!((o.f || []).length + (o.s || []).length), see = eye && (o.f || []).length + (o.s || []).length; rows.push(o); const n = KIND.reduce((a, q) => a + (o[q] ? o[q].length : 0), 0);
      return `<div class="item${on ? ' on' : ''}${off ? ' off' : ''}" data-r="${rows.length - 1}"><button type="button" class="row" aria-pressed="${on}">${O.by === by && color[k] ? `<i class="sw" style="background:${color[k]}"></i>` : ''}<span>${esc(k)}</span><em>${fi(n)}</em></button>${see ? `<button type="button" class="eye" aria-label="${off ? 'Show' : 'Hide'} ${esc(k)}" data-tip="${off ? 'Show' : 'Hide'}">${off ? ICO.off : ICO.eye}</button>` : ''}</div>`;
    }).join(''));
  };
  const st = new Map(); N.forEach((n, i) => { const s = M.supports.get(n.id); if (s) { const k = s.type + (s.type === 'Spring' ? s.free.includes(M.zUp ? 'FZ' : 'FY') ? ' (vertical free)' : ' (vertical fixed)' : ''); if (!st.has(k)) st.set(k, { n: [] }); st.get(k).n.push(i); } });
  const key = tally((o, t) => t === 'f' ? catF(o) : catS(o));
  const h = (O.by === 'type' ? sect('Orientation', key, 'type') : O.by === 'one' ? sect('Type', key, 'one') : '') + sect('Sections', T.sec, 'sec') + sect('Groups', T.grp, 'grp') + sect('Materials', T.mat, 'mat') + sect('Supports', st, '', false);
  $('#x-list').innerHTML = (h || `<p>No name contains “${esc($('#x-q').value.trim())}”.</p>`)
    + (q ? '' : M.warnings.length ? fold('Reading notices', M.warnings.length, `<ul class="notes">${M.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`) : '<p>The whole file was read without notices.</p>');
}
/* Ojo del explorador: oculta o muestra las barras y placas de un renglón */
function showRows(o, v) {
  const nd = i => { hid.n[i] = 0; };
  ['f', 's'].forEach(k => (o[k] || []).forEach(i => { hid[k][i] = v ? 0 : 1; if (!v) sel[k][i] = 0; else if (k === 'f') { nd(F[i].a); nd(F[i].b); } else S[i].n.forEach(nd); }));
  if (!KIND.some(k => hid[k].includes(1))) hid.iso = false; afterSel();
}
function pSel() {
  const c = count(), pick = k => { const a = []; sel[k].forEach((v, i) => v && a.push(i)); return a; }, f = pick('f'), s = pick('s'), n = pick('n'); if (!c.some(Boolean)) { $('#p-sel').innerHTML = '<h2>Nothing selected</h2><p>Click a joint, member or plate. Each click adds or removes the object.</p><p>Drag from left to right to take what lies fully inside the window, or from right to left to include what it touches.</p><p>Ctrl + click lists overlapping objects. Right-click shows their properties.</p>'; return; }
  const L = f.reduce((a, i) => a + F[i].L, 0), vol = f.reduce((a, i) => a + (F[i].sec ? F[i].sec.A * F[i].L : 0), 0) + s.reduce((a, i) => a + S[i].A * S[i].m.th, 0), W = f.reduce((a, i) => a + weight('f', i), 0) + s.reduce((a, i) => a + weight('s', i), 0), ar = s.reduce((a, i) => a + S[i].A, 0);
  const lists = [['Joints', n.map(i => N[i].id)], ['Members', f.map(i => F[i].id)], ['Plates', s.map(i => S[i].id)]].filter(l => l[1].length).map(([t, a]) => [t, staadList(a), a.length]);
  const bySec = new Map(); f.forEach(i => { const o = bySec.get(F[i].m.sec) || [0, 0]; o[0]++; o[1] += F[i].L; bySec.set(F[i].m.sec, o); });
  $('#p-sel').innerHTML = `<h2>${selText()}</h2><div class="tot">${[f.length && ['Member length', L_(L, 2)], s.length && ['Plate area', Q_(ar, 0, 2, 2)], vol && ['Volume', Q_(vol, 0, 3, 2)], W && ['Self weight', F_(W, 2)]].filter(Boolean).map(([t, v]) => `<div><b>${v}</b>${t}</div>`).join('')}</div>`
    + (vol ? '<p>Sum of whole objects between joints, without deducting overlaps at connections.</p>' : '') + (bySec.size ? `<h2>Members by section</h2><table>${[...bySec].map(([k, o]) => `<tr><th>${esc(k || 'No section')}</th><td>${fi(o[0])}</td><td>${L_(o[1], 2)}</td></tr>`).join('')}</table>` : '')
    + lists.map(([t, x, k], i) => `<h2>${t} (${fi(k)})</h2><pre>${esc(x)}</pre><button class="btn" data-l="${i}">Copy STAAD list</button>`).join('') + `<div class="btns"><button class="btn" data-t="1">Copy table for Excel</button></div>`;
  $('#p-sel').onclick = e => { const d = e.target.dataset; if (d.l) copy(lists[d.l][1]); if (d.t) copy([['Type', 'Number', 'Joints', 'Section', 'Material', `Length (${U[4]}) or area (${U[4]}²)`, `Weight (${U[3]})`], ...n.map(i => ['Joint', N[i].id, ax.from(N[i].p).map(v => +(v / U[2]).toFixed(4)).join(' ; '), '', '', '', '']), ...f.map(i => ['Member', F[i].id, `${N[F[i].a].id} ; ${N[F[i].b].id}`, F[i].m.sec, F[i].m.mat, +(F[i].L / U[2]).toFixed(4), +(weight('f', i) / U[1]).toFixed(4)]), ...s.map(i => ['Plate', S[i].id, S[i].n.map(j => N[j].id).join(' ; '), S[i].sec, S[i].m.mat, +(S[i].A / U[2] ** 2).toFixed(4), +(weight('s', i) / U[1]).toFixed(4)])].map(r => r.map(v => typeof v === 'number' ? xl(v) : v).join('\t')).join('\n')); };
}
function pVis() {
  const ck = (k, t) => `<label><input type="checkbox" id="o-${k}" data-o="${k}" ${O[k] ? 'checked' : ''}>${t}</label>`;
  $('#p-vis').innerHTML = `<h2>Objects</h2>${ck('nodes', 'Joints')}${ck('fr', 'Members')}${ck('sh', 'Plates')}${ck('sup', 'Supports')}${ck('rel', 'Releases')}<h2>Appearance</h2>${ck('ext', 'Extruded sections')}${ck('fill', 'Plate fill')}${ck('shrink', 'Shrunken objects')}${ck('persp', 'Perspective in 3D')}${ck('axes', 'Member local axes')}<p>x axis red, y green, z blue.</p>
  ${M.zUp ? `<label>YD depth <select id="o-sapY"><option value="1">vertical, as in SAP2000</option><option value="0">STAAD local y axis</option></select></label>` : ''}<h2>Labels</h2>${ck('ln', 'Joint numbers')}${ck('lf', 'Member numbers')}${ck('ls', 'Plate numbers')}${ck('lsec', 'Sections')}<h2>Loads</h2>${ck('loads', 'Draw the chosen case')}${ck('vals', 'Values')}
  <h2>View limits (${U[4]})</h2><div class="lim"><span></span><span>From</span><span>To</span>${[0, 1, 2].map(k => `<b>${ax.n[k]}</b>` + [0, 1].map(j => `<input id="l-${k}${j}" aria-label="${ax.n[k]} ${j ? 'to' : 'from'}" value="${lim[k][j] === null ? '' : +(lim[k][j] / U[2]).toFixed(4)}" placeholder="${nf((ax.sg[k] > 0 ? M.box[k][j] : -M.box[k][1 - j]) / U[2], 2)}">`).join('')).join('')}</div><div class="btns"><button class="btn" id="l-ok">Apply limits</button><button class="btn" id="l-no">Remove</button></div>`;
  if (M.zUp) { $('#o-sapY').value = +O.sapY; $('#o-sapY').onchange = e => { O.sapY = e.target.value === '1'; rebuild(); if (RV.on) showRes(RV.on); }; }
  $('#p-vis').onchange = e => { const k = e.target.dataset.o; if (k) opt(k, e.target.checked); };
  $('#l-ok').onclick = () => { lim = [0, 1, 2].map(k => [0, 1].map(j => { const v = parseFloat($(`#l-${k}${j}`).value.replace(',', '.')); return isNaN(v) ? null : v * U[2]; })); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); }; $('#l-no').onclick = () => { lim = [[null, null], [null, null], [null, null]]; pVis(); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); };
}
function opt(k, v) { O[k] = v === undefined ? !O[k] : v; if (tab === 'vis') { pVis(); const c = $('#o-' + k); if (c && v !== undefined) c.focus(); } syncTools(); rebuild(); }

/* ---------- Resultados: solicitaciones, reacciones y deformada, al modo de SAP2000 ---------- */
/* Componentes: [nombre, sigla, exponente de longitud, eje local del dibujo (1 = 2, 2 = 3), lado positivo].
   Los momentos se dibujan del lado de tracción. */
const CMP = { P: ['Axial force', 'P', 0, 1, 1], V2: ['Shear 2-2', 'V2', 0, 1, 1], V3: ['Shear 3-3', 'V3', 0, 2, 1], T: ['Torsion', 'T', 1, 1, 1], M2: ['Moment 2-2', 'M2', 1, 2, -1], M3: ['Moment 3-3', 'M3', 1, 1, -1] };
const RV = { on: '', fill: true, vals: 'main', k: 1, react: 'arrow' }; /* qué se muestra: '', def, reac o un componente */
const RNAME = { def: 'Deformed shape', reac: 'Reactions' };
let an = null; /* análisis del modelo abierto y resultados por caso */
const fz = (v, l) => { const a = v / U[1] / U[2] ** l; return Math.abs(a) < .005 ? '0' : nf(Math.abs(a) < 1 ? Math.round(a * 100 + Math.sign(a) * 1e-6) / 100 : a, 2); };
const uz = l => FLu(1, l);
const dz = v => { const [k, u] = { m: [1000, 'mm'], cm: [100, 'cm'], mm: [1000, 'mm'], ft: [1 / .0254, 'in'], in: [1 / .0254, 'in'] }[U[4]], a = v * k; return (Math.abs(a) < .0005 ? '0' : nf(a, 3)) + ' ' + u; };

/* Traduce el modelo del visor al del análisis */
function anModel() {
  const bad = (n, t) => { if (n) throw new Error(`${fi(n)} ${t}`); };
  bad(M.solids, 'solid elements, which this analysis does not include.'); bad(F.filter(f => !f.sec || !(f.sec.A > 0)).length, 'members without a section or with zero area.'); bad(F.filter(f => !f.mat || !f.mat.E).length, 'members without an elastic modulus.');
  bad(S.filter(s => !s.m.th).length, 'plates without thickness.'); bad(S.filter(s => !s.mat || !s.mat.E).length, 'plates without an elastic modulus.'); bad(F.filter(f => f.L < 1e-6).length, 'members of zero length.'); if (!M.supports.size) throw new Error('The model has no supports.');
  const notes = new Set(), props = new Map(), G = m => m.E / 2 / (1 + (m.nu || 0));
  const frames = F.map(f => {
    if (!props.has(f.sec)) { props.set(f.sec, propiedades(f.sec)); if (f.sec.approx && !props.get(f.sec).table) notes.add('The properties of some sections are estimated from their name.'); if (f.sec.kind === 'Tapered web') notes.add('TAPERED members are analyzed with their largest depth, taken as constant.'); }
    const A = axes(f), lit = axes(f, true), rel = new Array(12).fill(0);
    if (f.m.type) { [3, 4, 5, 10, 11].forEach(i => rel[i] = 1); if (f.m.type !== 'Truss') notes.add('Tension-only and compression-only members and cables are analyzed as linear truss members.'); }
    if (f.m.rel) for (const e in f.m.rel) for (const t of f.m.rel[e].split(/\s+/)) { const m = t.match(/^([FM])([XYZ])$/); if (!m) { notes.add('Partial and spring releases are not considered.'); continue; } const d = lit['XYZ'.indexOf(m[2])], j = A.findIndex(a => Math.abs(V.dot(a, d)) > .7), o = (m[1] === 'M' ? 3 : 0) + j; if (e !== 'END') rel[o] = 1; if (e !== 'START') rel[6 + o] = 1; }
    return { a: f.a, b: f.b, ax: A, ...props.get(f.sec), E: f.mat.E, G: G(f.mat), alpha: f.mat.alpha, rel: rel.includes(1) ? rel : null };
  });
  const shells = S.map(s => ({ n: s.n, t: s.m.th, E: s.mat.E, nu: s.mat.nu || 0, alpha: s.mat.alpha })), fix = new Uint8Array(6 * N.length), spring = new Float64Array(6 * N.length);
  M.supports.forEach((s, id) => {
    const i = M.ix.n.get(id); if (i === undefined) return; if (s.type === 'Elastic') throw new Error('The model has ELASTIC or PLATE MAT supports, which this analysis does not include.');
    ['FX', 'FY', 'FZ', 'MX', 'MY', 'MZ'].forEach((d, j) => { const k = gdir(d[1]).findIndex(v => Math.abs(v) > .5) + (j > 2 ? 3 : 0), v = s.k['K' + d]; if (v) spring[i * 6 + k] = v * (j > 2 ? 180 / Math.PI : 1); else if (!(s.free.includes(d) || (s.pinned && j > 2))) fix[i * 6 + k] = 1; });
  });
  return { sapY: O.sapY, notes, an: crearAnalisis({ nodes: N.map(n => n.p), frames, shells, fix, spring }), by: new Map() };
}
const mdirL = (f, d) => /^(G|P)/.test(d) ? gdir(d.slice(-1)) : axes(f, true)['XYZ'.indexOf(d.slice(-1))];
/* Cargas del caso o combinación activa, ya factorizadas */
function anLoads(notes, id = cs) {
  const c = caseBy(id), nodal = [], fr = new Map(), sh = new Map(), tot = [0, 0, 0], sum = v => v.forEach((x, k) => tot[k] += x); if (c.combo && c.how) throw new Error(`The combination is of type ${c.how} and is not a linear sum.`);
  const gf = i => { let o = fr.get(i); if (!o) fr.set(i, o = { dist: [], pt: [], dT: 0 }); return o; }, gs = i => { let o = sh.get(i); if (!o) sh.set(i, o = { q: [0, 0, 0], dT: 0 }); return o; }, loc = (A, v) => A.map(a => V.dot(a, v)), ax_ = new Map(), Ax = i => { if (!ax_.has(i)) ax_.set(i, axes(F[i])); return ax_.get(i); };
  for (const { i, k } of caseItems(id)) {
    if (i.k === 'self') { const d = V.mul(gdir(i.dir), i.f * k); F.forEach((f, n) => { const w = V.mul(d, weight('f', n) / f.L), q = loc(Ax(n), w); gf(n).dist.push({ a: 0, b: f.L, q0: q, q1: q }); sum(V.mul(w, f.L)); }); S.forEach((s, n) => { const w = V.mul(d, weight('s', n) / s.A), o = gs(n); o.q = V.add(o.q, w); sum(V.mul(w, s.A)); }); if (F.some((_, n) => !weight('f', n)) || S.some((_, n) => !weight('s', n))) notes.add('Some materials have no unit weight: their self weight is taken as zero.'); }
    else if (i.k === 'joint') i.ids.forEach(id => { const n = M.ix.n.get(id); if (n === undefined) return; const v = [0, 0, 0, 0, 0, 0]; for (const d in i.f) gdir(d[1]).forEach((e, j) => v[j + (d[0] === 'M' ? 3 : 0)] += e * i.f[d] * k); nodal.push([n, v]); sum(v.slice(0, 3)); });
    else if (i.k === 'member') i.ids.forEach(id => {
      const n = M.ix.f.get(id); if (n === undefined) return; const f = F[n], L = f.L, A = Ax(n), o = gf(n), d = mdirL(f, i.dir), pj = i.dir[0] === 'P' ? Math.sqrt(Math.max(0, 1 - V.dot(A[0], d) ** 2)) : 1, v = i.v, at = (x, m) => loc(A, V.mul(d, x * k * (m ? 1 : pj)));
      const seg = (a, b, p, q) => { if (b > a) { o.dist.push({ a, b, q0: at(p), q1: at(q) }); sum(V.mul(d, (p + q) / 2 * (b - a) * k * pj)); } };
      if (i.q === 'UNI') seg(v[2] ? v[1] : 0, v[2] ? Math.min(L, v[2]) : L, v[0], v[0]); else if (i.q === 'TRAP') seg(v[3] ? v[2] : 0, v[3] ? Math.min(L, v[3]) : L, v[0], v[1]);
      else if (i.q === 'LIN') { if (i.nv === 3 && v[2]) { seg(0, L / 2, 0, v[2]); seg(L / 2, L, v[2], 0); } else seg(0, L, v[0], v[1] || 0); }
      else if (i.q === 'CON') { o.pt.push({ a: v[1] === undefined ? L / 2 : Math.min(L, v[1]), F: at(v[0]), M: [0, 0, 0] }); sum(V.mul(d, v[0] * k * pj)); } else if (i.q === 'CMOM') o.pt.push({ a: v[1] === undefined ? L / 2 : Math.min(L, v[1]), F: [0, 0, 0], M: at(v[0], 1) }); else throw new Error(`Load type ${i.q} on members is not included in this analysis.`);
    });
    else if (i.k === 'plate') i.ids.forEach(id => { const n = M.ix.s.get(id); if (n === undefined) return; const g = /^(G|P)[XYZ]$/.test(i.dir), d = g ? gdir(i.dir.slice(-1)) : S[n].v, pj = i.dir[0] === 'P' ? Math.abs(V.dot(d, S[n].v)) : 1, o = gs(n), q = V.mul(d, i.p * k * pj); o.q = V.add(o.q, q); sum(V.mul(q, S[n].A)); });
    else if (i.k === 'temp') { if (i.v.slice(1).some(Boolean)) notes.add('Temperature gradients are not considered, only the uniform change.'); i.ids.forEach(id => { const a = M.ix.f.get(id), b = M.ix.s.get(id), o = a !== undefined ? gf(a) : b !== undefined ? gs(b) : null; if (o) o.dT += (i.v[0] || 0) * k; const m = a !== undefined ? F[a].mat : b !== undefined ? S[b].mat : null; if (m && !m.alpha) notes.add('Some materials have no thermal coefficient: their expansion is taken as zero.'); }); }
    else if (i.k === 'text') throw new Error(`${c.combo ? 'The combination' : 'The case'} includes ${i.raw.split(/\s+/).slice(0, 2).join(' ')}, which this analysis does not solve.`);
  }
  return { nodal, frame: fr, shell: sh, tot };
}
function anGet() {
  if (an && an.sapY !== O.sapY) an = null; if (!an) { try { an = anModel(); } catch (e) { an = { sapY: O.sapY, err: e.message, by: new Map() }; } } return an;
}
/* Resultado del caso activo: { err } o { r, ld, st, mx }. Se calcula una vez por caso. */
function anRes() {
  if (!cs || !M) return null; if (cs[0] === 'E') return cs === 'E' ? envRes() : govRes(envRes(), cs.slice(1)); if (anGet().err) return { err: an.err };
  let q = an.by.get(cs); if (q) return q;
  try {
    const notes = new Set(an.notes), ld = anLoads(notes), r = an.an.solve(ld); if (!(r.error < 1e-5)) throw new Error(`The structure is unstable near joint ${N[r.lost] ? N[r.lost].id : '?'}: check supports and releases.`);
    const mx = {}; for (const c in CMP) mx[c] = { hi: 0, lo: 0 };
    const st = F.map((f, i) => { const l = ld.frame.get(i), s = stations(r.end[i], l, f.L); s.forEach(p => { for (const c in CMP) { if (p[c] > mx[c].hi) mx[c] = { ...mx[c], hi: p[c], ih: i }; if (p[c] < mx[c].lo) mx[c] = { ...mx[c], lo: p[c], il: i }; } }); return s; });
    let um = 0, un = 0; N.forEach((_, i) => { const d = Math.hypot(r.u[i * 6], r.u[i * 6 + 1], r.u[i * 6 + 2]); if (d > um) { um = d; un = i; } }); q = { r, ld, st, mx, um, un, uf: -1, notes: [...notes] }; const top = um * (1 + 1e-6); F.forEach((_, i) => deflect(q, i).forEach(v => { const d = Math.hypot(...v.g); if (d > top && d > q.um) { q.um = d; q.uf = i; q.us = v.s; } }));
  } catch (e) { q = { err: e.message }; }
  an.by.set(cs, q); if (an.by.size > 12) an.by.delete(an.by.keys().next().value); return q;
}
/* Abscisas de cálculo: once puntos, los cambios de carga por ambos lados y los cortes nulos, donde el momento es extremo */
function stations(E, l, L) {
  const xs = new Set(), br = new Set(); for (let i = 0; i <= 20; i++) xs.add(L * i / 20); if (l) { l.dist.forEach(d => { xs.add(d.a); xs.add(d.b); }); l.pt.forEach(p => { xs.add(p.a); br.add(p.a); }); }
  const at = (s, left) => ({ s, ...fuerzas(E, l, s, left) }), out = []; [...xs].filter(s => s >= 0 && s <= L).sort((a, b) => a - b).forEach(s => { const p = br.has(s) && s > 0 ? at(s, true) : null; [p, s === L && p ? null : at(s)].forEach(q => { if (!q) return; const w = out[out.length - 1]; if (w && q.s > w.s) { const z = []; ['V2', 'V3'].forEach(c => { if (w[c] * q[c] < 0) z.push(w.s + (q.s - w.s) * w[c] / (w[c] - q[c])); }); z.sort((a, b) => a - b).forEach(s => out.push(at(s))); } out.push(q); }); });
  return out;
}
/* Desplazamientos a lo largo de la barra: traslación de los extremos más la flecha por curvatura */
function deflect(q, i) {
  const f = F[i], st = q.st[i], u = q.r.u, A = an.an.frames[i].f, e = [0, 1].map(k => [0, 1, 2].map(j => u[(k ? f.b : f.a) * 6 + j])), w = [0, 0], t = [0, 0], g = st.map((p, j) => { if (j) { const o = st[j - 1], h = p.s - o.s;[['M3', A.I3, 'V2'], ['M2', A.I2, 'V3']].forEach(([c, I, vc], k) => { const dv = (p[vc] - o[vc]) / A.E / I; const a = o[c] / A.E / I, b = p[c] / A.E / I; w[k] += t[k] * h + h * h * (2 * a + b) / 6 + dv * h ** 3 / 24; t[k] += h * (a + b) / 2 + dv * h * h / 12; }); } return [...w]; }), L = f.L;
  return st.map((p, j) => { const x = p.s / L, d2 = g[j][0] - w[0] * x, d3 = g[j][1] - w[1] * x; return { s: p.s, d2, d3, g: V.add(V.add(V.add(V.mul(e[0], 1 - x), e[1], x), A.ax[1], d2), A.ax[2], d3) }; });
}
const sFac = () => .075 * M.R * RV.k;

/* Dibujo sobre la ventana */
function drawRes(p, x, at, vis, text) {
  const q = anRes(); if (!q) return ['Choose a load case or combination']; if (q.wait) { if (!an || !an.job) envStart(() => { resBar(); draw(); }); return [q.wait]; } if (q.err) return ['No results. ' + esc(q.err)];
  const left = q.env && q.skip.length ? [`<em>${fi(q.skip.length)} of ${fi(q.all)} left out</em>`] : [];
  const c = RV.on;
  if (c === 'def') {
    const k = q.um ? sFac() / q.um : 0, ln = (a) => a.forEach((g, j) => j ? x.lineTo(g[0], g[1]) : x.moveTo(g[0], g[1])); x.strokeStyle = C.act; x.lineWidth = 1; x.globalAlpha = .6; x.beginPath(); const nd = i => p.P(V.add(N[i].p, [q.r.u[i * 6], q.r.u[i * 6 + 1], q.r.u[i * 6 + 2]], k));
    p.sv.forEach(i => { const g = S[i].n.map(nd); ln([...g, g[0]]); }); x.stroke(); x.globalAlpha = 1; x.lineWidth = 2; x.beginPath();
    p.fv.forEach(i => { const f = F[i], a = N[f.a].p, d = V.sub(N[f.b].p, a); ln(deflect(q, i).map(v => p.P(V.add(V.add(a, d, v.s / f.L), v.g, k)))); }); x.stroke();
    if (RV.vals && (q.uf < 0 ? p.nv.includes(q.un) : p.fv.includes(q.uf))) { const f = F[q.uf], g = f ? p.P(V.add(V.add(N[f.a].p, V.sub(N[f.b].p, N[f.a].p), q.us / f.L), deflect(q, q.uf).find(v => v.s === q.us).g, k)) : nd(q.un); text(dz(q.um), g[0] + 8, g[1] - 8, C.act); }
    return [`Maximum displacement: ${dz(q.um)} ${q.uf < 0 ? 'at joint ' + N[q.un].id : `in ${mLink(q.uf)}, at ${L_(q.us, 2)}`}`, `Drawn ${nf(k, k < 10 ? 1 : 0)} times larger`];
  }
  if (c === 'reac') { reactDraw(p, x, at, vis, text, q); return [`In ${uz(0)} and ${uz(1)}, global axes`, ...left]; }
  const [, , le, ej, sd] = CMP[c], ev = q.env && q.comp(c), mx = ev ? ev.mx : q.mx[c], ref = Math.max(mx.hi, -mx.lo); if (ref < 1e-6) return ['All values are zero', ...left];
  const k = sFac() / ref * sd, pos = new Path2D(), neg = new Path2D(), li = new Path2D(), lb = [];
  p.fv.forEach(i => {
    const f = F[i], a = N[f.a].p, d = V.mul(V.sub(N[f.b].p, a), 1 / f.L), n = an.an.frames[i].f.ax[ej];
    (ev ? (ev.one ? [ev.hi] : [ev.hi, ev.lo]).map(v => span(i, v)) : [q.st[i].map(s => ({ s: s.s, v: s[c] }))]).forEach((st, w) => {
      let top = 0; st.forEach(s => { top = Math.max(top, Math.abs(s.v)); }); if (top < ref * 1e-4) return;
      const B = [], T = []; st.forEach(s => { const b = V.add(a, d, s.s); B.push(p.P(b)); T.push(p.P(V.add(b, n, s.v * k))); }); if (B.some(v => isNaN(v[0])) || !B.some(vis) && !T.some(vis)) return;
      li.moveTo(B[0][0], B[0][1]); T.forEach(t => li.lineTo(t[0], t[1])); li.lineTo(B[B.length - 1][0], B[B.length - 1][1]);
      /* Un polígono por tramo de igual signo, con el mismo sentido de giro para que dos diagramas que se cruzan no se anulen */
      let run = null; const close = () => { if (run && run.t.length > 1) { const g = [...run.t, ...run.b.reverse()]; let A = 0; g.forEach((p, n) => { const q = g[(n + 1) % g.length]; A += p[0] * q[1] - p[1] * q[0]; }); if (A < 0) g.reverse(); const P = run.s > 0 ? pos : neg; g.forEach((p, n) => n ? P.lineTo(p[0], p[1]) : P.moveTo(p[0], p[1])); } run = null; };
      const push = (s, b, t) => { if (!run) run = { s, b: [], t: [] }; run.b.push(b); run.t.push(t); };
      if (RV.fill) { for (let j = 0; j < st.length; j++) { const v = st[j].v, g = Math.sign(v); if (run && g && run.s && g !== run.s) { const u = st[j - 1].v, t = u / (u - v), m = [0, 1].map(z => B[j - 1][z] + (B[j][z] - B[j - 1][z]) * t); push(0, m, m); close(); push(g, m, m); } if (run && !run.s) run.s = g; push(g, B[j], T[j]); if (!g && run.s) { close(); push(0, B[j], T[j]); } } close(); }
      else for (let j = 1; j < st.length; j++) { li.moveTo(B[j][0], B[j][1]); li.lineTo(T[j][0], T[j][1]); }
      const eB = B[B.length - 1], len = Math.hypot(eB[0] - B[0][0], eB[1] - B[0][1]); let ex = eB[1] - B[0][1], ey = B[0][0] - eB[0]; if (ey > 0) { ex = -ex; ey = -ey; } const el = len || 1; /* normal a la barra en pantalla, para diagramas vistos de canto */
      const gt = (a, b) => ev && !ev.one ? (w ? a < b - 1e-9 * ref : a > b + 1e-9 * ref) : Math.abs(a) > Math.abs(b) * (1 + 1e-9), main = RV.vals === 'main', min = main ? .04 : .02; /* de cerca, también los extremos de la barra */
      let m = 0; st.forEach((s, j) => { if (gt(s.v, st[m].v)) m = j; }); (main && len < 170 ? [m] : [...new Set([m, 0, st.length - 1])]).forEach((j, r) => { const v = st[j].v; if (Math.abs(v) > ref * min && (!r || Math.abs(v - st[m].v) > ref * min)) lb.push([Math.abs(v) - (r ? ref : 0), v, T[j], B[j], ex / el, ey / el]); });
    });
  });
  if (RV.fill) { x.globalAlpha = .5; x.fillStyle = C.pos; x.fill(pos); x.fillStyle = C.neg; x.fill(neg); x.globalAlpha = 1; } x.lineWidth = 1.1; x.strokeStyle = C.ink; if (RV.fill) { x.globalAlpha = .55; x.stroke(li); x.globalAlpha = 1; } else { x.strokeStyle = C.act; x.stroke(li); }
  if (RV.vals) lb.sort((a, b) => b[0] - a[0]).slice(0, 600).forEach(([, v, t, b, nx, ny]) => { let dx = t[0] - b[0], dy = t[1] - b[1], w = Math.hypot(dx, dy); if (w < 3) [dx, dy, w] = [nx, ny, 1]; text(fz(v, le), t[0] + dx / w * 20, t[1] + dy / w * 11, v > 0 ? C.pos : C.neg, 1); });
  const ext = (t, v, i, k) => `${t} ${fz(v, le)}${i === undefined ? '' : ` in ${mLink(i)}${ev ? ', ' + q.list[k].name : ''}`}`;
  return [`In ${uz(le)}`, ext('Maximum', mx.hi, mx.ih, mx.kh), ext('Minimum', mx.lo, mx.il, mx.kl), ...left];
}
/* Reacción de un nudo en ejes globales de STAAD */
const reacOf = (q, i) => { const a = q.r.react, o = i * 6; return [...ax.from([a[o], a[o + 1], a[o + 2]]), ...ax.from([a[o + 3], a[o + 4], a[o + 5]])]; };
const RL = ['FX', 'FY', 'FZ', 'MX', 'MY', 'MZ'];
const supNodes = () => [...M.supports.keys()].map(id => M.ix.n.get(id)).filter(i => i !== undefined);
function reactDraw(p, x, at, vis, text, q) {
  if (q.env) { const on = new Set(p.nv), e = q.react(), sup = supNodes(), up = M.zUp ? 2 : 1, top = [0, 1].map(m => Math.max(...sup.map((_, n) => Math.max(...[0, 1, 2].map(j => Math.max(e.hi[n * 6 + m * 3 + j], -e.lo[n * 6 + m * 3 + j]))))));
    return sup.map((i, n) => [i, n]).sort((a, b) => e.hi[b[1] * 6 + up] - e.hi[a[1] * 6 + up]).forEach(([i, n]) => { const c = at(i); if (on.has(i) && vis(c)) tagBox(p, x, c, RL.map((t, j) => { const h = e.hi[n * 6 + j], l = e.lo[n * 6 + j]; return Math.max(h, -l) > Math.max(1e-6, top[+(j > 2)] * 1e-4) ? `${t}  ${fz(l, +(j > 2))} to ${fz(h, +(j > 2))}` : ''; }).filter(Boolean)); }); }
  const on = new Set(p.nv), l = supNodes().map(i => [i, reacOf(q, i)]); let mF = 0, mM = 0; l.forEach(([, r]) => r.forEach((v, j) => { if (j < 3) mF = Math.max(mF, Math.abs(v)); else mM = Math.max(mM, Math.abs(v)); }));
  l.sort((a, b) => Math.hypot(...b[1].slice(0, 3)) - Math.hypot(...a[1].slice(0, 3))).forEach(([i, r]) => {
    if (!on.has(i)) return; const c = at(i); if (!vis(c)) return;
    if (RV.react === 'table') { const s = r.map((v, j) => Math.abs(v) > (j < 3 ? mF : mM) * 1e-4 && Math.abs(v) > 1e-6 ? `${RL[j]} = ${fz(v, j < 3 ? 0 : 1)}` : '').filter(Boolean); return tagBox(p, x, c, s); }
    r.forEach((v, j) => {
      if (Math.abs(v) < (j < 3 ? mF : mM) * .002 || Math.abs(v) < 1e-6) return; const d = V.mul(gdir('XYZ'[j % 3]), Math.sign(v));
      if (j < 3) { const L = (18 + 34 * Math.abs(v) / mF) * RV.k, h = dirPx(p, 0, d, L); x.lineWidth = 2; if (Math.hypot(...h) < 5) { x.strokeStyle = C.sup; x.beginPath(); x.arc(c[0], c[1], 6, 0, 7); x.stroke(); if (RV.vals) text(fz(Math.abs(v), 0), c[0] + 9, c[1] - 9, C.sup); return; } const b = [c[0] - h[0], c[1] - h[1]]; arrow(x, b, h, C.sup, 7); if (RV.vals) text(fz(Math.abs(v), 0), b[0] - h[0] / L * 14, b[1] - h[1] / L * 9, C.sup, 1); }
      else { x.strokeStyle = C.sup; x.lineWidth = 1.8; x.beginPath(); x.arc(c[0], c[1], 12 + (j - 3) * 3, -2.4, 1.4); x.stroke(); if (RV.vals) text(`${RL[j]} ${fz(v, 1)}`, c[0] + 18, c[1] + 6 + (j - 3) * 14, C.sup); }
    });
  });
}
function tagBox(p, x, c, s) { /* recuadro de reacciones por nudo; no tapa a otro ya dibujado */
  if (!s.length) return; const w = Math.max(...s.map(t => x.measureText(t).width)) + 12, h = s.length * 15 + 6, a = c[0] - w / 2, b = c[1] + 14, u = p.tags || (p.tags = []); if (u.some(r => a < r[0] + r[2] + 3 && a + w + 3 > r[0] && b < r[1] + r[3] + 3 && b + h + 3 > r[1])) { p.cut = true; return; } u.push([a, b, w, h]);
  x.globalAlpha = .92; x.fillStyle = C.pane; x.fillRect(a, b, w, h); x.globalAlpha = 1; x.strokeStyle = C.sup; x.lineWidth = 1; x.strokeRect(a, b, w, h); x.fillStyle = C.ink; s.forEach((t, j) => x.fillText(t, a + 6, b + 11 + j * 15));
}
/* Valor del componente en el punto de la barra bajo el cursor */
function resAt(o, q, at) {
  const r = RV.on && cs && anRes(); if (!r || r.err) return '';
  if (r.env && o.k === 'n') { const n = supNodes().indexOf(o.i); if (n < 0) return ''; const e = r.react(); return RL.map((t, j) => Math.max(e.hi[n * 6 + j], -e.lo[n * 6 + j]) > 1e-6 ? `${t} ${fz(e.lo[n * 6 + j], +(j > 2))} to ${fz(e.hi[n * 6 + j], +(j > 2))}` : '').filter(Boolean).join('  '); }
  if (o.k === 'n') { if (RV.on === 'def') { const u = r.r.u, d = ax.from([u[o.i * 6], u[o.i * 6 + 1], u[o.i * 6 + 2]]); return d.map((v, k) => `U${'XYZ'[k]} ${dz(v)}`).join('  '); } if (M.supports.has(N[o.i].id)) return reacOf(r, o.i).map((v, j) => Math.abs(v) > 1e-6 ? `${RL[j]} ${fz(v, j < 3 ? 0 : 1)}` : '').filter(Boolean).join('  '); return ''; }
  if (o.k !== 'f' || !CMP[RV.on]) return ''; const f = F[o.i], a = at(f.a), b = at(f.b), dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), le = CMP[RV.on][2];
  if (r.env) { const e = envAt(r, RV.on, o.i, t * f.L); if (r.one) return `${RV.on} = ${fz(e.hi, le)} ${uz(le)} (${e.kh.name}) at ${L_(t * f.L, 2)}`; return `${RV.on} max. ${fz(e.hi, le)} (${e.kh.name}), min. ${fz(e.lo, le)} (${e.kl.name}) ${uz(le)} at ${L_(t * f.L, 2)}`; }
  const v = fuerzas(r.r.end[o.i], r.ld.frame.get(o.i), t * f.L)[RV.on];
  return `${RV.on} = ${fz(v, CMP[RV.on][2])} ${uz(CMP[RV.on][2])} at ${L_(t * f.L, 2)}`;
}

/* Activa un resultado. La primera vez puede tardar en modelos grandes. */
function showRes(k) {
  if (!M) return; if (k && !cs) { const c = [...M.combos.map(c => 'C' + c.id), ...M.loads.map(l => l.id)][0]; if (!c) return toast('The model has no load cases.'); cs = c; $('#case').value = c; }
  if (k === 'reac' && cs[0] === 'E' && cs !== 'E') { cs = 'E'; $('#case').value = cs; }
  if (k === 'def' && cs[0] === 'E') { toast('An envelope has no single deformed shape. Choose a case or combination.'); if (RV.on === 'def' || !RV.on) k = 'M3'; else return; }
  if (!k && cs[0] === 'E') { cs = ''; $('#case').value = ''; }
  const go = () => { const was = RV.on; RV.on = k; if (k && cs[0] === 'E') { resBar(); syncTools(); if (!was) rebuild(); return envStart(() => { resBar(); draw(); }); } if (k) { const q = anRes(); if (q && q.err) toast('No results. ' + q.err); } resBar(); syncTools(); if (!was !== !k) rebuild(); else draw(); };
  if (k && cs[0] !== 'E' && !an && N.length > 1200) { toast('Analyzing the model…'); setTimeout(() => { go(); const q = anRes(); if (q && !q.err) $('#toast').classList.remove('on'); }, 60); } else go();
}
function resBar() {
  const b = $('#resbar'); b.hidden = !RV.on; if (!RV.on) return; const q = anRes(), n = q && q.notes ? q.notes : [];
  b.innerHTML = [['def', 'Deformed shape'], ['reac', 'Reactions'], ...Object.keys(CMP).map(c => [c, CMP[c][1]])].map(([k, t]) => `<button type="button" data-r="${k}" aria-pressed="${RV.on === k}" data-tip="${CMP[k] ? CMP[k][0] : t}">${t}</button>`).join('') + `<i></i><button type="button" data-r="opt">Options…</button>${RV.on === 'def' ? '' : '<button type="button" data-r="tab">Table…</button>'}<button type="button" data-r="env" ${cs[0] === 'E' ? 'class="now"' : ''}>Envelope…</button><button type="button" data-r="gov">Governing cases…</button><button type="button" data-r="exp">Export…</button><button type="button" class="sco" data-r="alc">Analysis scope${n.length ? ` (${n.length === 1 ? '1 note' : n.length + ' notes'})` : ''}</button><button type="button" data-r="" aria-label="Remove results" data-tip="Remove results" data-key="F4">${ICO.x}</button>`;
  b.onclick = e => { const t = e.target.closest('button'); if (!t) return; const r = t.dataset.r; r === 'alc' ? dlgScope(n) : r === 'opt' ? dlgRes() : r === 'tab' ? (RV.on === 'reac' ? dlgReac() : dlgForces()) : r === 'env' ? dlgEnv() : r === 'gov' ? dlgGov() : r === 'exp' ? dlgExport() : showRes(r); };
}
function dlgScope(n) {
  const d = $('#dlg'), ul = l => `<ul>${l.map(t => `<li>${t}</li>`).join('')}</ul>`; d.onclose = null; d.classList.remove('wide');
  d.innerHTML = `<h2>Analysis scope</h2><form class="f" method="dialog"><p>The .std file does not store results. These are computed by the viewer; compare them with STAAD or SAP2000 before using them in a design.</p>${n.length ? `<h3>In this case</h3>${ul(n.map(esc))}` : ''}<h3>How it is computed</h3>${ul(['Linear static analysis, without P-delta or nonlinear effects.', 'Members include shear deformation, and plates work in bending and membrane action.', 'Deflection between the ends of a member is due to bending only.', 'The shapes used in the sample model have AISC table properties. All others are computed from the estimated outline.', 'It does not solve response spectra, static seismic loads, SRSS or ABS combinations, or continuous elastic supports.', 'It does not consider MEMBER OFFSET, partial releases or stiffness reductions.', 'It does not show plate stresses.', 'Envelopes combine the results of each load case. They are checked at the ends of 20 equal parts of each member and where loads start, end or act.'])}<h3>Sign convention</h3>${ul(['Local axes 1, 2 and 3 and the SAP2000 convention: axial tension is positive, positive M3 compresses the +2 face and positive M2 compresses the +3 face.', 'Moments are drawn on the tension side. Blue is positive and red is negative.', 'Reactions are given in the STAAD global axes.'])}<div class="btns"><button class="btn pri">Close</button></div></form>`; d.showModal();
}
const caseOpts = () => $('#case').innerHTML.replace(/<option value="">[^<]*<\/option>/, '');
/* Ventana de opciones, con los mismos campos de «Display Frame Forces» de SAP2000 */
function dlgRes() {
  if (!M) return; const d = $('#dlg'), rad = (n, v, t, on) => `<label><input type="radio" name="${n}" value="${v}" ${on ? 'checked' : ''}>${t}</label>`, on = RV.on || 'M3'; d.onclose = null; d.classList.remove('wide');
  d.innerHTML = `<h2>Display member forces</h2><form class="f sol" method="dialog"><label class="full">Case or combination <select id="q-c">${caseOpts()}</select></label>
  <fieldset class="full"><legend>Member component</legend><div class="g3">${['P', 'V2', 'M2', 'T', 'V3', 'M3'].map(c => rad('q-k', c, `${CMP[c][0]}${' (' + CMP[c][1] + ')'}`, on === c)).join('')}</div></fieldset>
  <fieldset class="full"><legend>Joints</legend><div class="g3">${rad('q-k', 'def', 'Deformed shape', on === 'def')}${rad('q-k', 'reac', 'Reactions', on === 'reac')}</div></fieldset>
  <fieldset><legend>Diagram options</legend>${rad('q-f', '1', 'Filled', RV.fill)}${rad('q-f', '', 'Lines only', !RV.fill)}</fieldset>
  <fieldset><legend>Reactions as</legend>${rad('q-r', 'arrow', 'Arrows', RV.react === 'arrow')}${rad('q-r', 'table', 'Values at each joint', RV.react === 'table')}</fieldset>
  <label class="full">Values <select id="q-v"><option value="main">Main values, without crowding</option><option value="all">All that fit</option><option value="">None</option></select></label>
  <label class="full">Scale factor <input type="text" id="q-s" inputmode="decimal" value="${nf(RV.k)}"></label>
  <div class="btns full"><button class="btn pri" value="ok">OK</button><button class="btn" type="button" id="q-a">Apply</button><button class="btn" value="no">Cancel</button></div></form>`;
  $('#q-c').value = cs || [...$('#q-c').options].find(o => o.value[0] !== 'E')?.value || ''; $('#q-v').value = RV.vals; const val = n => d.querySelector(`[name=${n}]:checked`).value;
  const go = () => { RV.fill = !!val('q-f'); RV.vals = $('#q-v').value; RV.react = val('q-r'); const k = parseFloat($('#q-s').value.replace(',', '.')); RV.k = k > 0 ? Math.min(20, k) : 1; cs = $('#q-c').value; $('#case').value = cs; showRes(val('q-k')); };
  $('#q-a').onclick = go; d.querySelector('form').onsubmit = e => { if (!e.submitter || e.submitter.value === 'ok') go(); }; d.showModal();
}
/* Tabla de reacciones con su suma frente a la carga aplicada */
function dlgReac() {
  const q = anRes(); if (!q || q.err) return toast(q ? q.wait || 'No results. ' + q.err : 'Choose a load case.'); if (q.env) return tableDlg('Support reactions', reactTable(q)); const d = $('#dlg'), c = curCase(), R = supNodes().map(i => [N[i].id, reacOf(q, i)]).sort((a, b) => a[0] - b[0]), s = [0, 1, 2].map(k => R.reduce((t, r) => t + r[1][k], 0)), a = ax.from(q.ld.tot), row = (h, v) => `<tr><th>${h}</th>${v.map((x, j) => `<td>${x === '' ? '' : fz(x, j < 3 ? 0 : 1)}</td>`).join('')}</tr>`; d.onclose = null; d.classList.add('wide');
  d.innerHTML = `<h2>Support reactions</h2><form class="f" method="dialog"><p>${esc((c.combo ? 'Combination ' : 'Case ') + c.id + ' ' + c.title)}. Forces in ${uz(0)} and moments in ${uz(1)}, global axes.</p><div class="tw"><table class="num"><thead><tr><th>Joint</th>${RL.map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${R.slice(0, 2000).map(([id, r]) => row(id, r)).join('')}</tbody><tfoot>${row('Sum', [...s, '', '', ''])}${row('Load', [...a, '', '', ''])}</tfoot></table></div><div class="btns"><button class="btn pri">Close</button><button class="btn" type="button" id="q-x">Copy table for Excel</button></div></form>`;
  $('#q-x').onclick = () => copy([['Joint', ...RL.map((t, j) => `${t} (${uz(j < 3 ? 0 : 1)})`)], ...R.map(([id, r]) => [id, ...r.map((v, j) => xl(+(v / U[1] / (j < 3 ? 1 : U[2])).toFixed(4)))])].map(r => r.join('\t')).join('\n')); d.onclose = () => { d.classList.remove('wide'); d.onclose = null; }; d.showModal();
}
/* ---------- Envolventes ----------
   El análisis es lineal: se resuelve una vez cada caso de carga y las combinaciones salen de sumar esos resultados. */
const GOV = [...Object.keys(CMP).flatMap(c => [[c + '+', c + ' max.'], [c + '-', c + ' min.']]), ['MR', 'M resultant max.']];
const ENV = { txt: '' }; /* '' = todas las combinaciones, 'L' = casos de carga, o números y rangos */
function envPick(txt = ENV.txt) {
  if (txt === 'L' || (!txt && !M.combos.length)) return M.loads.map(l => ({ c: l, name: 'case ' + l.id })); if (!txt) return M.combos.map(c => ({ c, name: 'comb. ' + c.id }));
  const r = [...txt.matchAll(/(\d+)(?:\s*(?:to|-|–)\s*(\d+))?/gi)].map(m => [+m[1], +(m[2] || m[1])]).map(([a, b]) => [Math.min(a, b), Math.max(a, b)]); return M.combos.filter(c => r.some(([a, b]) => +c.id >= a && +c.id <= b)).map(c => ({ c, name: 'comb. ' + c.id }));
}
const envName = () => { const n = envPick().length, l = ENV.txt === 'L' || (!ENV.txt && !M.combos.length); return `Envelope of ${ENV.txt && !l ? '' : 'all '}${fi(n)} ${l ? 'load cases' : 'combinations'}${ENV.txt && !l ? ' (' + ENV.txt + ')' : ''}`; };
/* Factor de cada caso de carga en una combinación, o el motivo por el que no es una suma */
function flat(c) {
  const f = new Map(); let why = ''; const add = (c, k, d) => { if (d > 6) return; if (!c.combo) f.set(c.id, (f.get(c.id) || 0) + k); else if (c.how) why = `type ${c.how}`; else c.items.forEach(([id, x]) => { const l = M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id); if (l) add(l, k * x, d + 1); else why = `case ${id} does not exist`; }); }; add(c, 1, 0); return { f, why };
}
/* Resuelve los casos que faltan, uno por turno para no congelar la página, y luego llama a `done` */
function envStart(done) {
  if (envRes().ready || an && an.err) return done(); if (an && an.job) return an.job.push(done);
  const say = t => { toast(t); clearTimeout(tt); }; if (!an) say('Analyzing the model…');
  setTimeout(() => {
    if (!M) return; const A = anGet(); if (A.err) { $('#toast').classList.remove('on'); toast('No results. ' + A.err); return done(); } if (A.job) return A.job.push(done); A.job = [done];
    if (!A.prim) { /* abscisas comunes a todos los casos */
      A.prim = new Map(); A.lds = new Map(); M.loads.forEach(l => { const notes = new Set(); try { A.lds.set(l.id, { ld: anLoads(notes, l.id), notes }); } catch (e) { A.prim.set(l.id, { err: e.message }); } });
      const off = [0], s = [], left = []; F.forEach((f, i) => { const xs = new Set(), br = new Set(); for (let j = 0; j <= 20; j++) xs.add(f.L * j / 20); A.lds.forEach(({ ld }) => { const l = ld.frame.get(i); if (!l) return; (l.dist || []).forEach(d => { xs.add(d.a); xs.add(d.b); }); (l.pt || []).forEach(p => { xs.add(p.a); br.add(p.a); }); }); [...xs].filter(v => v >= 0 && v <= f.L).sort((a, b) => a - b).forEach(v => { if (br.has(v) && v > 0) { s.push(v); left.push(1); if (v === f.L) return; } s.push(v); left.push(0); }); off.push(s.length); }); A.g = { off, s, left };
    }
    const need = new Set(); envPick().forEach(({ c }) => flat(c).f.forEach((_, id) => { if (!A.prim.has(id)) need.add(id); })); const ids = [...need]; let n = 0;
    const step = () => {
      if (an !== A) return; if (n === ids.length) { const j = A.job; A.job = null; $('#toast').classList.remove('on'); return envRes().ready ? j.forEach(f => f()) : envStart(() => j.forEach(f => f())); }
      A.at = `Solving load case ${n + 1} of ${ids.length}…`; say(A.at); draw(); setTimeout(() => { if (an !== A) return; envCase(A, ids[n++]); step(); }, 16);
    }; step();
  }, 40);
}
function envCase(A, id) {
  const { ld, notes } = A.lds.get(id), r = A.an.solve(ld); if (!(r.error < 1e-5)) return A.prim.set(id, { err: `The structure is unstable near joint ${N[r.lost] ? N[r.lost].id : '?'}: check supports and releases.` });
  const g = A.g, v = {}, sup = supNodes(), react = new Float64Array(sup.length * 6); for (const c in CMP) v[c] = new Float64Array(g.s.length); F.forEach((_, i) => { const l = ld.frame.get(i); for (let j = g.off[i]; j < g.off[i + 1]; j++) { const q = fuerzas(r.end[i], l, g.s[j], !!g.left[j]); for (const c in CMP) v[c][j] = q[c]; } }); sup.forEach((i, n) => react.set(reacOf({ r }, i), n * 6)); A.prim.set(id, { v, react, notes });
}
function envRes() {
  if (!an || an.sapY !== O.sapY) return { err: 'The envelope is not ready yet.', wait: 'Analyzing the model…' }; if (an.err) return { err: an.err }; if (an.env && an.env.key === ENV.txt) return an.env;
  const wait = { err: 'The envelope is not ready yet.', wait: an.at || 'Analyzing the model…' }; if (!an.prim || an.job) return wait;
  const all = envPick(), list = [], skip = [], why = new Map(), notes = new Set(an.notes); if (!all.length) return { err: 'The envelope has no combinations.', ready: true };
  for (const o of all) {
    const { f, why: w } = flat(o.c), t = []; let bad = w; for (const [id, k] of f) { const p = an.prim.get(id); if (!p) return wait; if (p.err) bad = bad || p.err.replace(/^The case includes/, 'They include'); else { if (k) t.push([p, k]); p.notes.forEach(n => notes.add(n)); } }
    if (bad) { skip.push(o); why.set(bad, (why.get(bad) || 0) + 1); } else list.push({ name: o.name, c: o.c, t });
  }
  const out = [...why].map(([w, n]) => `${fi(n)} of ${fi(all.length)} combinations are not in the envelope. ${w[0].toUpperCase() + w.slice(1)}${/\.$/.test(w) ? '' : '.'}`); if (!list.length) return { err: out.join(' '), ready: true };
  /* Máximo y mínimo de cada posición, con la combinación que los produce */
  const scan = (n, get) => {
    const hi = new Float64Array(n).fill(-Infinity), lo = new Float64Array(n).fill(Infinity), kh = new Int32Array(n), kl = new Int32Array(n), t = new Float64Array(n);
    list.forEach((o, k) => { t.fill(0); for (const [p, f] of o.t) { const v = get(p); for (let i = 0; i < n; i++) t[i] += f * v[i]; } for (let i = 0; i < n; i++) { const v = t[i]; if (v > hi[i]) { hi[i] = v; kh[i] = k; } if (v < lo[i]) { lo[i] = v; kl[i] = k; } } }); return { hi, lo, kh, kl };
  };
  const by = {}; let rc = null; return an.env = {
    env: true, ready: true, key: ENV.txt, list, skip, all: all.length, notes: [...out, ...notes],
    comp(c) { if (by[c]) return by[c]; const g = an.g, e = by[c] = scan(g.s.length, p => p.v[c]), mx = e.mx = { hi: 0, lo: 0 }; F.forEach((_, i) => { for (let j = g.off[i]; j < g.off[i + 1]; j++) { if (e.hi[j] > mx.hi) Object.assign(mx, { hi: e.hi[j], ih: i, kh: e.kh[j] }); if (e.lo[j] < mx.lo) Object.assign(mx, { lo: e.lo[j], il: i, kl: e.kl[j] }); } }); return e; },
    react() { return rc || (rc = scan(supNodes().length * 6, p => p.react)); },
    /* Valor de una componente en una posición para una combinación dada: así se leen los concomitantes */
    at(c, j, k) { let t = 0; for (const [p, f] of list[k].t) t += f * p.v[c][j]; return t; },
    reactAt(j, k) { let t = 0; for (const [p, f] of list[k].t) t += f * p.react[j]; return t; },
    /* Momento resultante √(M2² + M3²): su máximo no sale de los máximos por separado */
    mres() { if (by.MR) return by.MR; const n = an.g.s.length, hi = new Float64Array(n).fill(-1), kh = new Int32Array(n), a = new Float64Array(n), b = new Float64Array(n); list.forEach((o, k) => { a.fill(0); b.fill(0); for (const [p, f] of o.t) { const u = p.v.M2, v = p.v.M3; for (let i = 0; i < n; i++) { a[i] += f * u[i]; b[i] += f * v[i]; } } for (let i = 0; i < n; i++) { const v = Math.sqrt(a[i] * a[i] + b[i] * b[i]); if (v > hi[i]) { hi[i] = v; kh[i] = k; } } }); return by.MR = { hi, kh }; }
  };
}
const span = (i, v) => { const g = an.g, o = []; for (let j = g.off[i]; j < g.off[i + 1]; j++) o.push({ s: g.s[j], v: v[j] }); return o; };
/* Envolvente en la abscisa s de una barra; entre posiciones calculadas interpola */
function envAt(q, c, i, s) {
  const g = an.g, e = q.comp(c); let j = g.off[i]; const z = g.off[i + 1] - 1; while (j < z && g.s[j] < s) j++; const a = Math.max(g.off[i], j - 1), d = g.s[j] - g.s[a], t = d > 0 ? (s - g.s[a]) / d : 1, m = t < .5 ? a : j, mix = v => v[a] + (v[j] - v[a]) * t; return { hi: mix(e.hi), lo: mix(e.lo), kh: q.list[e.kh[m]], kl: q.list[e.kl[m]] };
}
/* ---------- Casos que gobiernan ----------
   Cualquier número de combinaciones se reduce a estos casos. Cada uno conserva las demás fuerzas de su misma combinación y sección. */
const crit = (q, k) => k === 'MR' ? { v: q.mres().hi, k: q.mres().kh, s: 1 } : k.endsWith('+') ? { v: q.comp(k.slice(0, -1)).hi, k: q.comp(k.slice(0, -1)).kh, s: 1 } : { v: q.comp(k.slice(0, -1)).lo, k: q.comp(k.slice(0, -1)).kl, s: -1 };
/* La envolvente vista por uno de esos casos: en cada sección, los valores de la combinación que da ese extremo */
function govRes(q, key) {
  if (!q.env) return q; const S = q.sub || (q.sub = {}); if (S[key]) return S[key]; const by = {};
  return S[key] = { ...q, one: true, comp(c) { if (by[c]) return by[c]; const { k } = crit(q, key), n = k.length, v = new Float64Array(n), mx = { hi: 0, lo: 0 }, g = an.g; for (let j = 0; j < n; j++) v[j] = q.at(c, j, k[j]); F.forEach((_, i) => { for (let j = g.off[i]; j < g.off[i + 1]; j++) { if (v[j] > mx.hi) Object.assign(mx, { hi: v[j], ih: i, kh: k[j] }); if (v[j] < mx.lo) Object.assign(mx, { lo: v[j], il: i, kl: k[j] }); } }); return by[c] = { hi: v, lo: v, kh: k, kl: k, mx, one: true }; } };
}
const FC = Object.keys(CMP), isCol = i => orient(F[i]) !== 'Horizontal members';
/* Casos que gobiernan un conjunto de barras: [caso, barra, posición, combinación, fuerzas concomitantes, momento resultante] */
function govern(q, ids) {
  const g = an.g, top = {}; FC.forEach(c => { const m = q.comp(c).mx; top[c] = Math.max(m.hi, -m.lo); }); const all = (j, k) => { const v = {}; FC.forEach(c => v[c] = q.at(c, j, k)); v.MR = Math.hypot(v.M2, v.M3); return v; };
  return GOV.map(([key, name]) => {
    const { v, k, s } = crit(q, key), c = key === 'MR' ? 'MR' : key.slice(0, -1), tol = 1e-7 * (c === 'MR' ? Math.max(top.M2, top.M3) : top[c]), pool = key === 'MR' ? ids.filter(i => { if (!isCol(i)) return false; const e = q.comp('P'); for (let j = g.off[i]; j < g.off[i + 1]; j++) if (Math.max(e.hi[j], -e.lo[j]) > 1e-4 * top.P) return true; return false; }) : ids;
    let b = null; const second = f => /^M/.test(c) ? Math.abs(f.P) : f.MR; /* en empate, la sección con más momento, o con más axial si el caso es de momento */
    pool.forEach(i => { for (let j = g.off[i]; j < g.off[i + 1]; j++) { const d = b ? (v[j] - b.v) * s : 1; if (!b || d > tol) b = { i, j, k: k[j], v: v[j], f: null }; else if (d >= -tol && v[j]) { b.f = b.f || all(b.j, b.k); const f = all(j, k[j]); if (second(f) > second(b.f) * (1 + 1e-9)) b = { i, j, k: k[j], v: b.v, f }; } } });
    return b && Math.max(top[c === 'MR' ? 'M3' : c], c === 'MR' ? top.M2 : 0) > 1e-9 ? { key, c, name, i: b.i, s: g.s[b.j], k: b.k, f: b.f || all(b.j, b.k) } : null;
  }).filter(Boolean);
}
let govBy = 'sec';
const GBY = { sec: 'Section', grp: 'Group', bar: 'Member', sup: 'Support' };
function govSets() {
  const some = sel.f.includes(1), ok = i => !some || sel.f[i]; if (govBy === 'bar') return F.map((f, i) => i).filter(ok).map(i => [F[i].id, [i]]);
  return [...setRows()[govBy]].map(([n, o]) => [n, (o.f || []).filter(ok)]).filter(o => o[1].length);
}
function govTable(q) {
  const num = k => q.list[k].name.replace(/^\D+/, ''), used = new Set(), at = s => +(s / U[2]).toFixed(3), rows = [], base = { warn: envWarn(q) }, tail = () => ` ${fi(q.list.length)} ${q.list.length === 1 ? 'case reduces' : 'cases reduce'} to ${fi(used.size)} that ${used.size === 1 ? 'governs' : 'govern'}.`;
  if (govBy === 'sup') {
    const e = q.react(), sup = supNodes().map((i, n) => [N[i].id, i, n]).filter(([, i]) => !sel.n.includes(1) || sel.n[i]).sort((a, b) => a[0] - b[0]); sup.forEach(([id, , n]) => RL.forEach((t, c) => { const o = n * 6; if (Math.max(e.hi[o + c], -e.lo[o + c]) < 1e-6) return; [['max.', e.kh], ['min.', e.kl]].forEach(([w, k]) => { const m = k[o + c]; used.add(m); rows.push([id, `${t} ${w}`, num(m), ...RL.map((_, j) => [q.reactAt(o + j, m), +(j > 2), '', j === c])]); }); }));
    return { ...base, used, head: ['Joint', 'Case', 'Comb.', ...RL], rows, note: `${envName()}. Reactions in ${uz(0)} and ${uz(1)}, global axes.${sel.n.includes(1) ? ' Selected joints only.' : ''}${tail()}` };
  }
  govSets().forEach(([n, ids]) => govern(q, ids).forEach(r => { used.add(r.k); rows.push([n, r.name, ...(govBy === 'bar' ? [] : [String(F[r.i].id)]), at(r.s), num(r.k), ...FC.map(c => [r.f[c], CMP[c][2], '', c === r.c]), r.key === 'MR' || isCol(r.i) ? [r.f.MR, 1, '', r.c === 'MR'] : '']); }));
  return { ...base, used, rows, head: [GBY[govBy], 'Case', ...(govBy === 'bar' ? [] : ['Member']), 'at', 'Comb.', ...FC, 'M res.'], note: `${envName()}. Forces in ${uz(0)} and ${uz(1)}, positions in ${U[4]} from the start joint.${sel.f.includes(1) ? ' Selected members only.' : ''}${tail()}` };
}
function dlgGov() {
  if (!M) return; if (!M.loads.length) return toast('The model has no load cases.');
  envStart(() => {
    const q = envRes(); if (q.err) return toast('No results. ' + q.err); const d = $('#dlg'), max = 600; if (d.open) return; let t; d.classList.add('wide', 'xl'); d.onclose = () => { d.classList.remove('wide', 'xl'); d.onclose = null; };
    d.innerHTML = `<h2>Governing cases</h2><form class="f" method="dialog"><p>Each row takes one maximum or minimum, in bold, with the other forces of the same combination at the same section. Columns with axial force add the largest resultant moment, √(M2² + M3²).</p><div class="dgt"><label>By <select id="v-b">${Object.entries(GBY).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div><p id="v-n"></p>${envWarn(q) ? `<p class="warn">${esc(envWarn(q))}</p>` : ''}<div class="tw" id="v-t"></div><div class="btns"><button class="btn pri" autofocus>Close</button><button class="btn" type="button" id="v-x">Copy table for Excel</button><button class="btn" type="button" id="v-l">Copy list of combinations</button><button class="btn" type="button" id="v-e">Change combinations…</button><button class="btn" type="button" id="v-p">Print or save as PDF</button></div></form>`;
    const paint = () => { t = govTable(q); $('#v-n').textContent = t.note + (t.rows.length > max ? ` Showing the first ${max} of ${fi(t.rows.length)} rows; the copy includes them all.` : ''); $('#v-t').innerHTML = tableHtml(t, max); }; $('#v-b').value = govBy; $('#v-b').onchange = e => { govBy = e.target.value; paint(); };
    $('#v-x').onclick = () => copy(tableText(t)); $('#v-l').onclick = () => copy([...t.used].map(k => +q.list[k].c.id).sort((a, b) => a - b).join(' ')); $('#v-e').onclick = () => { d.close(); setTimeout(dlgEnv); }; $('#v-p').onclick = () => { d.close(); report({ gov: true }); }; paint(); d.showModal();
  });
}
function dlgEnv() {
  if (!M) return; if (!M.loads.length) return toast('The model has no load cases.'); const d = $('#dlg'), nc = M.combos.length, L = ENV.txt === 'L' || !nc, kind = L ? 'L' : ENV.txt ? 'R' : 'A'; d.onclose = null; d.classList.remove('wide');
  const rad = (v, t, off) => `<label><input type="radio" name="n-k" value="${v}" ${v === kind ? 'checked' : ''} ${off ? 'disabled' : ''}>${t}</label>`;
  d.innerHTML = `<h2>Envelope</h2><form class="f" method="dialog"><p>Largest and smallest value at each point, with the combination that produces it.</p>${rad('A', `All combinations (${fi(nc)})`, !nc)}${rad('R', 'Combinations by number', !nc)}<input type="text" id="n-t" autocomplete="off" aria-label="Combination numbers" ${nc ? `placeholder="For example, ${esc(M.combos[0].id)} to ${esc(M.combos[Math.floor((nc - 1) / 2)].id)}"` : 'disabled'} value="${kind === 'R' ? esc(ENV.txt) : ''}">${rad('L', `Load cases, one at a time (${fi(M.loads.length)})`)}<p id="n-c" role="status"></p><p>Strength and service combinations are usually enveloped separately.</p><div class="btns"><button class="btn pri" value="ok" id="n-ok">Show envelope</button><button class="btn" value="no">Cancel</button></div></form>`;
  const val = () => d.querySelector('[name=n-k]:checked').value, txt = () => ({ A: '', L: 'L', R: $('#n-t').value.trim() })[val()];
  const upd = () => { const t = txt(), n = val() === 'R' && !t ? 0 : envPick(t).length; $('#n-c').textContent = val() !== 'R' ? '' : n ? `${fi(n)} ${n === 1 ? 'combination' : 'combinations'}` : t ? 'No combination has those numbers.' : 'Type numbers or ranges, such as 101 to 120, 205.'; $('#n-ok').disabled = !n; };
  $('#n-t').oninput = () => { d.querySelector('[value=R]').checked = true; upd(); }; d.querySelector('form').onchange = e => { if (e.target.value === 'R') $('#n-t').focus(); upd(); };
  d.querySelector('form').onsubmit = e => { if (e.submitter && e.submitter.value === 'no') return; ENV.txt = txt(); if (cs[0] !== 'E') cs = 'E'; $('#case').value = cs; if (tab === 'vis') pVis(); showRes(RV.on && RV.on !== 'def' ? RV.on : 'M3'); }; upd(); d.showModal();
}

/* ---------- Tablas ---------- */
/* Una tabla es { note, head, rows, foot }; cada celda, texto o [valor, exponente de longitud, combinación] */
const cell = (v, h) => Array.isArray(v) ? `<td${v[3] ? ' class="key"' : ''}>${fz(v[0], v[1])}${v[2] ? ` <small>(${esc(v[2])})</small>` : ''}</td>` : h ? `<th>${esc(v)}</th>` : `<td${typeof v === 'string' && v && !/^\d+$/.test(v) ? ' class="tx"' : ''}>${esc(v)}</td>`;
const tableHtml = (t, max) => `<table class="num"><thead><tr>${t.head.map(h => `<th${h === 'Section' || h === 'Case' ? ' class="tx"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.slice(0, max).map(r => `<tr>${r.map((v, j) => cell(v, !j)).join('')}</tr>`).join('')}</tbody>${t.foot ? `<tfoot>${t.foot.map(r => `<tr>${r.map((v, j) => cell(v, !j)).join('')}</tr>`).join('')}</tfoot>` : ''}</table>`;
const tableText = t => { const w = t.head.map((_, j) => t.rows.some(r => Array.isArray(r[j]) && r[j][2])); return [t.head.flatMap((h, j) => w[j] ? [h, h + ' comb.'] : [h]), ...t.rows.map(r => r.flatMap((v, j) => Array.isArray(v) ? [xl(+(v[0] / U[1] / U[2] ** v[1]).toFixed(4)), ...(w[j] ? [v[2].replace(/^\D+/, '')] : [])] : [typeof v === 'number' ? xl(v) : v]))].map(r => r.join('\t')).join('\n'); };
function tableDlg(title, t) {
  const d = $('#dlg'), max = 500; d.onclose = null; d.classList.add('wide'); d.innerHTML = `<h2>${title}</h2><form class="f" method="dialog"><p>${esc(t.note)}${t.rows.length > max ? ` Showing the first ${max} of ${fi(t.rows.length)} rows; the copy includes them all.` : ''}</p>${t.warn ? `<p class="warn">${esc(t.warn)}</p>` : ''}<div class="tw">${tableHtml(t, max)}</div><div class="btns"><button class="btn pri" autofocus>Close</button><button class="btn" type="button" id="q-x">Copy table for Excel</button></div></form>`;
  $('#q-x').onclick = () => copy(tableText(t)); d.onclose = () => { d.classList.remove('wide'); d.onclose = null; }; d.showModal();
}
const envWarn = q => q.env && q.skip.length ? q.notes.slice(0, q.notes.findIndex(n => !/are not in the envelope/.test(n)) >>> 0).join(' ') : '';
function reactTable(q) {
  const head = q.env ? ['Joint', '', ...RL] : ['Joint', ...RL], note = `${caseName()}. Forces in ${uz(0)} and moments in ${uz(1)}, global axes.${q.env ? ' The combination is in parentheses.' : ''}`, sup = supNodes().map((i, n) => [N[i].id, i, n]).sort((a, b) => a[0] - b[0]);
  if (q.env) { const e = q.react(); return { note, head, warn: envWarn(q), rows: sup.flatMap(([id, , n]) => [['hi', 'kh', 'Max.'], ['lo', 'kl', 'Min.']].map(([v, k, t]) => [id, t, ...RL.map((_, j) => [e[v][n * 6 + j], +(j > 2), Math.abs(e[v][n * 6 + j]) > 1e-6 ? q.list[e[k][n * 6 + j]].name.replace(/^\D+/, '') : ''])])) }; }
  const R = sup.map(([id, i]) => [id, reacOf(q, i)]), a = ax.from(q.ld.tot), z = ['', '', '']; return { note, head, rows: R.map(([id, r]) => [id, ...r.map((v, j) => [v, +(j > 2)])]), foot: [['Sum', ...[0, 1, 2].map(k => [R.reduce((t, r) => t + r[1][k], 0), 0]), ...z], ['Load', ...a.map(v => [v, 0]), ...z]] };
}
/* Extremos de cada barra, de mayor a menor. Con barras seleccionadas, solo esas. */
function forceTable(q, c) {
  const le = CMP[c][2], some = sel.f.includes(1), ev = q.env && q.comp(c), at = s => +(s / U[2]).toFixed(3), rows = []; F.forEach((f, i) => {
    if (some && !sel.f[i]) return; const st = ev ? span(i, ev.hi).map((p, j) => ({ s: p.s, h: p.v, l: ev.lo[an.g.off[i] + j], a: q.list[ev.kh[an.g.off[i] + j]].name, b: q.list[ev.kl[an.g.off[i] + j]].name })) : q.st[i].map(p => ({ s: p.s, h: p[c], l: p[c] })); const h = st.reduce((m, p) => p.h > m.h ? p : m), l = st.reduce((m, p) => p.l < m.l ? p : m), k = t => ev ? t.replace(/^\D+/, '') : '';
    rows.push([f.id, f.m.sec || '', [h.h, le], at(h.s), ...(ev ? [k(h.a)] : []), [l.l, le], at(l.s), ...(ev ? [k(l.b)] : []), Math.max(h.h, -l.l)]);
  }); rows.sort((a, b) => b[b.length - 1] - a[a.length - 1]).forEach(r => r.pop());
  return { note: `${caseName()}. ${resName(c)} in ${uz(le)}, positions in ${U[4]} from the start joint.${some ? ' Selected members only.' : ''}`, warn: envWarn(q), head: ['Member', 'Section', 'Maximum', 'at', ...(ev ? ['Comb.'] : []), 'Minimum', 'at', ...(ev ? ['Comb.'] : [])], rows };
}
function dlgForces() { const q = anRes(); if (!q || q.err) return toast(q ? q.wait || 'No results. ' + q.err : 'Choose a load case.'); const c = CMP[RV.on] ? RV.on : 'M3'; tableDlg(resName(c) + ' by member', forceTable(q, c)); }

/* ---------- Imagen e informe ---------- */
/* Dibuja con el tema claro y a mayor resolución, toma lo que se pida y deja todo como estaba */
function withShot(fn) {
  const h = document.documentElement.dataset, was = h.theme, show = big >= 0 ? [panes[big]] : panes.slice(0, nP), st = $('#stage'); shot = Math.max(1, Math.min(3, 4096 / Math.max(st.clientWidth, st.clientHeight))); h.theme = 'light';
  try { panes.forEach(p => p.land()); colors(); show.forEach(p => p.build()); render(); return fn(show); } finally { shot = 0; if (was) h.theme = was; else delete h.theme; colors(); rebuild(); }
}
/* Una o varias ventanas en un lienzo, con un encabezado si se pide */
function picture(ps, head) {
  const r = shot, b0 = $('#stage').getBoundingClientRect(), bs = ps.map(p => p.v.getBoundingClientRect()), x0 = Math.min(...bs.map(b => b.left)), y0 = Math.min(...bs.map(b => b.top)), w = Math.max(...bs.map(b => b.right)) - x0, h = Math.max(...bs.map(b => b.bottom)) - y0, c = el('canvas'), x = c.getContext('2d'), lines = [];
  if (head) { x.font = '500 13px Inter,sans-serif'; let l = ''; headText().forEach(t => { const n = l ? l + '    ' + t : t; if (l && x.measureText(n).width > w - 28) { lines.push(l); l = t; } else l = n; }); if (l) lines.push(l); }
  const H = head ? 38 + lines.length * 19 : 0; c.width = Math.round(w * r); c.height = Math.round((h + H) * r); x.fillStyle = C.pane; x.fillRect(0, 0, c.width, c.height); x.save(); x.scale(r, r);
  if (head) { x.textBaseline = 'middle'; x.fillStyle = C.ink; x.font = '600 16px "Space Grotesk",Inter,sans-serif'; x.fillText(modelName(), 14, 19, w - 28); x.font = '500 13px Inter,sans-serif'; x.fillStyle = C.dim; lines.forEach((t, i) => x.fillText(t, 14, 42 + i * 19, w - 28)); }
  x.restore(); ps.forEach((p, i) => { const b = bs[i], px = Math.round((b.left - x0) * r), py = Math.round((b.top - y0 + H) * r), W = Math.round(b.width * r), Z = Math.round(b.height * r); if (R) x.drawImage(R.domElement, Math.round((b.left - b0.left) * r), Math.round((b.top - b0.top) * r), W, Z, px, py, W, Z); x.drawImage(p.c, 0, 0, p.c.width, p.c.height, px, py, W, Z); if (ps.length > 1) { x.strokeStyle = C.edge; x.lineWidth = r; x.strokeRect(px, py, W, Z); } });
  return c;
}
const modelName = () => M.info['JOB NAME'] || M.title || fileName;
const headText = () => (strip || []).map(t => el('div', t).textContent);
const paneName = p => p.bar.querySelector('select').selectedOptions[0].textContent + (p.k >= 0 ? p.at === null ? ', projection' : `, ${ax.n[p.k]} = ${L_(p.at * ax.sg[p.k])}` : '');
const saveAs = (blob, name) => { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const outName = t => `${fileName.replace(/\.[^.]*$/, '')}-${t}`.replace(/[^\p{L}\p{N}._-]+/gu, '-') + '.png';
const resTag = () => RV.on ? `${RV.on}-${cs[0] === 'E' ? 'envelope' + cs.slice(1).replace('+', '-max').replace(/-$/, '-min') : cs.replace(/^C/, '')}` : cs && O.loads ? `loads-${cs.replace(/^C/, '')}` : 'view';
function dlgExport() {
  if (!M) return; const q = RV.on && cs && anRes(); if (q && q.wait) return toast(q.wait); const ok = q && !q.err, d = $('#dlg'), n = sel.f.reduce((a, b) => a + b, 0), many = big < 0 && nP > 1, chk = (id, t, on) => `<label><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${t}</label>`; d.onclose = null; d.classList.remove('wide');
  d.innerHTML = `<h2>Export</h2><form class="f" method="dialog">${many ? `<fieldset class="plain"><legend>Views</legend><label><input type="radio" name="e-v" value="one" checked>Active view, ${esc(paneName(panes[act]))}</label><label><input type="radio" name="e-v" value="all">All ${nP} views</label></fieldset>` : ''}<h3>Image</h3><p>High resolution, on a white background, with the model, case and units.</p><div class="btns"><button class="btn" type="button" id="e-i">Save image</button><button class="btn" type="button" id="e-c">Copy image</button></div><h3>Report</h3><p>In the print window, choose “Save as PDF” as the printer.</p>${chk('e-w', 'Views', true)}${ok && CMP[RV.on] ? chk('e-f', `Table of ${resName(RV.on)} by member${n ? ', selected members' : ''}`, true) : ''}${ok && q.env ? chk('e-g', `Governing cases by ${GBY[govBy].toLowerCase()}`, true) : ''}${ok && RV.on === 'reac' ? chk('e-r', 'Table of support reactions', true) : ''}${ok && n && CMP[RV.on] ? chk('e-m', n > 20 ? 'Diagrams of the first 20 selected members' : `Diagrams of the ${n === 1 ? 'selected member' : n + ' selected members'}`, true) : ''}<div class="btns"><button class="btn pri" type="button" id="e-p">Print or save as PDF</button><button class="btn">Close</button></div></form>`;
  const all = () => many && d.querySelector('[name=e-v]:checked').value === 'all', shotOf = () => withShot(show => picture(all() ? show : [panes[act]], true)), on = id => !!($('#' + id) && $('#' + id).checked);
  $('#e-i').onclick = () => shotOf().toBlob(b => { saveAs(b, outName(resTag())); toast('Image saved in the downloads folder.'); });
  $('#e-c').onclick = async () => { try { const c = shotOf(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise(r => c.toBlob(r)) })]); toast('Image copied. Paste it into your document.'); } catch (_) { toast('The browser did not allow copying the image. Use “Save image”.'); } };
  $('#e-p').onclick = () => { const o = { gov: on('e-g'), views: on('e-w') && (all() ? 'all' : 'one'), force: on('e-f'), react: on('e-r'), mem: on('e-m') ? [...sel.f].flatMap((v, i) => v ? i : []).slice(0, 20) : [], set: /V3|M2/.test(RV.on) ? 'm' : /^[PT]$/.test(RV.on) ? 'A' : 'M' }; if (!o.gov && !o.views && !o.force && !o.react && !o.mem.length) return toast('Choose what the report contains.'); d.close(); report(o); };
  d.showModal();
}
/* Informe en una página aparte que solo existe al imprimir */
async function report(o) {
  const q = RV.on && cs ? anRes() : cs && o.mem && o.mem.length ? anRes() : null, h = [`<h1>${esc(modelName())}</h1><p>${esc(fileName)}</p>`]; const any = o.force || o.react || (o.mem && o.mem.length); if (headText().length) h.push(`<p>${headText().filter(t => !/left out$/.test(t)).map(esc).join(' &nbsp; ')}</p>`); else if (cs) h.push(`<p>${esc(caseName())}</p>`); const G = o.gov && envRes(); if (G && !o.views) h.length = 1; if (G || q && envWarn(q)) envWarn(G || q) && h.push(`<p><b>${esc(envWarn(q))}</b></p>`);
  if (o.views) withShot(show => (o.views === 'all' ? show : [panes[act]]).forEach(p => h.push(`<div class="view-img"><h2>${esc(paneName(p))}</h2><img alt="" src="${picture([p]).toDataURL('image/png')}"></div>`)));
  const tab = (t, d) => h.push(`<h2>${t}</h2><p>${esc(d.note)}</p>${tableHtml(d, 1000)}${d.rows.length > 1000 ? `<p>First 1000 of ${fi(d.rows.length)} rows.</p>` : ''}`); if (G && !G.err) tab('Governing cases by ' + GBY[govBy].toLowerCase(), govTable(G)); if (q && !q.err) { if (o.react) tab('Support reactions', reactTable(q)); if (o.force) tab(resName(RV.on) + ' by member', forceTable(q, RV.on)); (o.mem || []).forEach(i => h.push(`<div class="dg"><h2>Member ${F[i].id}, ${esc(F[i].m.sec || 'no section')}, ${L_(F[i].L, 2)}</h2>${{ M: ['V2', 'M3'], m: ['V3', 'M2'], A: ['P', 'T'] }[o.set].map(c => dgForce(q, i, c)).join('')}</div>`)); }
  if (any || G || RV.on) h.push('<p>Linear static analysis computed by STAAD Viewer. Compare it with STAAD or SAP2000 before using it in a design.</p>');
  const n = $('#print'), was = document.title; n.innerHTML = h.join(''); await Promise.all([...n.querySelectorAll('img')].map(i => i.decode().catch(() => { }))); document.title = fileName.replace(/\.[^.]*$/, ''); addEventListener('afterprint', () => { document.title = was; n.innerHTML = ''; }, { once: true }); print();
}
/* Gráfica de una barra: una curva, o máxima y mínima en una envolvente */
const DG = { W: 700, H: 104, x0: 8, x1: 692 };
function dgChart(f, t, un, ss, fm, down) {
  const { W, H, x0, x1 } = DG, v = ss.flat(), hi = Math.max(0, ...v.map(p => p.v)), lo = Math.min(0, ...v.map(p => p.v)), sp = hi - lo || 1, y = q => { const r = (q - lo) / sp; return 12 + (down ? r : 1 - r) * (H - 24); }, X = q => x0 + q / f.L * (x1 - x0), z = y(0);
  const area = sg => ss.map(pts => { let o = ''; for (let j = 1; j < pts.length; j++) { let a = pts[j - 1].v, b = pts[j].v, p = pts[j - 1].s, q = pts[j].s; if (a * sg <= 0 && b * sg <= 0) continue; if (a * b < 0) { const m = p + (q - p) * a / (a - b); if (a * sg > 0) { q = m; b = 0; } else { p = m; a = 0; } } o += `M${X(p)} ${z}L${X(p)} ${y(a)}L${X(q)} ${y(b)}L${X(q)} ${z}Z`; } return o; }).join('');
  const h = v.reduce((m, p) => p.v > m.v ? p : m), l = v.reduce((m, p) => p.v < m.v ? p : m), by = p => p.k ? ` (${esc(p.k)})` : ''; return `<figure data-c="${t}"><figcaption><b>${t}</b><span class="now"></span><small>Max. ${fm(h.v)}${by(h)} at ${L_(h.s, 2)}<br>Min. ${fm(l.v)}${by(l)} at ${L_(l.s, 2)}</small></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t}: maximum ${fm(h.v)}, minimum ${fm(l.v)} ${un}"><path d="${area(1)}" class="pos"/><path d="${area(-1)}" class="neg"/>${ss.map((pts, i) => `<path d="M${pts.map(p => `${X(p.s)} ${y(p.v)}`).join('L')}" class="ln${i ? ' env' : ''}"/>`).join('')}<path d="M${x0} ${z}H${x1}" class="ax"/><line class="cur" y1="4" y2="${H - 4}"/></svg></figure>`;
}
function dgForce(q, i, c) {
  const e = q.env && q.comp(c), o = e && an.g.off[i], ss = e ? (e.one ? [[e.hi, e.kh]] : [[e.hi, e.kh], [e.lo, e.kl]]).map(([v, k]) => span(i, v).map((p, j) => ({ ...p, k: q.list[k[o + j]].name }))) : [q.st[i].map(p => ({ s: p.s, v: p[c] }))]; return dgChart(F[i], `${resName(c)} (${uz(CMP[c][2])})`, uz(CMP[c][2]), ss, v => fz(v, CMP[c][2]), CMP[c][4] < 0);
}
/* Diagramas de la ventana abierta, como imagen con fondo blanco */
async function dgImage(f) {
  const r = 3, W = DG.W + 40, figs = [...document.querySelectorAll('#g-d figure')], c = el('canvas'), x = c.getContext('2d'), h = document.documentElement.dataset, was = h.theme; h.theme = 'light';
  const its = figs.map(g => { const s = g.querySelector('svg').cloneNode(true); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', DG.W * r); s.setAttribute('height', DG.H * r); g.querySelectorAll('svg>*').forEach((e, i) => { const y = getComputedStyle(e); s.children[i].setAttribute('style', `fill:${e.matches('.pos,.neg') ? y.fill : 'none'};fill-opacity:${y.fillOpacity};stroke:${y.stroke};stroke-width:${y.strokeWidth};stroke-dasharray:${y.strokeDasharray}`); }); s.querySelector('.cur').remove(); return [g.querySelector('b').textContent, g.querySelector('small').innerHTML.split('<br>').map(t => el('i', t).textContent), new XMLSerializer().serializeToString(s)]; }); readC(); const ink = C.ink, dim = C.dim; if (was) h.theme = was; else delete h.theme; readC();
  c.width = W * r; c.height = (64 + its.length * 156) * r; x.scale(r, r); x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.textBaseline = 'middle'; x.fillStyle = ink; x.font = '600 16px "Space Grotesk",Inter,sans-serif'; x.fillText(`Member ${f.id}, ${f.m.sec || 'no section'}, ${L_(f.L, 2)}`, 20, 22); x.font = '500 13px Inter,sans-serif'; x.fillStyle = dim; x.fillText(caseName(), 20, 44, W - 40);
  for (let i = 0; i < its.length; i++) { const [t, m, s] = its[i], y = 64 + i * 156, g = new Image(); g.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await g.decode(); x.textAlign = 'left'; x.fillStyle = ink; x.font = '600 13px Inter,sans-serif'; x.fillText(t, 20, y + 14); x.textAlign = 'right'; x.fillStyle = dim; x.font = '500 12px Inter,sans-serif'; m.forEach((l, j) => x.fillText(l, W - 20, y + 10 + j * 16)); x.drawImage(g, 20, y + 38, DG.W, DG.H); }
  c.toBlob(b => { saveAs(b, outName(`member-${f.id}`)); toast('Image saved in the downloads folder.'); });
}

/* Diagramas de una barra, como «Diagrams for Frame Object» de SAP2000 */
let dgSet = 'M';
function dlgDiag(i) {
  const f = F[i], d = $('#dlg'); if (!cs) { cs = [...M.combos.map(c => 'C' + c.id), ...M.loads.map(l => l.id)][0] || ''; $('#case').value = cs; } if (!cs) return toast('The model has no load cases.');
  let s = f.L / 2; const SET = { M: ['Major (V2 and M3)', 'V2', 'M3', 'd2'], m: ['Minor (V3 and M2)', 'V3', 'M2', 'd3'], A: ['Axial and torsion (P and T)', 'P', 'T'] }; if (CMP[RV.on]) dgSet = /V3|M2/.test(RV.on) ? 'm' : /^[PT]$/.test(RV.on) ? 'A' : 'M';
  d.classList.add('wide'); d.innerHTML = `<h2>Diagrams for member ${f.id}, ${esc(f.m.sec || 'no section')}</h2><form class="f" method="dialog"><div class="dgt"><label>Case <select id="g-c">${caseOpts()}</select></label><label>Show <select id="g-s">${Object.entries(SET).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label></div><div id="g-d" class="dg"></div><label class="pos">Position <input type="range" id="g-x" min="0" max="1000" value="500"><output id="g-o"></output></label><div class="btns"><button class="btn pri">Close</button><button class="btn" type="button" id="g-i">Save image</button><button class="btn" type="button" id="g-p">Print or save as PDF</button></div></form>`;
  $('#g-c').value = cs; $('#g-s').value = dgSet; const { W, x0, x1 } = DG;
  const chart = (t, un, pts, get, fm, down) => dgChart(f, t, un, [pts.map(p => ({ s: p.s, v: get(p) }))], fm, down);
  let q, df; const now = () => {
    const k = SET[dgSet], v = q && !q.err && (q.env || fuerzas(q.r.end[i], q.ld.frame.get(i), s)), X = x0 + s / f.L * (x1 - x0); $('#g-o').textContent = L_(s, 2); if (!v) return; d.querySelectorAll('.cur').forEach(l => { l.setAttribute('x1', X); l.setAttribute('x2', X); });
    const g = d.querySelectorAll('.now'); if (q.env) return [k[1], k[2]].forEach((c, j) => { const e = envAt(q, c, i, s), le = CMP[c][2]; g[j].innerHTML = q.one ? `${fz(e.hi, le)} <i>(${esc(e.kh.name)})</i>` : `${fz(e.hi, le)} <i>(${esc(e.kh.name)})</i> / ${fz(e.lo, le)} <i>(${esc(e.kl.name)})</i>`; });
    [k[1], k[2]].forEach((c, j) => g[j].textContent = `${fz(v[c], CMP[c][2])} ${uz(CMP[c][2])}`); if (k[3]) { let j = df.findIndex(p => p.s >= s); j = Math.max(1, j); const a = df[j - 1], b = df[j], t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0; g[2].textContent = dz(a[k[3]] + (b[k[3]] - a[k[3]]) * t); }
  };
  const paint = () => {
    q = anRes(); if (q.wait) { $('#g-d').innerHTML = `<p>${esc(q.wait)}</p>`; return envStart(() => d.open && paint()); } if (q.err) { $('#g-d').innerHTML = `<p>${esc(q.err)}</p>`; return; } const k = SET[dgSet], st = q.env ? null : q.st[i]; df = q.env ? null : deflect(q, i);
    $('#g-d').innerHTML = q.env ? [k[1], k[2]].map(c => dgForce(q, i, c)).join('') : [k[1], k[2]].map(c => chart(`${CMP[c][0]}${CMP[c][0].endsWith(c) ? '' : ', ' + c}`, uz(CMP[c][2]), st, p => p[c], v => fz(v, CMP[c][2]), CMP[c][4] < 0)).join('') + (k[3] ? chart(`Deflection in ${k[3] === 'd2' ? 2 : 3}, relative to the ends`, '', df, p => p[k[3]], dz) : ''); now();
    $('#g-d').onpointermove = $('#g-d').onpointerdown = e => { const g = e.target.closest('svg'); if (!g) return; const b = g.getBoundingClientRect(); s = Math.max(0, Math.min(f.L, ((e.clientX - b.left) / b.width * W - x0) / (x1 - x0) * f.L)); $('#g-x').value = s / f.L * 1000; now(); };
  };
  $('#g-i').onclick = () => { if (q && !q.err) dgImage(f); }; $('#g-p').onclick = () => { if (q && !q.err) { d.close(); report({ mem: [i], set: dgSet }); } };
  $('#g-c').onchange = e => { setCase(e.target.value); paint(); }; $('#g-s').onchange = e => { dgSet = e.target.value; paint(); }; $('#g-x').oninput = e => { s = e.target.value / 1000 * f.L; now(); }; d.onclose = () => { d.classList.remove('wide'); d.onclose = null; }; paint(); d.showModal();
}

/* ---------- Menús, barra y diálogos ---------- */
const ic = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICO = {
  zoom: ic('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>'), iso: ic('<path d="M8 8h8v8H8z" fill="currentColor"/><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>'),
  eye: ic('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'), off: ic('<path d="M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6 7.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1M4 4l16 16"/>'),
  list: ic('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'), down: ic('<path d="M6 9l6 6 6-6"/>'),
  auto: ic('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'), light: ic('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>'), dark: ic('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>')
};
/* Botones: [orden, nombre, dibujo, tecla] */
const T = [['open', 'Find a .std file on this computer', ic('<path d="M3 18.5v-12h6l2 2.5h8V11M3 18.5L6 11h15.5l-3 7.5z"/>') + '<span>Open</span>', 'Ctrl O'], ['side', 'Side panel', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M10 5v14"/>'), 'B'], 0,
['sel', 'Select by click or window', ic('<path d="M6 3l12 9-5 1 3 6-3 1-3-6-4 4z"/>'), 'S'], ['cut', 'Select with a cutting line', ic('<path d="M4 20L20 4M5 7h6M13 17h6" />'), 'L'], ['pan', 'Pan', ic('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'), 'D'], ['rot', 'Rotate the 3D view', ic('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9M20 4v5h-5"/>'), 'G'], ['zoom', 'Zoom to a window', ic('<rect x="4" y="4" width="11" height="11" stroke-dasharray="2 2.5"/><path d="M15 15l5 5"/>'), 'Z'], 0,
['zin', 'Zoom', ic('<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5M7 10h6M10 7v6"/>'), '+'], ['zout', 'Zoom out', ic('<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5M7 10h6"/>'), '−'], ['fit', 'Show the whole model', ic('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="9" y="9" width="6" height="6"/>'), 'F'], ['reset', 'Back to the initial view, without selection or loads', ic('<path d="M3 11.5L12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6"/>'), 'O'], 0,
['v3d', '3D view', '3D', '4'], ['v2', '', '', '1'], ['v1', '', '', '2'], ['v0', '', '', '3'], ['dn', 'Previous plane', ic('<path d="M6 9l6 6 6-6"/>'), 'PgDn'], ['up', 'Next plane', ic('<path d="M6 15l6-6 6 6"/>'), 'PgUp'], 0,
['all', 'Select all', 'All', 'Ctrl A'], ['ps', 'Restore the previous selection', 'Previous', 'P'], ['iso', 'Isolate the selection, or show everything again', ICO.iso, 'I'], 0,
['ext', 'Extruded sections', ic('<path d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9"/>'), 'E'], ['shrink', 'Shrunken objects', ic('<path d="M4 4h16v16H4z" stroke-dasharray="2 3"/><path d="M8 8h8v8H8z"/>')], ['ln', 'Joint numbers', ic('<circle cx="5.5" cy="18" r="2.5" fill="currentColor"/><text x="8" y="13">12</text>')], ['lf', 'Member numbers', ic('<path d="M3 20h18"/><text x="5" y="15">12</text>')], ['ls', 'Plate numbers', ic('<rect x="2.5" y="4.5" width="19" height="15" rx="1"/><text x="5.2" y="16">12</text>')], 0,
['r_def', 'Deformed shape', ic('<path d="M3 7h18" stroke-dasharray="2 3"/><path d="M3 7c5 11 13 11 18 0"/>'), 'F6'], ['r_reac', 'Support reactions', ic('<path d="M12 21V9M8 13l4-4 4 4M5 5h14"/>'), 'F7'], ['ropt', 'Display member forces', ic('<path d="M3 6h18M3 6c4 14 14 14 18 0M8 6v8.500M12 6v10.500M16 6v8.500"/>'.replace(/500/g, '5')), 'F8'], 0,
['w1', 'One view', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/>')], ['w2', 'Two views', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M12 5v14"/>')], ['w4', 'Four views', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M12 5v14M4 12h16"/>')]];
function run(k) {
  if (k === 'open') return $('#file').click(); if (k === 'demo') return loadText(modeloEjemplo(), 'sample-building.std'); if (k === 'keys') return dlgHelp(); if (k === 'find') return palette(); if (k === 'theme') return theme(true);
  if (!M) return; if (k === 'side') return showSide();
  if (/^(sel|cut|pan|rot|zoom)$/.test(k)) return setTool(k); if (k[0] === 'w' && k[1]) { nP = +k[1]; big = -1; return layout(); }
  if (k === 'v3d') return panes[act].set('3d'); if (/^v\d$/.test(k)) return panes[act].set('p' + k[1]); if (k === 'up' || k === 'dn') return panes[act].step(k === 'up' ? 1 : -1);
  if (/^r_/.test(k)) return showRes(k.slice(2)); if (k === 'ropt') return dlgRes(); if (k === 'rtab') { if (RV.on !== 'reac') showRes('reac'); return dlgReac(); } if (k === 'ftab') { if (!CMP[RV.on]) showRes('M3'); return dlgForces(); } if (k === 'renv') return dlgEnv(); if (k === 'rgov') return dlgGov(); if (k === 'exp') return dlgExport();
  if (/^lc_/.test(k)) return setCase(k.slice(3)); if (k === 'lcomb') return dlgCombos(); if (k === 'lnext' || k === 'lprev') return stepCase(k === 'lnext' ? 1 : -1);
  if (/^k_/.test(k)) return A_.kind(k[2]); if (/^pl\d/.test(k)) return A_.plane(+k[2]); if (k === 'ids') return dlgIds(); if (k in O) return opt(k); A_[k] && A_[k]();
}
function setTool(t) { tool = t; panes.forEach(p => p.hov = null); syncTools(); document.querySelectorAll('.view').forEach(v => v.dataset.t = t); if (t === 'rot' && panes[act].k >= 0) toast('Plan and elevation views do not rotate. Activate a 3D view.'); }
function syncTools() {
  const nm = { v2: ['Plan ' + pn(2), pn(2)], v1: ['Elevation ' + pn(1), pn(1)], v0: ['Elevation ' + pn(0), pn(0)] }, p = panes[act]; const pressed = k => k === tool || (k === 'side' && M && ($('#side').classList.contains('open') || (!narrow() && !$('#side').hidden))) || (O[k] === true && k in O) || k === 'w' + nP || (RV.on && (k === 'r_' + RV.on || (k === 'ropt' && CMP[RV.on]))) || (p && (k === 'v3d' ? p.k < 0 : /^v\d$/.test(k) && p.k === +k[1]));
  const h = $('#tools'); if (!h.children.length) { h.innerHTML = T.map(t => t ? `<button data-k="${t[0]}"${t[3] ? ` data-key="${t[3]}"` : ''}${/^(sel|cut|pan|rot|zoom)$/.test(t[0]) ? ' data-g="tool"' : ''}></button>` : '<i></i>').join(''); h.onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.k); }; }
  T.filter(Boolean).forEach(([k, t, i]) => { const b = h.querySelector(`[data-k="${k}"]`), [t2, i2] = nm[k] || [t, i]; b.disabled = !M && k !== 'open'; b.dataset.tip = t2; b.setAttribute('aria-label', t2); if (b.h !== i2) { b.innerHTML = i2; b.h = i2; } if (/^(side|sel|cut|pan|rot|zoom|v3d|v\d|w\d|ext|shrink|ln|lf|ls|r_\w+|ropt)$/.test(k)) b.setAttribute('aria-pressed', !!pressed(k)); });
  document.querySelectorAll('.view').forEach(v => v.dataset.t = tool);
}
const MENU = () => { return [
  ['File', [['open', 'Find a .std file on this computer…', 'Ctrl O'], ['demo', 'Open the sample model'], ...(M ? [0, ['exp', 'Export image or PDF…', 'Ctrl P']] : [])]],
  ['View', [['v3d', '3D view'], ['v2', 'Plan ' + pn(2)], ['v1', 'Elevation ' + pn(1)], ['v0', 'Elevation ' + pn(0)], ['up', 'Next plane', 'PgUp'], ['dn', 'Previous plane', 'PgDn'], 0, ['fit', 'Show all', 'F'], ['fitS', 'Zoom to selection'], ['zoom', 'Zoom to a window', 'Z'], 0, ['only', 'Isolate selection', 'I'], ['hide', 'Hide selection'], ['unhide', 'Show everything again'], ['show', 'Remove hiding and limits'], ['reset', 'Back to the initial view', 'O'], 0, ['side', 'Side panel', 'B'], ['persp', 'Perspective', , 1], ['ext', 'Extruded sections', 'E', 1]]],
  ['Select', [['all', 'All', 'Ctrl A'], ['ps', 'Previous selection', 'P'], ['inv', 'Invert'], ['clr', 'Clear', 'Esc'], 0, ['k_n', 'All joints'], ['k_f', 'All members'], ['k_s', 'All plates'], ['supp', 'Supported joints'], 0, ['ids', 'By number, group or range…', 'N'], ['cut', 'With a cutting line', 'L'], ['pl2', `On plane ${pn(2)} of the selected joint`], ['pl1', `On plane ${pn(1)} of the selected joint`], ['pl0', `On plane ${pn(0)} of the selected joint`], 0, ['same', 'Same section'], ['par', 'Members parallel to the selected one'], ['conn', 'Connected to the selection'], ['nod', 'Joints of the selection'], 0, ['minus', 'Remove instead of add', , 1]]],
  ['Loads', loadMenu()],
  ['Results', [['ropt', 'Display member forces…', 'F8'], ['renv', 'Envelope…', 'F9'], ['rgov', 'Governing cases…'], 0, ...Object.keys(CMP).map(c => ['r_' + c, `${CMP[c][0]}, ${c}`, , 2, RV.on === c]), 0, ['r_def', 'Deformed shape', 'F6', 2, RV.on === 'def'], ['r_reac', 'Reactions', 'F7', 2, RV.on === 'reac'], ['ftab', 'Member force table…'], ['rtab', 'Reaction table…'], 0, ['r_', 'Remove results', 'F4']]],
  ['Help', [['find', 'Search objects and commands', 'Ctrl K'], ['keys', 'Mouse and keyboard']]]]; };
function menus() {
  const n = $('#menus'); n.setAttribute('role', 'menubar'); n.innerHTML = MENU().map((m, i) => `<div role="none"><button role="menuitem" aria-haspopup="true" aria-expanded="false" data-m="${i}">${m[0]}</button></div>`).join('');
  const heads = [...n.querySelectorAll('[data-m]')], isOpen = () => n.querySelector('.drop');
  const close = () => n.querySelectorAll('.drop').forEach(d => { d.previousElementSibling.setAttribute('aria-expanded', false); d.remove(); });
  const open = (b, focus) => {
    close(); const m = +b.dataset.m, d = el('div', MENU()[m][1].map(x => x ? `<button data-k="${esc(x[0])}" ${x[3] ? `aria-checked="${x[3] === 2 ? x[4] : O[x[0]]}" role="menuitem${x[3] === 2 ? 'radio' : 'checkbox'}"` : 'role="menuitem"'}><span>${esc(x[1])}</span>${x[2] ? m === 3 && !/^(lnext|lprev)$/.test(x[0]) ? `<small>${esc(x[2])}</small>` : `<kbd>${esc(x[2])}</kbd>` : ''}</button>` : '<hr>').join(''), 'drop');
    d.setAttribute('role', 'menu'); d.setAttribute('aria-label', b.textContent); b.after(d); if (!narrow()) d.style.left = Math.min(0, innerWidth - 8 - d.getBoundingClientRect().right) + 'px'; b.setAttribute('aria-expanded', true); if (focus) d.querySelector('button').focus();
  };
  n.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { b.getAttribute('aria-expanded') === 'true' ? close() : open(b, !e.detail); } else { close(); run(b.dataset.k); } };
  n.onpointerover = e => { const b = e.target.closest('[data-m]'); if (b && e.pointerType === 'mouse' && isOpen() && b.getAttribute('aria-expanded') !== 'true') open(b); };
  document.addEventListener('pointerdown', e => { if (!n.contains(e.target)) close(); }, true);
  n.addEventListener('focusout', e => { if (e.relatedTarget && !n.contains(e.relatedTarget)) close(); });
  n.addEventListener('keydown', e => {
    const h = e.target.closest('[data-m]') || heads.find(b => b.getAttribute('aria-expanded') === 'true'), d = isOpen(), it = d ? [...d.querySelectorAll('button')] : [], i = it.indexOf(e.target), k = e.key; if (!h) return;
    if (k === 'Escape') { if (!d) return; close(); h.focus(); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { const b = heads[(heads.indexOf(h) + (k === 'ArrowRight' ? 1 : -1) + heads.length) % heads.length]; if (d) open(b, true); else b.focus(); }
    else if (k === 'ArrowDown' || k === 'ArrowUp') { if (!d) open(h, true); else it[(i + (k === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + it.length) % it.length].focus(); }
    else if (d && (k === 'Home' || k === 'End')) it[k === 'Home' ? 0 : it.length - 1].focus(); else if (!(d && k.length === 1 && k !== ' ')) return;
    e.preventDefault(); e.stopPropagation();
  });
}
/* ---------- Buscador (Ctrl K) ---------- */
function selectRows(o) { change(() => KIND.forEach(k => (o[k] || []).forEach(i => put(k, i, 1)))); }
/* Selecciona un objeto y lo acerca en una ventana que lo contenga */
function goTo(k, i) {
  if (hid[k][i]) A_.show(); if (count().some(Boolean)) prev = snap(); KIND.forEach(q => sel[q].fill(0)); sel[k][i] = 1; const has = p => p && (k === 'n' ? p.nv : k === 'f' ? p.fv : p.sv).includes(i); afterSel();
  const show = big >= 0 ? [panes[big]] : panes.slice(0, nP); let p = has(panes[act]) ? panes[act] : show.find(has); if (!p) { p = panes[act]; p.set('3d'); } setAct(panes.indexOf(p)); p.fit(true);
  if (!has(p)) toast('The object is selected, but its type is not drawn or it lies outside the view limits.');
}
function palItems(q) {
  const out = [], add = (g, t, note, go) => out.push({ g, t, note, go }), hit = t => { const p = plain(t); return plain(q).split(/\s+/).every(w => p.includes(w)); }; q = q.trim();
  if (M && q) {
    const m = q.match(/^(?:(joints?|nodes?|members?|beams?|plates?)\s*)?(\d[\d\s,;\-]*(?:(?:to|by)\s*[\d\s,;\-]*)*)$/i);
    if (m) { const only = m[1] && { j: 'n', n: 'n', m: 'f', b: 'f', p: 's' }[m[1][0].toLowerCase()], tx = m[2]; ['f', 'n', 's'].filter(k => !only || k === only).forEach(k => { const [ids] = parseIds(k, tx); if (ids.length === 1) add('Objects', label({ k, i: ids[0] }), 'Select and zoom', () => goTo(k, ids[0])); else if (ids.length) add('Objects', `${fi(ids.length)} ${NAME[k][1]}: ${tx.trim()}`, 'Select', () => selectRows({ [k]: ids })); }); }
    const T = setRows(); [['Sections', T.sec], ['Groups', T.grp], ['Materials', T.mat]].forEach(([g, r]) => { let n = 0; for (const [k, o] of r) if (n < 8 && hit(k)) { n++; add(g, k, fi(KIND.reduce((a, t) => a + (o[t] ? o[t].length : 0), 0)) + ' objects', () => selectRows(o)); } });
    let n = 0; [['', M.loads], ['C', M.combos]].forEach(([c, l]) => l.forEach(o => { if (n < 12 && hit(`${c ? 'combination' : 'case'} ${o.id} ${o.title}`)) { n++; add('Loads', `${o.id} ${o.title}`, c ? 'Combination' : 'Case', () => setCase(c + o.id)); } }));
  }
  const cmd = [...MENU().flatMap(([g, l], j) => j === 3 ? [['lc_', 'No loads', g], ['lnext', 'Next case', g, '.'], ['lprev', 'Previous case', g, ','], ['vals', 'Show load values', g]] : l.filter(Boolean).map(x => [x[0], x[1], g, x[2]])), ...T.filter(t => t && /^(w\d|ln|lf|ls|shrink)$/.test(t[0])).map(t => [t[0], t[1], 'View', t[3]]), ['theme', 'Switch between light and dark theme', 'View']];
  const free = /^(open|demo|keys|theme)$/; cmd.filter(c => c[0] !== 'find' && (M || free.test(c[0])) && hit(c[1] + ' ' + c[2])).forEach(c => out.push({ g: 'Commands', t: c[1], note: c[2], key: c[3], go: () => run(c[0]) }));
  return out;
}
function palette() {
  const d = $('#pal'); let at = 0, its = []; d.innerHTML = `<input type="text" id="pal-q" role="combobox" aria-expanded="true" aria-controls="pal-l" aria-label="Search" placeholder="${M ? 'Number, section, group, case or command' : 'Command'}" autocomplete="off" spellcheck="false"><div id="pal-l" role="listbox" aria-label="Results"></div>`;
  const q = $('#pal-q'), l = $('#pal-l');
  const mark = i => { at = i; l.querySelectorAll('[role=option]').forEach((e, j) => { e.setAttribute('aria-selected', j === i); if (j === i) { e.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', e.id); } }); };
  const list = () => { its = palItems(q.value); let g = ''; l.innerHTML = its.map((o, i) => (o.g !== g ? `<h3>${g = o.g}</h3>` : '') + `<div role="option" id="pal-${i}" data-i="${i}"><span>${esc(o.t)}</span><small>${esc(o.note || '')}</small>${o.key ? `<kbd>${esc(o.key)}</kbd>` : ''}</div>`).join('') || '<p>No results. Try a number, a range such as 1 TO 20, a section or a command.</p>'; l.scrollTop = 0; if (its.length) mark(0); };
  const go = i => { const o = its[i]; if (o) { d.close(); o.go(); } };
  q.oninput = list; q.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (its.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length); } else if (e.key === 'Enter') { e.preventDefault(); go(at); } };
  l.onclick = e => { const o = e.target.closest('[data-i]'); if (o) go(+o.dataset.i); }; l.onpointermove = e => { const o = e.target.closest('[data-i]'); if (o && +o.dataset.i !== at) mark(+o.dataset.i); };
  d.onclick = e => { if (e.target === d) d.close(); }; list(); if (!d.open) d.showModal(); q.focus();
}
/* Números, rangos y grupos de STAAD: devuelve los índices y lo que no existe */
function parseIds(k, text) {
  const t = text.toUpperCase().replace(/-/g, ' TO ').split(/[\s,;]+/).filter(Boolean), out = [], miss = [], ix = M.ix[k], has = id => ix.has(id) ? out.push(ix.get(id)) : miss.push(id), gk = { f: 'M', s: 'E', n: 'J' }[k];
  for (let i = 0; i < t.length; i++) { if (t[i] === 'TO' || t[i] === 'BY') continue; if (t[i][0] === '_') { const g = M.groups.get(t[i]); g ? g[gk].forEach(has) : miss.push(t[i]); continue; } if (!/^\d+$/.test(t[i])) { miss.push(t[i]); continue; } if (t[i + 1] === 'TO' && +t[i + 2]) { const a = +t[i], b = +t[i + 2], by = t[i + 3] === 'BY' ? +t[i + 4] || 1 : 1; ix.forEach((q, id) => { if (id >= a && id <= b && (id - a) % by === 0) out.push(q); }); i += by > 1 ? 4 : 2; } else has(+t[i]); }
  return [out, miss];
}
function dlgIds() {
  const d = $('#dlg'); d.innerHTML = `<h2>Select by number or group</h2><form class="f" method="dialog"><label for="ids">Type STAAD numbers, ranges or groups</label><input type="text" id="ids" placeholder="161 TO 163 324 _GROUP" autocomplete="off"><div class="btns">${[['f', 'Members'], ['n', 'Joints'], ['s', 'Plates']].map(([k, n], i) => `<label><input type="radio" name="idk" id="idk-${k}" value="${k}" ${i ? '' : 'checked'}>${n}</label>`).join('')}</div><div class="btns"><button class="btn pri" value="ok">Select</button><button class="btn" value="no">Cancel</button></div></form>`; d.showModal(); $('#ids').focus();
  d.onclose = () => { if (d.returnValue !== 'ok') return; const k = d.querySelector('[name=idk]:checked').value, [out, miss] = parseIds(k, $('#ids').value);
    if (out.length) change(() => out.forEach(i => put(k, i))); if (miss.length) toast('Not found: ' + miss.slice(0, 8).join(', ') + (miss.length > 8 ? '…' : '')); else if (!out.length) toast('No objects in that range.'); d.returnValue = ''; };
}
function dlgHelp() { const d = $('#dlg'); d.onclose = null; d.innerHTML = `<h2>Mouse and keyboard</h2><form class="f" method="dialog"><table class="keys">${[['Ctrl P', 'Exports the views as an image or a PDF report.'], ['F9', 'Envelope of combinations.'], ['Ctrl K', 'Searches numbers, sections, groups, cases and commands'], ['Click', 'Adds or removes an object'], ['Window to the right', 'Takes what lies fully inside'], ['Window to the left', 'Also takes what it touches'], ['Ctrl + click', 'Lists overlapping objects'], ['Right-click', 'Object properties and loads'], ['Wheel', 'Zooms at the cursor'], ['Middle button', 'Pans'], ['Drag with the right button', 'Rotates in 3D'], ['Cube in the 3D view', 'Click a face, edge or corner to orient the model; drag to rotate'], ['Two fingers', 'Pan and zoom'], ['Press and hold', 'Properties on touch screens'], ['PgUp and PgDn', 'Next and previous plane'], ['. and , keys', 'Next and previous load case'], ['1, 2, 3, 4', 'Plan, elevations and 3D'], ['S, L, D, G, Z', 'Select, cut, pan, rotate, zoom'], ['F, E, N, P, Esc', 'Show all, extrude, by number, previous, clear'], ['I', 'Isolate the selection or show everything again'], ['F8', 'Member forces: axial, shears, torsion and moments'], ['F6, F7, F4', 'Deformed shape, reactions and remove results'], ['Right-click on a diagram', 'Member diagrams, with values by position'], ['B', 'Show or hide the side panel'], ['O', 'Back to the initial view']].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table><div class="btns"><button class="btn pri">Close</button></div></form>`; d.showModal(); }
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
async function copy(s) { try { await navigator.clipboard.writeText(s); toast('Copied to the clipboard.'); } catch (_) { const t = el('textarea'); t.value = s; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); toast(ok ? 'Copied to the clipboard.' : 'The browser did not allow copying. Select the text by hand.'); } }

/* ---------- Archivos y arranque ---------- */
const failed = {}; const fail = m => { failed.m = m; return false; };
async function openFile(f) {
  if (!f) return; if (/\.(db|bak|zip|sdb|s2k|b2k)$/i.test(f.name)) return refuse(`${f.name} is not a STAAD input file. Choose a .std file.`);
  const w = $('#wait'); w.hidden = false; w.innerHTML = `<div class="load" role="status"><i></i>Reading ${esc(f.name)}</div>`; await new Promise(r => setTimeout(r, 40)); /* deja pintar el aviso */
  try { const b = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (_) { t = new TextDecoder('windows-1252').decode(b); } if (loadText(t, f.name) === false) refuse(failed.m); } catch (e) { refuse('Could not open the file: ' + e.message); }
}
/* Un archivo que no sirve no borra el modelo abierto */
function refuse(m) { if (M) { $('#wait').hidden = true; toast(m); } else welcome(m); }
function welcome(err) {
  $('#wait').hidden = false; $('#wait').innerHTML = `<div class="start"><h2>Open a STAAD.Pro model</h2><p>Explore it in 3D and plane by plane, select joints, members and plates, and check sections, loads and results.</p><div class="dz"><span>Find a .std file on this computer or drop it here.</span><div class="btns"><button class="btn pri" id="w-open">Browse files</button><button class="btn" id="w-demo">Open sample model</button></div>${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}</div><p class="priv">The file is read in this browser and is not sent to any server.</p></div>`;
  document.querySelector('.dz').onclick = e => run(e.target.id === 'w-demo' ? 'demo' : 'open');
}
$('#file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
let dg = 0; addEventListener('dragenter', e => { e.preventDefault(); dg++; document.body.classList.add('drag'); }); addEventListener('dragleave', () => { if (--dg <= 0) { dg = 0; document.body.classList.remove('drag'); } }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); dg = 0; document.body.classList.remove('drag'); openFile(e.dataTransfer.files[0]); });
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); if (!$('#dlg').open) palette(); return; }
  if ((e.target.matches('input:not([type=checkbox]),select,textarea') && !/^f\d$/.test(k)) || $('#dlg').open || $('#pal').open) return; if (e.ctrlKey || e.metaKey) { if (k === 'a') { e.preventDefault(); run('all'); } if (k === 'o') { e.preventDefault(); run('open'); } if (k === 'p' && M) { e.preventDefault(); run('exp'); } return; } if (e.altKey) return;
  if (k === 'escape') { if (document.querySelector('.info,.pick')) return closeInfo(); if (narrow() && $('#side').classList.contains('open')) return showSide(false); if (tool !== 'sel') return setTool('sel'); return run('clr'); }
  const m = { s: 'sel', l: 'cut', d: 'pan', g: 'rot', z: 'zoom', f: 'fit', e: 'ext', b: 'side', n: 'ids', o: 'reset', i: 'iso', p: 'ps', 1: 'v2', 2: 'v1', 3: 'v0', 4: 'v3d', pageup: 'up', pagedown: 'dn', '.': 'lnext', ',': 'lprev', '+': 'zin', '-': 'zout', f4: 'r_', f6: 'r_def', f7: 'r_reac', f8: 'ropt', f9: 'renv' }[k]; if (m) { e.preventDefault(); run(m); }
});
$('#units').innerHTML = UN.map((u, i) => `<option value="${i}">${u[0]}</option>`).join(''); $('#units').onchange = e => { U = UN[e.target.value]; if (M) { panes.forEach(p => p.head()); rebuild(); side(); closeInfo(); resBar(); } };
$('#case').onchange = e => setCase(e.target.value);
const retheme = () => { if (M) { colors(); rebuild(); side(); } else readC(); };
new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', retheme);
const ro = new ResizeObserver(() => { if (M) { panes.slice(0, nP).forEach(p => { const w = p.w, h = p.h; if (w !== p.v.clientWidth || h !== p.v.clientHeight) p.land(); p.size(); if (w && p.w && Math.abs(p.w - w) + Math.abs(p.h - h) > 2) p.cam.s *= Math.max(w / p.w, h / p.h) > 1.6 ? 1.6 : Math.max(w / p.w, h / p.h); }); draw(); } }); ro.observe($('#stage'));
$('#hid').onclick = () => A_.unhide(); $('#find').onclick = () => run('find'); $('#theme').onclick = () => run('theme'); $('#scrim').onclick = () => showSide(false);
document.querySelector('.case').onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.k); };
/* Tema: automático, claro u oscuro */
function theme(next) {
  const h = document.documentElement.dataset, seq = ['auto', 'light', 'dark']; let t = h.theme || 'auto'; if (next) { t = seq[(seq.indexOf(t) + 1) % 3]; if (t === 'auto') delete h.theme; else h.theme = t; store.set('tema', t); }
  const n = { auto: 'System theme', light: 'Light theme', dark: 'Dark theme' }[t], b = $('#theme'); b.innerHTML = ICO[t]; b.dataset.tip = n; b.setAttribute('aria-label', n + '. Change'); if (next && !$('#tip').hidden) tipOn(b);
}
/* Ancho del panel lateral */
{
  const g = $('#grip'); const w0 = +store.get('panel'); sideWidth(w0 || 300);
  const save = w => store.set('panel', sideWidth(w));
  g.onpointerdown = e => { g.setPointerCapture(e.pointerId); g.classList.add('on'); }; g.onpointermove = e => { if (g.classList.contains('on')) save(e.clientX); }; g.onpointerup = g.onpointercancel = () => g.classList.remove('on'); g.ondblclick = () => save(300);
  g.onkeydown = e => { const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]; if (d) { e.preventDefault(); save($('#side').offsetWidth + d); } };
}
/* Rótulos de los botones, con su tecla */
let tipT = 0; const tipOff = () => { clearTimeout(tipT); $('#tip').hidden = true; };
function tipOn(b) {
  const t = $('#tip'); if (!b.isConnected) return; t.innerHTML = esc(b.dataset.tip) + (b.dataset.key ? `<kbd>${esc(b.dataset.key)}</kbd>` : ''); t.hidden = false; const r = b.getBoundingClientRect(), up = r.bottom + 40 > innerHeight;
  t.style.left = Math.max(6, Math.min(innerWidth - t.offsetWidth - 6, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px'; t.style.top = (up ? r.top - t.offsetHeight - 6 : r.bottom + 6) + 'px';
}
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('[data-tip]'), was = !$('#tip').hidden; tipOff(); if (b) tipT = setTimeout(tipOn, was ? 60 : 450, b); });
document.addEventListener('focusin', e => { tipOff(); const b = e.target.closest('[data-tip]'); if (b && b.matches(':focus-visible')) tipOn(b); }); document.addEventListener('focusout', tipOff); document.addEventListener('pointerdown', tipOff, true); document.addEventListener('keydown', tipOff, true);
if (matchMedia('(hover:none)').matches) $('#file').removeAttribute('accept'); /* los selectores de celular bloquean .std por no conocer la extensión */
if (narrow()) nP = 1; theme(); readC(); syncTools(); menus(); side();
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => M ? { t: fileText.length < 2e6 ? fileText : '', name: fileName, sel: KIND.map(k => { const a = []; sel[k].forEach((v, i) => v && a.push(i)); return a; }), u: UN.indexOf(U), cs, O } : {});
const start = d => { d = d || {}; if (d.O) Object.assign(O, d.O); if (d.t) loadText(d.t, d.name); else welcome(); if (d.sel && M) { KIND.forEach((k, j) => d.sel[j].forEach(i => { if (i < sel[k].length) sel[k][i] = 1; })); if (UN[d.u]) { U = UN[d.u]; $('#units').value = d.u; } cs = d.cs && d.cs[0] === 'E' ? '' : d.cs || ''; $('#case').value = cs; panes.forEach(p => p.head()); afterSel(); } syncTools(); };
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
if (!R) toast('This browser does not provide WebGL: only labels and symbols will be shown.');
window.visor = { abrir: loadText, estado: () => ({ sel: { nudos: [...sel.n].flatMap((v, i) => v ? N[i].id : []), barras: [...sel.f].flatMap((v, i) => v ? F[i].id : []), placas: [...sel.s].flatMap((v, i) => v ? S[i].id : []) }, panes }), ejecutar: run, resultado: anRes, gobiernan: ids => govern(envRes(), ids) };
}
