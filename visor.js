/* Visor STAAD: ventanas, selección y despliegue. Usa window.parseStaad (staad-parser.js) y three.js.
   Las coordenadas de dibujo tienen siempre Z vertical; `ax` traduce a los ejes globales de STAAD. */
{
const $ = s => document.querySelector(s), el = (t, h, c) => { const e = document.createElement(t); if (h != null) e.innerHTML = h; if (c) e.className = c; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(...a), unit: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const nf = (v, d = 3) => { const a = Math.abs(v); return (a >= 1e10 || (a && a < 10 ** -d)) ? v.toExponential(3).replace('.', ',') : v.toLocaleString('es-CO', { maximumFractionDigits: a >= 1e5 ? 0 : a >= 1000 ? 1 : d }); };
const fi = n => n.toLocaleString('es-CO');
const calm = matchMedia('(prefers-reduced-motion:reduce)'), narrow = () => innerWidth <= 860;
const store = { get: k => { try { return localStorage.getItem('visor.' + k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem('visor.' + k, v); } catch (_) { } } };

/* ---------- Unidades ---------- */
const UN = [['tonf · m', 9.80665, 1, 'tonf', 'm'], ['kN · m', 1, 1, 'kN', 'm'], ['kgf · cm', .00980665, .01, 'kgf', 'cm'], ['N · mm', .001, .001, 'N', 'mm'], ['kip · ft', 4.4482216, .3048, 'kip', 'ft'], ['kip · in', 4.4482216, .0254, 'kip', 'in']];
let U = UN[0];
const L_ = (v, d) => nf(v / U[2], d) + ' ' + U[4], F_ = (v, d) => nf(v / U[1], d) + ' ' + U[3], q_ = (v, f, l, d) => nf(v / U[1] ** f / U[2] ** l, d);
const FLu = (f, l) => { const p = (u, e) => e === 1 ? u : u + (e === 2 ? '²' : '³'); const a = []; if (f) a.push(U[3]); if (l > 0) a.push(p(U[4], l)); return a.join('·') + (l < 0 ? '/' + p(U[4], -l) : ''); };
const Q_ = (v, f, l, d) => q_(v, f, l, d) + ' ' + FLu(f, l);

/* ---------- Estado ---------- */
let M = null, ax, N, F, S, sel, hid, prev = null, fileText = '', fileName = '', color = {}, facts = {};
const KIND = ['n', 'f', 's'], NAME = { n: ['nudo', 'nudos'], f: ['barra', 'barras'], s: ['placa', 'placas'] };
const O = { ext: false, fill: true, shrink: false, nodes: true, sup: true, axes: false, rel: true, ln: false, lf: false, ls: false, lsec: false, loads: true, vals: true, sapY: true, by: 'sec', fr: true, sh: true, persp: false, minus: false };
const O0 = { ...O };
let pre = null; /* objetos señalados desde el explorador */
let tool = 'sel', cs = '', nP = 2, panes = [], act = 0, lim = [[null, null], [null, null], [null, null]], big = -1;
const css = n => getComputedStyle(probe[n]).color, probe = {};
for (const n of ['pane', 'zone', 'edge', 'ink', 'dim', 'act', 'sel', 'mesh', 'load', 'sup']) { probe[n] = el('i'); probe[n].style.cssText = `display:none;color:var(--${n})`; document.body.append(probe[n]); }
let C = {}; const readC = () => { for (const n in probe) C[n] = css(n); const d = isDark(); PAL = d ? PD : PL; };
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };
const PL = ['#1240e0', '#c25a00', '#00806a', '#7a3fd0', '#8a6d00', '#0085b8', '#a03a5a', '#4d7a16', '#5a5f78', '#b04ac0'], PD = ['#7f9bff', '#ff9d4a', '#36cfae', '#bb90ff', '#dcc04a', '#53c6f2', '#f08aa6', '#9fd05a', '#aab1cc', '#e08af0'];
let PAL = PL;
const rgb = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

/* ---------- Modelo ---------- */
function loadText(text, name, keep) {
  let m; try { m = parseStaad(text); } catch (e) { return fail('No se pudo leer el archivo: ' + e.message); }
  if (!m.nodes.size) return fail('El archivo no contiene coordenadas de nudos de STAAD (JOINT COORDINATES).');
  M = m; fileText = text; fileName = name; pre = null; rows = []; document.body.classList.remove('empty'); document.title = name + ' · Visor STAAD';
  ax = M.zUp ? { n: ['X', 'Y', 'Z'], to: p => p, from: p => p, sg: [1, 1, 1], ix: [0, 1, 2] } : { n: ['X', 'Z', 'Y'], to: p => [p[0], -p[2], p[1]], from: p => [p[0], p[2], -p[1]], sg: [1, -1, 1], ix: [0, 2, 1] };
  N = [...M.nodes].map(([id, p]) => ({ id, p: ax.to(p) })); const ni = new Map(N.map((n, i) => [n.id, i]));
  F = [...M.members].map(([id, m]) => ({ id, a: ni.get(m.a), b: ni.get(m.b), m, sec: M.sections.get(m.sec), mat: M.materials.get(m.mat.toUpperCase()) }));
  S = [...M.plates].map(([id, m]) => ({ id, n: m.n.map(x => ni.get(x)), m, mat: M.materials.get(m.mat.toUpperCase()), sec: m.th ? `Placa e=${String(+m.th.toFixed(3)).replace('.', ',')} m` : 'Placa sin espesor' }));
  const inv = {}; inv.n = ni; inv.f = new Map(F.map((f, i) => [f.id, i])); inv.s = new Map(S.map((f, i) => [f.id, i])); M.ix = inv;
  F.forEach(f => { const a = N[f.a].p, b = N[f.b].p; f.L = V.len(V.sub(b, a)); f.c = V.mul(V.add(a, b), .5); f.grp = []; });
  S.forEach(s => { const p = s.n.map(i => N[i].p); s.c = V.mul(p.reduce((a, b) => V.add(a, b)), 1 / p.length); s.v = p.length > 3 ? V.cross(V.sub(p[2], p[0]), V.sub(p[3], p[1])) : V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0])); s.A = V.len(s.v) / 2; s.v = V.unit(s.v); s.grp = []; });
  const gs = [...M.groups].sort((a, b) => a[1].M.size + a[1].E.size - b[1].M.size - b[1].E.size);
  gs.forEach(([k, g]) => { g.M.forEach(id => inv.f.has(id) && F[inv.f.get(id)].grp.push(k)); g.E.forEach(id => inv.s.has(id) && S[inv.s.get(id)].grp.push(k)); });
  sel = { n: new Uint8Array(N.length), f: new Uint8Array(F.length), s: new Uint8Array(S.length) }; hid = { n: new Uint8Array(N.length), f: new Uint8Array(F.length), s: new Uint8Array(S.length) }; prev = null;
  lim = [[null, null], [null, null], [null, null]]; M.pl = planes();
  const u = UN.findIndex(u => Math.abs(u[1] / M.unit[0] - 1) < .001 && Math.abs(u[2] / M.unit[1] - 1) < .001); if (!keep) { U = UN[u < 0 ? 1 : u]; $('#units').value = UN.indexOf(U); }
  const mx = N.length ? N[0].p.map((_, k) => [N.reduce((m, n) => Math.min(m, n.p[k]), 1e99), N.reduce((m, n) => Math.max(m, n.p[k]), -1e99)]) : 0; M.box = mx; const szs = [...F.map(f => f.L), ...S.map(s => Math.sqrt(s.A))].sort((a, b) => a - b); M.sz = szs[szs.length >> 2] || 1; M.R = V.len(mx.map(a => a[1] - a[0])) / 2 || 1;
  cs = ''; $('#case').innerHTML = '<option value="">Sin cargas</option><optgroup label="Casos">' + M.loads.map(l => `<option value="${esc(l.id)}">${esc(l.id + ' ' + l.title)}</option>`).join('') + '</optgroup>' + (M.combos.length ? '<optgroup label="Combinaciones">' + M.combos.map(l => `<option value="C${esc(l.id)}">${esc(l.id + ' ' + l.title)}</option>`).join('') + '</optgroup>' : '');
  $('#fname').textContent = name; $('#wait').hidden = true; colors(); closeInfo(); layout(true); side(); status(); selBar();
}

/* Planos de cada dirección que contienen barras o placas completas */
function planes() {
  return [0, 1, 2].map(k => {
    const m = new Map(), put = (v, w) => { const q = Math.round(v * 1000) / 1000 || 0; m.set(q, (m.get(q) || 0) + w); };
    F.forEach(f => { const a = N[f.a].p, b = N[f.b].p; if (Math.abs(a[k] - b[k]) < .002) put(a[k], Math.abs(a[2] - b[2]) < f.L * .9 ? 1000 : 1); else if (k === 2 && orient(f) === 'Barras verticales') { put(a[2], 1); put(b[2], 1); } });
    S.forEach(s => { if (s.n.every(i => Math.abs(N[i].p[k] - s.c[k]) < .002)) put(s.c[k], 1000); });
    if (!m.size) N.forEach(n => put(n.p[k], 1));
    const list = [...m.keys()].sort((a, b) => a - b); let best = list[0]; m.forEach((w, v) => { if (w > m.get(best)) best = v; });
    return { list, best };
  });
}

/* Colores por categoría */
const catF = f => O.by === 'sec' ? f.m.sec || 'Sin sección' : O.by === 'mat' ? f.m.mat || 'Sin material' : O.by === 'grp' ? f.grp[0] || 'Sin grupo' : O.by === 'type' ? orient(f) : 'Barras';
const catS = s => O.by === 'sec' ? s.sec : O.by === 'mat' ? s.m.mat || 'Sin material' : O.by === 'grp' ? s.grp[0] || 'Sin grupo' : 'Placas';
const orient = f => { const d = Math.abs(N[f.a].p[2] - N[f.b].p[2]) / (f.L || 1); return d > .95 ? 'Barras verticales' : d < .26 ? 'Barras horizontales' : 'Barras inclinadas'; };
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
const VT = () => { return [['3d', '3D'], ['p2', 'Planta ' + pn(2)], ['p1', 'Alzado ' + pn(1)], ['p0', 'Alzado ' + pn(0)]]; };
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
    this.bar.innerHTML = `<select aria-label="Tipo de vista">${VT().map(([v, n]) => `<option value="${v}" ${v === this.type ? 'selected' : ''}>${n}</option>`).join('')}</select>` + (k >= 0 ? `<select class="pl" aria-label="Plano">${`<option value="">Todo (proyección)</option>` + list.map(v => `<option value="${v}" ${v === this.at ? 'selected' : ''}>${ax.n[k]} = ${L_(v * sg)}</option>`).join('')}</select><button data-s="-1" data-tip="Plano anterior" aria-label="Plano anterior"><svg viewBox="0 0 16 16"><path d="M3 6l5 5 5-5"/></svg></button><button data-s="1" data-tip="Plano siguiente" aria-label="Plano siguiente"><svg viewBox="0 0 16 16"><path d="M3 10l5-5 5 5"/></svg></button>` : '') +
      `<span class="cnt"></span><button data-s="max" data-tip="Ampliar o restaurar la ventana" aria-label="Ampliar o restaurar la ventana"><svg viewBox="0 0 16 16"><path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3"/></svg></button>`;
    const [a, b] = this.bar.querySelectorAll('select'); a.onchange = () => this.set(a.value); if (b) b.onchange = () => { this.at = b.value === '' ? null : +b.value; this.build(); draw(); };
    this.bar.querySelectorAll('button').forEach(x => x.onclick = () => { if (x.dataset.s === 'max') { big = big >= 0 ? -1 : panes.indexOf(this); layout(); } else this.step(+x.dataset.s); });
  }
  step(d) { const k = this.k; if (k < 0) return toast('Active una planta o un alzado para cambiar de plano.'); const l = M.pl[k].list, i = l.indexOf(this.at); this.at = i < 0 ? l[d > 0 ? 0 : l.length - 1] : l[Math.max(0, Math.min(l.length - 1, i + d))]; this.head(); this.build(); draw(); }
  size() { this.w = this.v.clientWidth; this.h = this.v.clientHeight; const r = devicePixelRatio || 1; this.c.width = this.w * r; this.c.height = this.h * r; }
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
    this.cam.s = Math.max((b[1] - b[0]) / Math.max(40, this.w - 90), (b[3] - b[2]) / Math.max(40, this.h - 130), only ? .004 : .0005) * (O.persp && this.k < 0 ? 1.12 : 1); this.fly(c0);
  }
  build() { /* objetos visibles y geometría */
    this.hov = null;
    const k = this.k, on = p => k < 0 || this.at === null || Math.abs(p[k] - this.at) < .003;
    const inL = p => lim.every(([a, b], j) => { const v = p[j] * ax.sg[j]; return (a === null || v >= a - 1e-4) && (b === null || v <= b + 1e-4); });
    const ok = i => on(N[i].p) && inL(N[i].p); this.fv = []; this.sv = []; this.nv = []; const un = new Uint8Array(N.length), nh = M.orphanSet || (M.orphanSet = new Set(M.orphans));
    if (O.fr) F.forEach((f, i) => { if (!hid.f[i] && ok(f.a) && ok(f.b)) { this.fv.push(i); un[f.a] = un[f.b] = 1; } });
    if (O.sh) S.forEach((s, i) => { if (!hid.s[i] && s.n.every(ok)) { this.sv.push(i); s.n.forEach(j => un[j] = 1); } });
    N.forEach((n, i) => { if (!hid.n[i] && ((un[i] || nh.has(n.id) || hid.iso) && ok(i) || (k >= 0 && this.at !== null && ok(i) && O.fr))) this.nv.push(i); });
    this.bar.querySelector('.cnt').textContent = `${fi(this.nv.length)} nudos, ${fi(this.fv.length)} barras, ${fi(this.sv.length)} placas`;
    if (!R) return; this.root.traverse(o => o.geometry && o.geometry.dispose()); this.root.clear();
    const cs_ = rgb(C.sel), me = rgb(C.mesh), cc = {}; for (const c in color) cc[c] = rgb(color[c]);
    const ln = [], tri = [], tc = [], t3 = (a, b, c, col) => { tri.push(...a, ...b, ...c); tc.push(...col, ...col, ...col); }, edge = new Set();
    this.fv.forEach(i => {
      const f = F[i], s = sel.f[i], col = s ? cs_ : cc[catF(f)]; let a = N[f.a].p, b = N[f.b].p; if (O.shrink) { const d = V.sub(b, a); a = V.add(a, d, .1); b = V.add(b, d, -.1); }
      if (O.ext && f.sec) {
        const [, y, z] = axes(f), P = f.sec.poly, at = (o, q) => V.add(V.add(o, y, q[0]), z, q[1]), A = P.map(q => at(a, q)), B = P.map(q => at(b, q)), n = P.length;
        const caps = f.sec.caps || (f.sec.caps = THREE.ShapeUtils.triangulateShape(P.map(q => new THREE.Vector2(...q)), []));
        for (let j = 0; j < n; j++) { const m = (j + 1) % n; t3(A[j], B[j], B[m], col); t3(A[j], B[m], A[m], col); }
        caps.forEach(([p, q, r]) => { t3(A[p], A[q], A[r], col); t3(B[p], B[r], B[q], col); });
        const ec = s ? cs_ : col.map(v => v * .55); for (let j = 0; j < n; j++) { const m = (j + 1) % n; ln.push([A[j], A[m], ec, 1], [B[j], B[m], ec, 1]); if (n <= 12) ln.push([A[j], B[j], ec, 1]); }
      } else ln.push([a, b, col, s ? 4 : 2.2, s]);
    });
    if (k === 2 && this.at !== null && O.fr) F.forEach((f, i) => { /* corte de columnas y pilotes en el nivel */
      if (hid.f[i] || !f.sec || orient(f) !== 'Barras verticales') return; const a = N[f.a].p, b = N[f.b].p, z = this.at; if (Math.min(a[2], b[2]) > z + .003 || Math.max(a[2], b[2]) < z - .003 || !inL(a) || !inL(b)) return;
      const c = V.add(a, V.sub(b, a), Math.max(0, Math.min(1, (z - a[2]) / (b[2] - a[2])))), [, y, w] = axes(f), Q = f.sec.poly.map(q => V.add(V.add(c, y, q[0]), w, q[1])), col = sel.f[i] ? cs_ : cc[catF(f)]; Q.forEach((q, j) => ln.push([q, Q[(j + 1) % Q.length], col, 2]));
    });
    this.sv.forEach(i => {
      const p = S[i], s = sel.s[i], col = s ? cs_ : cc[catS(p)]; let Q = p.n.map(j => N[j].p); if (O.shrink) Q = Q.map(q => V.add(q, V.sub(p.c, q), .15)); const n = Q.length;
      if (O.ext && p.m.th) { const h = p.m.th / 2, T = Q.map(q => V.add(q, p.v, h)), D = Q.map(q => V.add(q, p.v, -h)); for (let j = 1; j < n - 1; j++) { t3(T[0], T[j], T[j + 1], col); t3(D[0], D[j + 1], D[j], col); } for (let j = 0; j < n; j++) { const m = (j + 1) % n, a = p.n[j], b = p.n[m]; if (O.shrink || (M.ec || edgeCount()).get(a < b ? a * 1e7 + b : b * 1e7 + a) < 2 || hid.any) { t3(T[j], D[j], D[m], col); t3(T[j], D[m], T[m], col); } } if (s) for (let j = 0; j < n; j++) ln.push([T[j], T[(j + 1) % n], cs_, 2]); else for (let j = 0; j < n; j++) ln.push([T[j], T[(j + 1) % n], col.map(v => v * .6), 1], [D[j], D[(j + 1) % n], col.map(v => v * .6), 1]); }
      else { if (O.fill || s) for (let j = 1; j < n - 1; j++) t3(Q[0], Q[j], Q[j + 1], col); for (let j = 0; j < n; j++) { const m = (j + 1) % n; if (s) ln.push([Q[j], Q[m], cs_, 2.4, 1]); else { const a = p.n[j], b = p.n[m], e = a < b ? a * 1e7 + b : b * 1e7 + a; if (O.shrink || !edge.has(e)) { edge.add(e); ln.push([Q[j], Q[m], me, 1]); } } } }
    });
    if (tri.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); if (O.ext) g.computeVertexNormals(); this.root.add(new THREE.Mesh(g, O.ext ? mSolid : mFill)); }
    if (ln.length) { const m = new THREE.Mesh(fatGeo(ln), fat); m.frustumCulled = false; this.root.add(m); }
    if (O.nodes && this.nv.length) { const g = new THREE.BufferGeometry(), p = [], c = [], a = rgb(C.ink); this.nv.forEach(i => { p.push(...N[i].p); c.push(...(sel.n[i] ? cs_ : a)); }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.root.add(new THREE.Points(g, mPts)); }
  }
  over() { /* símbolos y textos en 2D */
    const x = this.x, r = devicePixelRatio || 1, w = this.w, h = this.h; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.font = '500 12px Inter,sans-serif'; x.textBaseline = 'middle';
    const pr = this.pr || (this.pr = []); pr.length = N.length; for (let i = 0; i < N.length; i++) pr[i] = null; const at = i => pr[i] || (pr[i] = this.P(N[i].p)); this.at2 = at;
    const vis = p => p[0] > -20 && p[0] < w + 20 && p[1] > -20 && p[1] < h + 20, occ = new Set();
    const text = (s, px, py, col, al) => { const tw = x.measureText(s).width; px = al ? px - tw / 2 : px; if (!(px > -tw && px < w && py > 0 && py < h)) return; const a = Math.floor(px / 7), b = Math.floor((px + tw) / 7), c = Math.floor((py - 6) / 7), d = Math.floor((py + 6) / 7); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) if (occ.has(i * 9973 + j)) return; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) occ.add(i * 9973 + j); x.lineWidth = 3; x.strokeStyle = C.pane; x.lineJoin = 'round'; x.strokeText(s, px, py); x.fillStyle = col; x.fillText(s, px, py); };
    if (O.sup) { x.strokeStyle = C.sup; x.fillStyle = C.pane; x.lineWidth = 1.4; const m = Math.min(1, Math.max(.3, this.gap / 26)); x.globalAlpha = m < .6 ? .55 : 1; x.beginPath();
      this.nv.forEach(i => { const s = M.supports.get(N[i].id); if (!s) return; const p = at(i); if (!vis(p)) return; const [a, b] = p; const vz = !s.free.includes(M.zUp ? 'FZ' : 'FY');
        if (s.type === 'Empotrado') { x.rect(a - 5, b, 10, 7); } else if (s.type === 'Resorte' || s.type === 'Elástico') { if (this.k === 2) x.rect(a - 3 * m, b - 3 * m, 6 * m, 6 * m); else { x.moveTo(a, b); for (let q = 1; q <= 5; q++) x.lineTo(a + (3 + q * 2.4) * m, b + (q % 2 ? -3.5 : 3.5) * m); x.lineTo(a + 18 * m, b); if (vz) { x.moveTo(a, b + .01); x.lineTo(a - 6, b + 10); x.lineTo(a + 6, b + 10); x.lineTo(a, b); } } } else { x.moveTo(a, b); x.lineTo(a - 6, b + 10); x.lineTo(a + 6, b + 10); x.closePath(); if (s.type === 'Parcial') { x.moveTo(a - 6, b + 13); x.lineTo(a + 6, b + 13); } } }); x.stroke(); x.globalAlpha = 1; }
    if (O.rel) { x.strokeStyle = C.ink; x.fillStyle = C.pane; x.lineWidth = 1.3; this.fv.forEach(i => { const q = F[i].m.rel; if (!q) return; const a = at(F[i].a), b = at(F[i].b), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(.4, 10 / l); [['START', t], ['END', 1 - t]].forEach(([e, t]) => { if (q[e] || q.BOTH) { x.beginPath(); x.arc(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 3.4, 0, 7); x.fill(); x.stroke(); } }); }); }
    const xs = Math.max(1.6, Math.min(5, this.gap * .28)); x.strokeStyle = C.sel; x.lineWidth = xs < 3 ? 1.2 : 2; x.beginPath(); this.nv.forEach(i => { if (sel.n[i]) { const p = at(i); if (vis(p)) { x.moveTo(p[0] - xs, p[1] - xs); x.lineTo(p[0] + xs, p[1] + xs); x.moveTo(p[0] + xs, p[1] - xs); x.lineTo(p[0] - xs, p[1] + xs); } } }); x.stroke();
    if (O.loads && cs) this.loads(x, at, vis, text);
    if (O.axes) this.fv.forEach(i => { const f = F[i], c = this.P(f.c); if (!vis(c)) return; axes(f).forEach((d, j) => arrow(x, c, dirPx(this, f.c, d, 24), ['#e0342a', '#12a150', '#2f6bff'][j], 5)); });
    if (O.lf || O.lsec) this.fv.forEach(i => { const f = F[i], c = this.P(f.c); if (vis(c)) text([O.lf && f.id, O.lsec && (f.m.sec || 'sin sección')].filter(Boolean).join('  '), c[0], c[1] - 9, color[catF(f)], 1); });
    if (O.ln) this.nv.forEach(i => { const p = at(i); if (vis(p)) text(String(N[i].id), p[0] + 6, p[1] - 8, C.ink); });
    if (O.ls || (O.lsec && this.sv.length)) this.sv.forEach(i => { const c = this.P(S[i].c); if (vis(c)) text([O.ls && S[i].id, O.lsec && S[i].sec].filter(Boolean).join('  '), c[0], c[1], C.dim, 1); });
    if (pre) { const on = this.on2 && this.on2.pre === pre && this.on2.fv === this.fv ? this.on2 : (this.on2 = { pre, fv: this.fv, n: new Set(this.nv), f: new Set(this.fv), s: new Set(this.sv) }); KIND.forEach(q => (pre[q] || []).forEach(i => on[q].has(i) && this.glow(x, at, q, i))); }
    if (this.hov) this.hint(x, at);
    this.cube(x, r);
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
    const s = label(o) + (o.k === 'f' ? ', ' + L_(F[o.i].L, 2) : ''), w = x.measureText(s).width + 16, a = Math.max(4, Math.min(q[0] + 14, this.w - w - 4)), b = q[1] + 44 > this.h ? q[1] - 32 : q[1] + 18;
    x.fillStyle = C.ink; x.beginPath(); x.roundRect ? x.roundRect(a, b, w, 24, 5) : x.rect(a, b, w, 24); x.fill(); x.fillStyle = C.pane; x.fillText(s, a + 8, b + 12.5);
  }
  /* Cubo de vistas: cada cara, arista y esquina lleva a su orientación */
  faces() {
    if (this.k >= 0 || this.w < 240 || this.h < 200) return []; const B = this.B, c = [this.w - 56, 58], z = 24, out = [];
    for (const k of [0, 1, 2]) for (const s of [1, -1]) {
      const n = [0, 0, 0]; n[k] = s; if (V.dot(n, B.d) < .02) continue; const v = k === 2 ? [0, 1, 0] : [0, 0, 1], u = V.cross(v, n);
      out.push({ n, u, v, z, tx: k === 2 ? (s > 0 ? 'SUP' : 'INF') : (s * ax.sg[k] > 0 ? '+' : '−') + ax.n[k], m: [V.dot(u, B.r), -V.dot(u, B.u), -V.dot(v, B.r), V.dot(v, B.u), c[0] + V.dot(n, B.r) * z, c[1] - V.dot(n, B.u) * z] });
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
      else if (i.k === 'self') notes.push(`Peso propio ${i.dir} × ${nf(i.f * k)}`); else if (i.k === 'text') notes.push((k !== 1 ? nf(k) + ' × ' : '') + i.raw);
    });
    const c = curCase(); const wd = this.w - (this.k < 0 ? 120 : 20);
    [(c.combo ? 'Combinación ' : 'Caso ') + c.id + ' ' + c.title, mF || mW || mP || mM ? `Valores en ${U[3]}, ${U[4]}` : '', ...notes].filter(Boolean).slice(0, 7).forEach((s, i) => { x.font = `${i ? 500 : 600} 12px Inter,sans-serif`; const tw = Math.min(wd, x.measureText(s).width); x.globalAlpha = .85; x.fillStyle = C.pane; x.fillRect(6, 7 + i * 17, tw + 10, 18); x.globalAlpha = 1; x.fillStyle = C.load; x.fillText(s, 11, 17 + i * 17, wd); }); x.font = '500 12px Inter,sans-serif';
  }
}
function edgeCount() { const m = new Map(); S.forEach(s => s.n.forEach((a, j) => { const b = s.n[(j + 1) % s.n.length], k = a < b ? a * 1e7 + b : b * 1e7 + a; m.set(k, (m.get(k) || 0) + 1); })); return M.ec = m; }
const dirPx = (p, o, d, L) => { const B = p.B; return [V.dot(d, B.r) * L, -V.dot(d, B.u) * L]; };
function arrow(x, a, d, col, s) { const l = Math.hypot(...d); if (l < 2) return; const u = [d[0] / l, d[1] / l], e = [a[0] + d[0], a[1] + d[1]]; x.strokeStyle = x.fillStyle = col; x.lineWidth = 1.5; x.beginPath(); x.moveTo(...a); x.lineTo(e[0] - u[0] * s, e[1] - u[1] * s); x.stroke(); x.beginPath(); x.moveTo(...e); x.lineTo(e[0] - u[0] * s * 1.6 - u[1] * s * .7, e[1] - u[1] * s * 1.6 + u[0] * s * .7); x.lineTo(e[0] - u[0] * s * 1.6 + u[1] * s * .7, e[1] - u[1] * s * 1.6 - u[0] * s * .7); x.fill(); }
/* Menú Cargas: qué contiene cada caso, y cambio de caso */
const LK = { self: 'Peso propio', joint: 'En nudos', member: 'En barras', plate: 'En placas', temp: 'Temperatura' };
const loadKinds = l => [...new Set(l.items.map(i => LK[i.k] || (/^SPECTRUM/i.test(i.raw) ? 'Espectro' : 'Otras')))].join(', ') || 'Vacío';
function setCase(v) {
  cs = v; O.loads = true; $('#case').value = v; if (tab === 'vis') pVis(); draw();
  $('#toast').classList.remove('on');
  if (v && !caseItems().some(({ i }) => /^(joint|member|plate|temp)$/.test(i.k))) toast('Este caso no tiene cargas sobre nudos, barras ni placas. Su contenido se indica en la esquina de la vista.');
}
function stepCase(d) { const s = $('#case'), n = s.options.length; setCase(s.options[(s.selectedIndex + d + n) % n].value); }
function loadMenu() {
  if (!M) return [['open', 'Abra primero un archivo .std…']]; if (!M.loads.length && !M.combos.length) return [['', 'El modelo no tiene casos de carga']];
  const on = O.loads ? cs : '', c = on && curCase();
  return [['lc_', 'Sin cargas', , 2, !on], 0, ...M.loads.map(l => ['lc_' + l.id, l.id + ' ' + l.title, loadKinds(l), 2, on === l.id]),
    ...(M.combos.length ? [0, ['lcomb', c && c.combo ? `Combinación ${c.id} ${c.title}…` : 'Combinación…', fi(M.combos.length), 2, !!(c && c.combo)]] : []),
    0, ['lnext', 'Caso siguiente', '.'], ['lprev', 'Caso anterior', ','], 0, ['vals', 'Mostrar valores', , 1]];
}
function dlgCombos() {
  const d = $('#dlg'); d.onclose = null; d.innerHTML = '<h2>Elegir combinación</h2><form class="f" method="dialog"><label for="cq">Buscar por número o nombre</label><input type="text" id="cq" autocomplete="off"><div id="cl"></div><div class="btns"><button class="btn" type="button" id="cx">Cerrar</button></div></form>';
  const name = id => (M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id) || {}).title || id;
  const list = () => { const q = $('#cq').value.trim().toUpperCase(), r = M.combos.filter(c => (c.id + ' ' + c.title).toUpperCase().includes(q)); $('#cl').innerHTML = r.slice(0, 100).map(c => `<button type="button" class="row${'C' + c.id === cs ? ' on' : ''}" data-c="C${esc(c.id)}"><span>${esc(c.id + ' ' + c.title)}<br><small>${esc(c.items.map(([id, f]) => `${nf(f)} ${name(id)}`).join(' + ').replace(/\+ -/g, '− '))}</small></span></button>`).join('') + (r.length > 100 ? `<p>Hay ${fi(r.length - 100)} más. Escriba parte del número o del nombre.</p>` : r.length ? '' : '<p>Ninguna combinación coincide.</p>'); };
  const pick = v => { d.close(); setCase(v); };
  $('#cq').oninput = list; $('#cl').onclick = e => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c); }; $('#cx').onclick = () => d.close();
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const b = $('#cl [data-c]'); if (b) pick(b.dataset.c); };
  list(); d.showModal(); $('#cq').focus();
}
const curCase = () => cs[0] === 'C' ? M.combos.find(c => 'C' + c.id === cs) : M.loads.find(l => l.id === cs);
function caseItems() { const c = curCase(); if (!c) return []; const out = [], add = (c, k, d) => { if (d > 6) return; if (!c.combo) c.items.forEach(i => out.push({ i, k })); else c.items.forEach(([id, f]) => { const l = M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id); if (l) add(l, k * f, d + 1); }); }; add(c, 1, 0); return out; }

let raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
function render() {
  if (!M) return; const st = $('#stage'), w = st.clientWidth, h = st.clientHeight, r = devicePixelRatio || 1, bx = st.getBoundingClientRect();
  if (R) { if (R.w !== w || R.h !== h || R.r !== r) { R.setPixelRatio(r); R.setSize(w, h, false); R.w = w; R.h = h; R.r = r; } }
  panes.forEach((p, i) => { if (big >= 0 && big !== i || i >= nP) return; if (p.w !== p.v.clientWidth || p.h !== p.v.clientHeight || p.c.width !== Math.floor(p.w * r)) p.size(); if (!p.w || !p.h) return; p.tick(); const c = p.camera();
    if (R) { const b = p.v.getBoundingClientRect(), y = h - (b.bottom - bx.top); R.setViewport(b.left - bx.left, y, p.w, p.h); R.setScissor(b.left - bx.left, y, p.w, p.h); R.setClearColor(new THREE.Color(C.pane), 1); R.clear(); fat.uniforms.vp.value.set(p.w, p.h); mPts.size = Math.max(1.2, Math.min(4.5, p.gap * .22)); R.render(p.scene, c); }
    p.over(); });
}
const rebuild = () => { hid.any = KIND.some(k => hid[k].includes(1)); panes.slice(0, nP).forEach(p => p.build()); hidUI(); draw(); };
function hidUI() { /* aviso y botón mientras haya objetos ocultos */
  const b = $('#hid'); b.hidden = !hid.any; b.innerHTML = `${hid.iso ? 'Selección aislada' : 'Hay objetos ocultos'} <b>Ver todo</b>`; const t = $('#tools [data-k=iso]'); if (t) t.setAttribute('aria-pressed', !!hid.any);
}
/* Acciones sobre la selección, en la ventana activa */
function selBar() {
  const TIP = { fitS: 'Acercar a la selección', only: 'Ver solo la selección', hide: 'Ocultar la selección', more: 'Totales y listas de la selección', clr: 'Quitar la selección' };
  let b = $('#selbar'); if (!count().some(Boolean) || !panes[act]) return b && b.remove();
  if (!b) { b = el('div', [['fitS', 'Acercar', ICO.zoom], ['only', 'Aislar', ICO.iso], ['hide', 'Ocultar', ICO.off], ['more', 'Detalles', ICO.list], ['clr', 'Limpiar', ICO.x]].map(([k, n, i]) => `<button type="button" data-k="${k}" aria-label="${n}" data-tip="${TIP[k]}">${i}<span>${n}</span></button>`).join('')); b.id = 'selbar'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Acciones de la selección'); b.onclick = e => { const k = e.target.closest('button'); if (k) run(k.dataset.k); }; }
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
function change(fn, quiet) { const b = snap(); fn(); if (KIND.some(k => b[k].some((v, i) => v !== sel[k][i]))) { if (b.n.includes(1) || b.f.includes(1) || b.s.includes(1)) prev = b; afterSel(); } else if (!quiet) toast(O.minus ? 'Ninguno de esos objetos estaba seleccionado.' : 'No hay objetos nuevos para seleccionar.'); }
const put = (k, i, v = !O.minus) => { if (!hid[k][i]) sel[k][i] = v ? 1 : 0; };
function afterSel() { rebuild(); status(); side(); selBar(); }
function selText() { const c = count(), t = c.map((v, i) => v ? `${fi(v)} ${NAME[KIND[i]][v > 1 ? 1 : 0]}` : '').filter(Boolean), one = c[0] + c[1] + c[2] === 1; return t.length ? t.join(', ').replace(/, ([^,]*)$/, ' y $1') + (one ? (c[0] ? ' seleccionado' : ' seleccionada') : c[0] && !c[1] && !c[2] ? ' seleccionados' : c[0] ? ' seleccionados' : ' seleccionadas') : 'Nada seleccionado'; }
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
  ps: () => { if (!prev) return toast('No hay una selección anterior.'); const c = snap(); sel = prev; prev = c; afterSel(); },
  inv: () => change(() => KIND.forEach(k => sel[k].forEach((v, i) => { if (!hid[k][i]) sel[k][i] = 1 - v; }))),
  kind: k => change(() => sel[k].forEach((_, i) => put(k, i))),
  same: () => { const f = new Set(), s = new Set(); sel.f.forEach((v, i) => v && f.add(F[i].m.sec)); sel.s.forEach((v, i) => v && s.add(S[i].sec)); if (!f.size && !s.size) return toast('Seleccione primero una barra o una placa de referencia.'); change(() => { F.forEach((o, i) => f.has(o.m.sec) && put('f', i, 1)); S.forEach((o, i) => s.has(o.sec) && put('s', i, 1)); }); },
  par: () => { const d = []; sel.f.forEach((v, i) => { if (v) { const u = V.unit(V.sub(N[F[i].b].p, N[F[i].a].p)); if (!d.some(q => Math.abs(V.dot(q, u)) > .99995)) d.push(u); } }); if (!d.length) return toast('Seleccione primero una barra de referencia.'); change(() => F.forEach((f, i) => { const u = V.unit(V.sub(N[f.b].p, N[f.a].p)); if (d.some(q => Math.abs(V.dot(q, u)) > .99995)) put('f', i, 1); })); },
  conn: () => { const u = selNodes(); if (!u.size) return toast('Seleccione primero algún objeto.'); change(() => { F.forEach((f, i) => (u.has(f.a) || u.has(f.b)) && put('f', i, 1)); S.forEach((s, i) => s.n.some(j => u.has(j)) && put('s', i, 1)); }); },
  nod: () => { const u = selNodes(); if (!u.size) return toast('Seleccione primero barras o placas.'); change(() => u.forEach(i => put('n', i, 1))); },
  supp: () => change(() => N.forEach((n, i) => M.supports.has(n.id) && put('n', i))),
  plane: k => { const u = [...selNodes()]; if (!u.length) return toast('Seleccione primero un nudo del plano.'); const v = [...new Set(u.map(i => Math.round(N[i].p[k] * 1000)))], on = i => v.some(q => Math.abs(N[i].p[k] * 1000 - q) < 3); const on1 = l => v.some(q => l.every(i => Math.abs(N[i].p[k] * 1000 - q) < 3)); change(() => { N.forEach((_, i) => on(i) && put('n', i, 1)); F.forEach((f, i) => on1([f.a, f.b]) && put('f', i, 1)); S.forEach((s, i) => on1(s.n) && put('s', i, 1)); }); },
  only: () => { /* aislar: deja a la vista solo lo seleccionado */
    if (!count().some(Boolean)) return toast('Seleccione primero los objetos que quiere aislar.'); const u = selNodes(); hid.n = hid.n.map((_, i) => u.has(i) ? 0 : 1); hid.f = sel.f.map(v => 1 - v); hid.s = sel.s.map(v => 1 - v); hid.iso = true; rebuild(); side(); panes.slice(0, nP).forEach(p => p.fit(true)); },
  unhide: () => { KIND.forEach(k => hid[k].fill(0)); hid.iso = false; rebuild(); side(); panes.slice(0, nP).forEach(p => p.fit()); },
  iso: () => hid.any ? A_.unhide() : A_.only(),
  hide: () => { if (!count().some(Boolean)) return toast('Seleccione primero los objetos que quiere ocultar.'); KIND.forEach(k => sel[k].forEach((v, i) => { if (v) { hid[k][i] = 1; sel[k][i] = 0; } })); afterSel(); },
  reset: () => { /* como recién abierto; conserva unidades, colores y orientación del peralte */
    if (count().some(Boolean)) prev = snap(); KIND.forEach(k => { sel[k].fill(0); hid[k].fill(0); }); hid.any = hid.iso = false; lim = [[null, null], [null, null], [null, null]];
    cs = ''; $('#case').value = ''; const { by, sapY } = O; Object.assign(O, O0, { by, sapY }); nP = narrow() ? 1 : 2; big = -1; act = 0;
    panes.forEach((p, i) => p.type = i || nP > 1 ? ['p2', '3d', 'p1', 'p0'][i] : '3d');
    closeInfo(); $('#toast').classList.remove('on'); setTool('sel'); layout(true); side(); status(); syncTools(); selBar(); },
  show: () => { KIND.forEach(k => hid[k].fill(0)); hid.iso = false; lim = [[null, null], [null, null], [null, null]]; side(); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); },
  more: () => { tab = 'sel'; side(); showSide(true); },
  fit: () => panes[act].fit(), fitS: () => count().some(Boolean) ? panes[act].fit(true) : toast('No hay objetos seleccionados.'),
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
    const h = hits(p, ...s.a, s.touch ? 14 : 6); if (s.m === 'ctx') { if (h[0]) info(p, h[0], s.a); return; }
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
    const same = key(was && was.o) === key(h) && (p.ch || {}).id === (c || {}).id; p.ch = c; if (!same || !h) p.hov = h ? { o: h, q } : null; if (same) return; p.v.classList.toggle('ptr', !!c); p.over();
  };
  requestAnimationFrame(step);
}
const pan = (p, dx, dy) => { const { r, u } = p.basis(), s = p.cam.s; p.cam.t = V.add(V.add(p.cam.t, r, -dx * s), u, dy * s); draw(); };
function coord(p, q) { if (!M || !p.B) return; let t = ''; const n = p.nv.find(i => { const a = p.at2(i); return Math.hypot(a[0] - q[0], a[1] - q[1]) < 6; }), f = v => nf(v / U[2], 3); if (n !== undefined) { const c = ax.from(N[n].p); t = `Nudo ${N[n].id}:  X ${f(c[0])}  Y ${f(c[1])}  Z ${f(c[2])} ${U[4]}`; } else if (p.k >= 0) { const c = p.un(...q); t = [0, 1, 2].filter(k => k !== p.k || p.at !== null).map(k => `${ax.n[k]} ${f((k === p.k ? p.at : c[k]) * ax.sg[k])}`).join('  ') + ' ' + U[4]; } $('#s-xyz').textContent = t; }
function closeInfo() { document.querySelectorAll('.info,.pick').forEach(e => e.remove()); }
const place = (e, p, q) => { p.v.append(e); e.style.left = Math.max(8, Math.min(q[0] + 12, p.w - e.offsetWidth - 8)) + 'px'; e.style.top = Math.max(8, Math.min(q[1] + 8, p.h - e.offsetHeight - 8)) + 'px'; };
const label = o => o.k === 'n' ? `Nudo ${N[o.i].id}` : o.k === 'f' ? `Barra ${F[o.i].id}, ${F[o.i].m.sec || 'sin sección'}` : `Placa ${S[o.i].id}, ${S[o.i].sec}`;
function picker(p, h, q) { closeInfo(); const e = el('div', `<b>${h.length} objetos en este punto</b>` + h.slice(0, 40).map((o, i) => `<button data-i="${i}">${sel[o.k][o.i] ? '✓ ' : ''}${esc(label(o))}</button>`).join(''), 'pick'); e.onclick = v => { const b = v.target.closest('button'); if (b) { const o = h[b.dataset.i]; closeInfo(); change(() => sel[o.k][o.i] ^= 1); } }; place(e, p, q); }

/* Información del objeto (clic derecho) */
function info(p, o, q) {
  closeInfo(); let r = [], more = ''; const row = (a, b) => b !== '' && b != null && r.push(`<tr><th>${a}</th><td>${b}</td></tr>`), vec = v => v.map((c, k) => `${'XYZ'[k]} ${nf(c / U[2])}`).join('<br>') + ' ' + U[4];
  const mat = m => { if (!m) return row('Material', 'Sin asignar'); row('Material', esc(m.name)); if (m.E) row('Módulo E', Q_(m.E, 1, -2)); if (m.dens) row('Peso específico', Q_(m.dens, 1, -3)); if (m.nu) row('Poisson', nf(m.nu)); };
  const w = weight(o.k, o.i), id = o.k === 'n' ? N[o.i].id : (o.k === 'f' ? F : S)[o.i].id;
  if (o.k === 'n') { row('Coordenadas', vec(ax.from(N[o.i].p))); const s = M.supports.get(id); row('Apoyo', s ? s.type : 'Libre'); if (s) { row('Libertades', s.free.join(' ')); for (const k in s.k) row(k, Q_(s.k[k], 1, k[1] === 'F' ? -1 : 1) + (k[1] === 'M' ? '/grado' : '')); row('Texto STAAD', esc(s.raw)); } row('Barras', F.filter(f => f.a === o.i || f.b === o.i).map(f => f.id).join(', ') || 'Ninguna'); row('Placas', S.filter(s => s.n.includes(o.i)).map(s => s.id).join(', ')); row('Grupos', [...M.groups].filter(g => g[1].J.has(id)).map(g => esc(g[0])).join('<br>')); }
  else if (o.k === 'f') { const f = F[o.i], s = f.sec; row('Nudos', `${N[f.a].id} → ${N[f.b].id}`); row('Longitud', L_(f.L)); row('Sección', esc(f.m.sec || 'Sin asignar')); if (s) { row('Tipo', esc(s.kind)); row('Peralte × ancho', `${nf(s.h / U[2])} × ${nf(s.b / U[2])} ${U[4]}`); row('Área', (s.approx ? '≈ ' : '') + Q_(s.A, 0, 2)); } row('Ángulo beta', nf(f.m.beta) + '°'); mat(f.mat); row('Peso', w ? F_(w) : ''); row('Liberaciones', f.m.rel ? Object.entries(f.m.rel).map(([a, b]) => esc((a === 'START' ? 'Inicio' : a === 'END' ? 'Fin' : 'Ambos') + ': ' + b)).join('<br>') : 'Ninguna'); row('Comportamiento', esc(f.m.type)); row('Grupos', f.grp.map(esc).join('<br>')); }
  else { const s = S[o.i]; row('Nudos', s.n.map(i => N[i].id).join(', ')); row('Espesor', s.m.th ? L_(s.m.th) : 'Sin asignar'); row('Área', Q_(s.A, 0, 2)); mat(s.mat); row('Peso', w ? F_(w) : ''); row('Centro', vec(ax.from(s.c))); row('Grupos', s.grp.map(esc).join('<br>')); }
  const lo = M.loads.flatMap(l => l.items.filter(i => i.ids && i.ids.includes(id) && (o.k === 'n' ? i.k === 'joint' : i.k === 'temp' || i.k === (o.k === 'f' ? 'member' : 'plate'))).map(i => `<tr><th>${esc(l.id + ' ' + l.title)}</th><td>${i.k === 'joint' ? Object.entries(i.f).map(([d, v]) => `${d} ${Q_(v, 1, d[0] === 'F' ? 0 : 1)}`).join('<br>') : i.k === 'temp' ? 'ΔT ' + i.v.map(v => nf(v)).join(' / ') : i.k === 'plate' ? `${esc(i.dir)} ${Q_(i.p, 1, -2)}` : `${i.q} ${esc(i.dir)} ${i.v.map((v, j) => j < i.nv ? Q_(v, 1, { CON: 0, UMOM: 0, CMOM: 1 }[i.q] ?? -1) : L_(v)).join(', ')}`}</td></tr>`));
  if (lo.length) more = `<h3>Cargas asignadas</h3><table>${lo.join('')}</table>`;
  const e = el('div', `<header><span>${o.k === 'n' ? 'Nudo' : o.k === 'f' ? 'Barra' : 'Placa'} ${id}</span><button aria-label="Cerrar">${ICO.x}</button></header><div><table>${r.join('')}</table>${more}</div>`, 'info'); e.querySelector('button').onclick = closeInfo; place(e, p, q);
}
const weight = (k, i) => k === 'f' ? (F[i].sec && F[i].mat && F[i].mat.dens ? F[i].sec.A * F[i].L * F[i].mat.dens : 0) : k === 's' ? (S[i].mat && S[i].mat.dens ? S[i].A * S[i].m.th * S[i].mat.dens : 0) : 0;

/* Lista en formato STAAD con TO y continuación "-" */
function staadList(ids) { ids = [...ids].sort((a, b) => a - b); const t = []; for (let i = 0; i < ids.length;) { let j = i; while (ids[j + 1] === ids[j] + 1) j++; if (j - i > 1) t.push(`${ids[i]} TO ${ids[j]}`); else for (let k = i; k <= j; k++) t.push(String(ids[k])); i = j + 1; } let out = '', l = ''; t.join(' ').split(' ').forEach(w => { if ((l + ' ' + w).length > 72) { out += l + ' -\n'; l = w; } else l = l ? l + ' ' + w : w; }); return out + l; }

/* ---------- Panel lateral ---------- */
let tab = 'exp';
function side() {
  const n = M ? count().reduce((a, b) => a + b) : 0;
  $('.tabs').innerHTML = [['exp', 'Explorador'], ['sel', 'Selección'], ['vis', 'Vista']].map(([k, t]) => `<button role="tab" aria-selected="${k === tab}" aria-controls="p-${k}" data-k="${k}">${t}${k === 'sel' && n ? `<b>${fi(n)}</b>` : ''}</button>`).join('');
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
const setRows = () => ({ sec: tally((o, t) => t === 'f' ? o.m.sec || 'Sin sección' : o.sec), mat: tally(o => o.m.mat || 'Sin material'), grp: grpRows() });
/* El encabezado y la lista se redibujan; el filtro no, para no perder el foco al escribir */
function pExp() {
  const host = $('#p-exp');
  if (!$('#x-q')) {
    host.innerHTML = `<div id="x-head"></div><div class="xbar"><input id="x-q" type="search" placeholder="Filtrar" aria-label="Filtrar secciones, grupos y materiales" autocomplete="off"><select id="o-by" aria-label="Color por"><option value="sec">Color: sección</option><option value="mat">Color: material</option><option value="grp">Color: grupo</option><option value="type">Color: orientación</option><option value="one">Color: tipo</option></select></div><div id="x-list"></div>`;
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
  $('#x-head').innerHTML = `<h2>${esc(M.info['JOB NAME'] || M.title || fileName)}</h2><div class="facts"><div><b>${fi(N.length)}</b>nudos</div><div><b>${fi(F.length)}</b>barras</div><div><b>${fi(S.length)}</b>placas</div></div><p>${bx} ${U[4]}, eje vertical ${M.zUp ? 'Z' : 'Y'}.<br>${fi(M.loads.length)} ${M.loads.length === 1 ? 'caso' : 'casos'} y ${fi(M.combos.length)} ${M.combos.length === 1 ? 'combinación' : 'combinaciones'}.</p>`;
  xList();
}
function xList() {
  const q = plain($('#x-q').value.trim()), T = setRows(); rows = []; pre = null;
  const fold = (t, n, body) => { const open = q || !folded.has(t); return `<button type="button" class="fold" data-t="${t}" aria-expanded="${!!open}">${ICO.down}${t}<em>${fi(n)}</em></button>${open ? body : ''}`; };
  const sect = (t, m, by, eye = true) => {
    const l = [...m].filter(([k]) => plain(k).includes(q)); if (!l.length) return '';
    return fold(t, l.length, l.map(([k, o]) => {
      const has = KIND.some(q => o[q] && o[q].length), all = (z, v) => has && KIND.every(q => !o[q] || o[q].every(i => z[q][i] === v)), on = all(sel, 1), off = eye && has && ['f', 's'].every(q => !o[q] || o[q].every(i => hid[q][i])) && !!((o.f || []).length + (o.s || []).length), see = eye && (o.f || []).length + (o.s || []).length; rows.push(o); const n = KIND.reduce((a, q) => a + (o[q] ? o[q].length : 0), 0);
      return `<div class="item${on ? ' on' : ''}${off ? ' off' : ''}" data-r="${rows.length - 1}"><button type="button" class="row" aria-pressed="${on}">${O.by === by && color[k] ? `<i class="sw" style="background:${color[k]}"></i>` : ''}<span>${esc(k)}</span><em>${fi(n)}</em></button>${see ? `<button type="button" class="eye" aria-label="${off ? 'Mostrar' : 'Ocultar'} ${esc(k)}" data-tip="${off ? 'Mostrar' : 'Ocultar'}">${off ? ICO.off : ICO.eye}</button>` : ''}</div>`;
    }).join(''));
  };
  const st = new Map(); N.forEach((n, i) => { const s = M.supports.get(n.id); if (s) { const k = s.type + (s.type === 'Resorte' ? s.free.includes(M.zUp ? 'FZ' : 'FY') ? ' (vertical libre)' : ' (vertical fijo)' : ''); if (!st.has(k)) st.set(k, { n: [] }); st.get(k).n.push(i); } });
  const key = tally((o, t) => t === 'f' ? catF(o) : catS(o));
  const h = (O.by === 'type' ? sect('Orientación', key, 'type') : O.by === 'one' ? sect('Tipo', key, 'one') : '') + sect('Secciones', T.sec, 'sec') + sect('Grupos', T.grp, 'grp') + sect('Materiales', T.mat, 'mat') + sect('Apoyos', st, '', false);
  $('#x-list').innerHTML = (h || `<p>Ningún nombre contiene «${esc($('#x-q').value.trim())}».</p>`)
    + (q ? '' : M.warnings.length ? fold('Avisos de lectura', M.warnings.length, `<ul class="notes">${M.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`) : '<p>Todo el archivo se interpretó, sin avisos.</p>');
}
/* Ojo del explorador: oculta o muestra las barras y placas de un renglón */
function showRows(o, v) {
  const nd = i => { hid.n[i] = 0; };
  ['f', 's'].forEach(k => (o[k] || []).forEach(i => { hid[k][i] = v ? 0 : 1; if (!v) sel[k][i] = 0; else if (k === 'f') { nd(F[i].a); nd(F[i].b); } else S[i].n.forEach(nd); }));
  if (!KIND.some(k => hid[k].includes(1))) hid.iso = false; afterSel();
}
function pSel() {
  const c = count(), pick = k => { const a = []; sel[k].forEach((v, i) => v && a.push(i)); return a; }, f = pick('f'), s = pick('s'), n = pick('n'); if (!c.some(Boolean)) { $('#p-sel').innerHTML = '<h2>Nada seleccionado</h2><p>Haga clic en un nudo, barra o placa. Cada clic agrega o quita el objeto.</p><p>Arrastre de izquierda a derecha para tomar lo que quede completo dentro de la ventana, o de derecha a izquierda para incluir también lo que toque.</p><p>Ctrl + clic lista los objetos superpuestos. Clic derecho muestra sus propiedades.</p>'; return; }
  const L = f.reduce((a, i) => a + F[i].L, 0), vol = f.reduce((a, i) => a + (F[i].sec ? F[i].sec.A * F[i].L : 0), 0) + s.reduce((a, i) => a + S[i].A * S[i].m.th, 0), W = f.reduce((a, i) => a + weight('f', i), 0) + s.reduce((a, i) => a + weight('s', i), 0), ar = s.reduce((a, i) => a + S[i].A, 0);
  const lists = [['Nudos', n.map(i => N[i].id)], ['Barras', f.map(i => F[i].id)], ['Placas', s.map(i => S[i].id)]].filter(l => l[1].length).map(([t, a]) => [t, staadList(a), a.length]);
  const bySec = new Map(); f.forEach(i => { const o = bySec.get(F[i].m.sec) || [0, 0]; o[0]++; o[1] += F[i].L; bySec.set(F[i].m.sec, o); });
  $('#p-sel').innerHTML = `<h2>${selText()}</h2><div class="tot">${[f.length && ['Longitud de barras', L_(L, 2)], s.length && ['Área de placas', Q_(ar, 0, 2, 2)], vol && ['Volumen', Q_(vol, 0, 3, 2)], W && ['Peso propio', F_(W, 2)]].filter(Boolean).map(([t, v]) => `<div><b>${v}</b>${t}</div>`).join('')}</div>`
    + (vol ? '<p>Suma de objetos completos entre nudos, sin descontar traslapos en las uniones.</p>' : '') + (bySec.size ? `<h2>Barras por sección</h2><table>${[...bySec].map(([k, o]) => `<tr><th>${esc(k || 'Sin sección')}</th><td>${fi(o[0])}</td><td>${L_(o[1], 2)}</td></tr>`).join('')}</table>` : '')
    + lists.map(([t, x, k], i) => `<h2>${t} (${fi(k)})</h2><pre>${esc(x)}</pre><button class="btn" data-l="${i}">Copiar lista STAAD</button>`).join('') + `<div class="btns"><button class="btn" data-t="1">Copiar tabla para Excel</button></div>`;
  $('#p-sel').onclick = e => { const d = e.target.dataset; if (d.l) copy(lists[d.l][1]); if (d.t) copy([['Tipo', 'Número', 'Nudos', 'Sección', 'Material', `Longitud (${U[4]}) o área (${U[4]}²)`, `Peso (${U[3]})`], ...n.map(i => ['Nudo', N[i].id, ax.from(N[i].p).map(v => +(v / U[2]).toFixed(4)).join(' ; '), '', '', '', '']), ...f.map(i => ['Barra', F[i].id, `${N[F[i].a].id} ; ${N[F[i].b].id}`, F[i].m.sec, F[i].m.mat, +(F[i].L / U[2]).toFixed(4), +(weight('f', i) / U[1]).toFixed(4)]), ...s.map(i => ['Placa', S[i].id, S[i].n.map(j => N[j].id).join(' ; '), S[i].sec, S[i].m.mat, +(S[i].A / U[2] ** 2).toFixed(4), +(weight('s', i) / U[1]).toFixed(4)])].map(r => r.map(v => typeof v === 'number' ? String(v).replace('.', ',') : v).join('\t')).join('\n')); };
}
function pVis() {
  const ck = (k, t) => `<label><input type="checkbox" id="o-${k}" data-o="${k}" ${O[k] ? 'checked' : ''}>${t}</label>`;
  $('#p-vis').innerHTML = `<h2>Objetos</h2>${ck('nodes', 'Nudos')}${ck('fr', 'Barras')}${ck('sh', 'Placas')}${ck('sup', 'Apoyos')}${ck('rel', 'Liberaciones')}<h2>Aspecto</h2>${ck('ext', 'Secciones extruidas')}${ck('fill', 'Relleno de placas')}${ck('shrink', 'Objetos encogidos')}${ck('persp', 'Perspectiva en 3D')}${ck('axes', 'Ejes locales de barras')}<p>Eje x rojo, y verde, z azul.</p>
  ${M.zUp ? `<label>Peralte YD <select id="o-sapY"><option value="1">vertical, como SAP2000</option><option value="0">eje y local de STAAD</option></select></label>` : ''}<h2>Rótulos</h2>${ck('ln', 'Números de nudo')}${ck('lf', 'Números de barra')}${ck('ls', 'Números de placa')}${ck('lsec', 'Secciones')}<h2>Cargas</h2>${ck('loads', 'Dibujar el caso elegido')}${ck('vals', 'Valores')}
  <h2>Límites de la vista (${U[4]})</h2><div class="lim"><span></span><span>Desde</span><span>Hasta</span>${[0, 1, 2].map(k => `<b>${ax.n[k]}</b>` + [0, 1].map(j => `<input id="l-${k}${j}" aria-label="${ax.n[k]} ${j ? 'hasta' : 'desde'}" value="${lim[k][j] === null ? '' : +(lim[k][j] / U[2]).toFixed(4)}" placeholder="${nf((ax.sg[k] > 0 ? M.box[k][j] : -M.box[k][1 - j]) / U[2], 2)}">`).join('')).join('')}</div><div class="btns"><button class="btn" id="l-ok">Aplicar límites</button><button class="btn" id="l-no">Quitar</button></div>`;
  if (M.zUp) { $('#o-sapY').value = +O.sapY; $('#o-sapY').onchange = e => { O.sapY = e.target.value === '1'; rebuild(); }; }
  $('#p-vis').onchange = e => { const k = e.target.dataset.o; if (k) opt(k, e.target.checked); };
  $('#l-ok').onclick = () => { lim = [0, 1, 2].map(k => [0, 1].map(j => { const v = parseFloat($(`#l-${k}${j}`).value.replace(',', '.')); return isNaN(v) ? null : v * U[2]; })); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); }; $('#l-no').onclick = () => { lim = [[null, null], [null, null], [null, null]]; pVis(); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); };
}
function opt(k, v) { O[k] = v === undefined ? !O[k] : v; if (tab === 'vis') { pVis(); const c = $('#o-' + k); if (c && v !== undefined) c.focus(); } syncTools(); rebuild(); }

/* ---------- Menús, barra y diálogos ---------- */
const ic = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICO = {
  zoom: ic('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>'), iso: ic('<path d="M8 8h8v8H8z" fill="currentColor"/><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>'),
  eye: ic('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'), off: ic('<path d="M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6 7.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1M4 4l16 16"/>'),
  list: ic('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'), down: ic('<path d="M6 9l6 6 6-6"/>'),
  auto: ic('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'), light: ic('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>'), dark: ic('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>')
};
/* Botones: [orden, nombre, dibujo, tecla] */
const T = [['open', 'Buscar un archivo .std en el PC', ic('<path d="M3 18.5v-12h6l2 2.5h8V11M3 18.5L6 11h15.5l-3 7.5z"/>') + '<span>Abrir</span>', 'Ctrl O'], ['side', 'Panel lateral', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M10 5v14"/>'), 'B'], 0,
['sel', 'Seleccionar por clic o ventana', ic('<path d="M6 3l12 9-5 1 3 6-3 1-3-6-4 4z"/>'), 'S'], ['cut', 'Seleccionar con línea de corte', ic('<path d="M4 20L20 4M5 7h6M13 17h6" />'), 'L'], ['pan', 'Desplazar', ic('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'), 'D'], ['rot', 'Girar la vista 3D', ic('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9M20 4v5h-5"/>'), 'G'], ['zoom', 'Ampliar una ventana', ic('<rect x="4" y="4" width="11" height="11" stroke-dasharray="2 2.5"/><path d="M15 15l5 5"/>'), 'Z'], 0,
['zin', 'Acercar', ic('<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5M7 10h6M10 7v6"/>'), '+'], ['zout', 'Alejar', ic('<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5M7 10h6"/>'), '−'], ['fit', 'Ver todo el modelo', ic('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="9" y="9" width="6" height="6"/>'), 'F'], ['reset', 'Volver al estado inicial, sin selección ni cargas', ic('<path d="M3 11.5L12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6"/>'), 'O'], 0,
['v3d', 'Vista 3D', '3D', '4'], ['v2', '', '', '1'], ['v1', '', '', '2'], ['v0', '', '', '3'], ['dn', 'Plano anterior', ic('<path d="M6 9l6 6 6-6"/>'), 'Av Pág'], ['up', 'Plano siguiente', ic('<path d="M6 15l6-6 6 6"/>'), 'Re Pág'], 0,
['all', 'Seleccionar todo', 'Todo', 'Ctrl A'], ['ps', 'Recuperar la selección anterior', 'Anterior', 'P'], ['iso', 'Aislar la selección, o volver a ver todo', ICO.iso, 'I'], 0,
['ext', 'Secciones extruidas', ic('<path d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9"/>'), 'E'], ['shrink', 'Objetos encogidos', ic('<path d="M4 4h16v16H4z" stroke-dasharray="2 3"/><path d="M8 8h8v8H8z"/>')], ['ln', 'Números de nudo', ic('<circle cx="5.5" cy="18" r="2.5" fill="currentColor"/><text x="8" y="13">12</text>')], ['lf', 'Números de barra', ic('<path d="M3 20h18"/><text x="5" y="15">12</text>')], ['ls', 'Números de placa', ic('<rect x="2.5" y="4.5" width="19" height="15" rx="1"/><text x="5.2" y="16">12</text>')], 0,
['w1', 'Una ventana', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/>')], ['w2', 'Dos ventanas', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M12 5v14"/>')], ['w4', 'Cuatro ventanas', ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M12 5v14M4 12h16"/>')]];
function run(k) {
  if (k === 'open') return $('#file').click(); if (k === 'demo') return loadText(modeloEjemplo(), 'nave-de-ejemplo.std'); if (k === 'keys') return dlgHelp(); if (k === 'find') return palette(); if (k === 'theme') return theme(true);
  if (!M) return; if (k === 'side') return showSide();
  if (/^(sel|cut|pan|rot|zoom)$/.test(k)) return setTool(k); if (k[0] === 'w' && k[1]) { nP = +k[1]; big = -1; return layout(); }
  if (k === 'v3d') return panes[act].set('3d'); if (/^v\d$/.test(k)) return panes[act].set('p' + k[1]); if (k === 'up' || k === 'dn') return panes[act].step(k === 'up' ? 1 : -1);
  if (/^lc_/.test(k)) return setCase(k.slice(3)); if (k === 'lcomb') return dlgCombos(); if (k === 'lnext' || k === 'lprev') return stepCase(k === 'lnext' ? 1 : -1);
  if (/^k_/.test(k)) return A_.kind(k[2]); if (/^pl\d/.test(k)) return A_.plane(+k[2]); if (k === 'ids') return dlgIds(); if (k in O) return opt(k); A_[k] && A_[k]();
}
function setTool(t) { tool = t; panes.forEach(p => p.hov = null); syncTools(); document.querySelectorAll('.view').forEach(v => v.dataset.t = t); if (t === 'rot' && panes[act].k >= 0) toast('Una planta o un alzado no gira. Active una ventana 3D.'); }
function syncTools() {
  const nm = { v2: ['Planta ' + pn(2), pn(2)], v1: ['Alzado ' + pn(1), pn(1)], v0: ['Alzado ' + pn(0), pn(0)] }, p = panes[act]; const pressed = k => k === tool || (k === 'side' && M && ($('#side').classList.contains('open') || (!narrow() && !$('#side').hidden))) || (O[k] === true && k in O) || k === 'w' + nP || (p && (k === 'v3d' ? p.k < 0 : /^v\d$/.test(k) && p.k === +k[1]));
  const h = $('#tools'); if (!h.children.length) { h.innerHTML = T.map(t => t ? `<button data-k="${t[0]}"${t[3] ? ` data-key="${t[3]}"` : ''}${/^(sel|cut|pan|rot|zoom)$/.test(t[0]) ? ' data-g="tool"' : ''}></button>` : '<i></i>').join(''); h.onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.k); }; }
  T.filter(Boolean).forEach(([k, t, i]) => { const b = h.querySelector(`[data-k="${k}"]`), [t2, i2] = nm[k] || [t, i]; b.disabled = !M && k !== 'open'; b.dataset.tip = t2; b.setAttribute('aria-label', t2); if (b.h !== i2) { b.innerHTML = i2; b.h = i2; } if (/^(side|sel|cut|pan|rot|zoom|v3d|v\d|w\d|ext|shrink|ln|lf|ls)$/.test(k)) b.setAttribute('aria-pressed', !!pressed(k)); });
  document.querySelectorAll('.view').forEach(v => v.dataset.t = tool);
}
const MENU = () => { return [
  ['Archivo', [['open', 'Buscar archivo .std en el PC…', 'Ctrl O'], ['demo', 'Abrir el modelo de ejemplo']]],
  ['Ver', [['v3d', 'Vista 3D'], ['v2', 'Planta ' + pn(2)], ['v1', 'Alzado ' + pn(1)], ['v0', 'Alzado ' + pn(0)], ['up', 'Plano siguiente', 'Re Pág'], ['dn', 'Plano anterior', 'Av Pág'], 0, ['fit', 'Ver todo', 'F'], ['fitS', 'Acercar a la selección'], ['zoom', 'Ampliar una ventana', 'Z'], 0, ['only', 'Aislar la selección', 'I'], ['hide', 'Ocultar la selección'], ['unhide', 'Volver a ver todo'], ['show', 'Quitar ocultos y límites'], ['reset', 'Volver al estado original', 'O'], 0, ['side', 'Panel lateral', 'B'], ['persp', 'Perspectiva', , 1], ['ext', 'Secciones extruidas', 'E', 1]]],
  ['Seleccionar', [['all', 'Todo', 'Ctrl A'], ['ps', 'Selección anterior', 'P'], ['inv', 'Invertir'], ['clr', 'Limpiar', 'Esc'], 0, ['k_n', 'Todos los nudos'], ['k_f', 'Todas las barras'], ['k_s', 'Todas las placas'], ['supp', 'Nudos con apoyo'], 0, ['ids', 'Por número, grupo o rango…', 'N'], ['cut', 'Con línea de corte', 'L'], ['pl2', `En el plano ${pn(2)} del nudo elegido`], ['pl1', `En el plano ${pn(1)} del nudo elegido`], ['pl0', `En el plano ${pn(0)} del nudo elegido`], 0, ['same', 'De la misma sección'], ['par', 'Barras paralelas a la elegida'], ['conn', 'Conectados a la selección'], ['nod', 'Nudos de la selección'], 0, ['minus', 'Quitar en vez de agregar', , 1]]],
  ['Cargas', loadMenu()],
  ['Ayuda', [['find', 'Buscar objetos y comandos', 'Ctrl K'], ['keys', 'Ratón y teclado']]]]; };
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
  if (!has(p)) toast('El objeto está seleccionado, pero su tipo no se dibuja o queda fuera de los límites de la vista.');
}
function palItems(q) {
  const out = [], add = (g, t, note, go) => out.push({ g, t, note, go }), hit = t => { const p = plain(t); return plain(q).split(/\s+/).every(w => p.includes(w)); }; q = q.trim();
  if (M && q) {
    const m = q.match(/^(?:(nudos?|barras?|placas?)\s*)?(\d[\d\s,;\-]*(?:(?:to|a|by)\s*[\d\s,;\-]*)*)$/i);
    if (m) { const only = m[1] && { n: 'n', b: 'f', p: 's' }[m[1][0].toLowerCase()], tx = m[2].replace(/\ba\b/gi, 'TO'); ['f', 'n', 's'].filter(k => !only || k === only).forEach(k => { const [ids] = parseIds(k, tx); if (ids.length === 1) add('Objetos', label({ k, i: ids[0] }), 'Seleccionar y acercar', () => goTo(k, ids[0])); else if (ids.length) add('Objetos', `${fi(ids.length)} ${NAME[k][1]}: ${tx.trim()}`, 'Seleccionar', () => selectRows({ [k]: ids })); }); }
    const T = setRows(); [['Secciones', T.sec], ['Grupos', T.grp], ['Materiales', T.mat]].forEach(([g, r]) => { let n = 0; for (const [k, o] of r) if (n < 8 && hit(k)) { n++; add(g, k, fi(KIND.reduce((a, t) => a + (o[t] ? o[t].length : 0), 0)) + ' objetos', () => selectRows(o)); } });
    let n = 0; [['', M.loads], ['C', M.combos]].forEach(([c, l]) => l.forEach(o => { if (n < 12 && hit(`${c ? 'combinación' : 'caso'} ${o.id} ${o.title}`)) { n++; add('Cargas', `${o.id} ${o.title}`, c ? 'Combinación' : 'Caso', () => setCase(c + o.id)); } }));
  }
  const cmd = [...MENU().flatMap(([g, l], j) => j === 3 ? [['lc_', 'Sin cargas', g], ['lnext', 'Caso siguiente', g, '.'], ['lprev', 'Caso anterior', g, ','], ['vals', 'Mostrar valores de carga', g]] : l.filter(Boolean).map(x => [x[0], x[1], g, x[2]])), ...T.filter(t => t && /^(w\d|ln|lf|ls|shrink)$/.test(t[0])).map(t => [t[0], t[1], 'Ver', t[3]]), ['theme', 'Cambiar entre tema claro y oscuro', 'Ver']];
  const free = /^(open|demo|keys|theme)$/; cmd.filter(c => c[0] !== 'find' && (M || free.test(c[0])) && hit(c[1] + ' ' + c[2])).forEach(c => out.push({ g: 'Comandos', t: c[1], note: c[2], key: c[3], go: () => run(c[0]) }));
  return out;
}
function palette() {
  const d = $('#pal'); let at = 0, its = []; d.innerHTML = `<input type="text" id="pal-q" role="combobox" aria-expanded="true" aria-controls="pal-l" aria-label="Buscar" placeholder="${M ? 'Número, sección, grupo, caso o comando' : 'Comando'}" autocomplete="off" spellcheck="false"><div id="pal-l" role="listbox" aria-label="Resultados"></div>`;
  const q = $('#pal-q'), l = $('#pal-l');
  const mark = i => { at = i; l.querySelectorAll('[role=option]').forEach((e, j) => { e.setAttribute('aria-selected', j === i); if (j === i) { e.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', e.id); } }); };
  const list = () => { its = palItems(q.value); let g = ''; l.innerHTML = its.map((o, i) => (o.g !== g ? `<h3>${g = o.g}</h3>` : '') + `<div role="option" id="pal-${i}" data-i="${i}"><span>${esc(o.t)}</span><small>${esc(o.note || '')}</small>${o.key ? `<kbd>${esc(o.key)}</kbd>` : ''}</div>`).join('') || '<p>Sin resultados. Pruebe con un número, un rango como 1 TO 20, una sección o un comando.</p>'; l.scrollTop = 0; if (its.length) mark(0); };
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
  const d = $('#dlg'); d.innerHTML = `<h2>Seleccionar por número o grupo</h2><form class="f" method="dialog"><label for="ids">Escriba números, rangos o grupos de STAAD</label><input type="text" id="ids" placeholder="161 TO 163 324 _GRUPO" autocomplete="off"><div class="btns">${[['f', 'Barras'], ['n', 'Nudos'], ['s', 'Placas']].map(([k, n], i) => `<label><input type="radio" name="idk" id="idk-${k}" value="${k}" ${i ? '' : 'checked'}>${n}</label>`).join('')}</div><div class="btns"><button class="btn pri" value="ok">Seleccionar</button><button class="btn" value="no">Cancelar</button></div></form>`; d.showModal(); $('#ids').focus();
  d.onclose = () => { if (d.returnValue !== 'ok') return; const k = d.querySelector('[name=idk]:checked').value, [out, miss] = parseIds(k, $('#ids').value);
    if (out.length) change(() => out.forEach(i => put(k, i))); if (miss.length) toast('No existen: ' + miss.slice(0, 8).join(', ') + (miss.length > 8 ? '…' : '')); else if (!out.length) toast('Ningún objeto en ese rango.'); d.returnValue = ''; };
}
function dlgHelp() { const d = $('#dlg'); d.onclose = null; d.innerHTML = `<h2>Ratón y teclado</h2><form class="f" method="dialog"><table class="keys">${[['Ctrl K', 'Busca números, secciones, grupos, casos y comandos'], ['Clic', 'Agrega o quita un objeto'], ['Ventana hacia la derecha', 'Toma lo que queda completo dentro'], ['Ventana hacia la izquierda', 'Toma también lo que toca'], ['Ctrl + clic', 'Lista los objetos superpuestos'], ['Clic derecho', 'Propiedades y cargas del objeto'], ['Rueda', 'Acerca y aleja en el cursor'], ['Botón central', 'Desplaza'], ['Arrastrar con el derecho', 'Gira en 3D'], ['Cubo de la vista 3D', 'Clic en una cara, arista o esquina para orientar; arrastre para girar'], ['Dos dedos', 'Desplaza y amplía'], ['Mantener pulsado', 'Propiedades en pantalla táctil'], ['Re Pág y Av Pág', 'Plano siguiente y anterior'], ['Teclas . y ,', 'Caso de carga siguiente y anterior'], ['1, 2, 3, 4', 'Planta, alzados y 3D'], ['S, L, D, G, Z', 'Seleccionar, corte, desplazar, girar, ampliar'], ['F, E, N, P, Esc', 'Ver todo, extruir, por número, anterior, limpiar'], ['I', 'Aislar la selección o volver a ver todo'], ['B', 'Mostrar u ocultar el panel lateral'], ['O', 'Volver al estado original']].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table><div class="btns"><button class="btn pri">Cerrar</button></div></form>`; d.showModal(); }
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
async function copy(s) { try { await navigator.clipboard.writeText(s); toast('Copiado al portapapeles.'); } catch (_) { const t = el('textarea'); t.value = s; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); toast(ok ? 'Copiado al portapapeles.' : 'El navegador no permitió copiar. Seleccione el texto a mano.'); } }

/* ---------- Archivos y arranque ---------- */
const failed = {}; const fail = m => { failed.m = m; return false; };
async function openFile(f) {
  if (!f) return; if (/\.(db|bak|zip|sdb|s2k|b2k)$/i.test(f.name)) return refuse(`${f.name} no es un archivo de entrada de STAAD. Elija un .std.`);
  const w = $('#wait'); w.hidden = false; w.innerHTML = `<div class="load" role="status"><i></i>Leyendo ${esc(f.name)}</div>`; await new Promise(r => setTimeout(r, 40)); /* deja pintar el aviso */
  try { const b = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (_) { t = new TextDecoder('windows-1252').decode(b); } if (loadText(t, f.name) === false) refuse(failed.m); } catch (e) { refuse('No se pudo abrir el archivo: ' + e.message); }
}
/* Un archivo que no sirve no borra el modelo abierto */
function refuse(m) { if (M) { $('#wait').hidden = true; toast(m); } else welcome(m); }
function welcome(err) {
  $('#wait').hidden = false; $('#wait').innerHTML = `<div class="start"><h2>Abra un modelo de STAAD.Pro</h2><p>Recórralo en 3D y por planos, seleccione nudos, barras y placas, y revise secciones y cargas.</p><div class="dz"><span>Busque un archivo .std en su equipo o arrástrelo aquí.</span><div class="btns"><button class="btn pri" id="w-open">Buscar en el PC</button><button class="btn" id="w-demo">Ver modelo de ejemplo</button></div>${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}</div><p class="priv">El archivo se lee en este navegador y no se envía a ningún servidor.</p></div>`;
  document.querySelector('.dz').onclick = e => run(e.target.id === 'w-demo' ? 'demo' : 'open');
}
$('#file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
let dg = 0; addEventListener('dragenter', e => { e.preventDefault(); dg++; document.body.classList.add('drag'); }); addEventListener('dragleave', () => { if (--dg <= 0) { dg = 0; document.body.classList.remove('drag'); } }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); dg = 0; document.body.classList.remove('drag'); openFile(e.dataTransfer.files[0]); });
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); if (!$('#dlg').open) palette(); return; }
  if (e.target.matches('input:not([type=checkbox]),select,textarea') || $('#dlg').open || $('#pal').open) return; if (e.ctrlKey || e.metaKey) { if (k === 'a') { e.preventDefault(); run('all'); } if (k === 'o') { e.preventDefault(); run('open'); } return; } if (e.altKey) return;
  if (k === 'escape') { if (document.querySelector('.info,.pick')) return closeInfo(); if (narrow() && $('#side').classList.contains('open')) return showSide(false); if (tool !== 'sel') return setTool('sel'); return run('clr'); }
  const m = { s: 'sel', l: 'cut', d: 'pan', g: 'rot', z: 'zoom', f: 'fit', e: 'ext', b: 'side', n: 'ids', o: 'reset', i: 'iso', p: 'ps', 1: 'v2', 2: 'v1', 3: 'v0', 4: 'v3d', pageup: 'up', pagedown: 'dn', '.': 'lnext', ',': 'lprev', '+': 'zin', '-': 'zout' }[k]; if (m) { e.preventDefault(); run(m); }
});
$('#units').innerHTML = UN.map((u, i) => `<option value="${i}">${u[0]}</option>`).join(''); $('#units').onchange = e => { U = UN[e.target.value]; if (M) { panes.forEach(p => p.head()); rebuild(); side(); closeInfo(); } };
$('#case').onchange = e => setCase(e.target.value);
const retheme = () => { if (M) { colors(); rebuild(); side(); } else readC(); };
new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', retheme);
const ro = new ResizeObserver(() => { if (M) { panes.slice(0, nP).forEach(p => { const w = p.w, h = p.h; if (w !== p.v.clientWidth || h !== p.v.clientHeight) p.land(); p.size(); if (w && p.w && Math.abs(p.w - w) + Math.abs(p.h - h) > 2) p.cam.s *= Math.max(w / p.w, h / p.h) > 1.6 ? 1.6 : Math.max(w / p.w, h / p.h); }); draw(); } }); ro.observe($('#stage'));
$('#hid').onclick = () => A_.unhide(); $('#find').onclick = () => run('find'); $('#theme').onclick = () => run('theme'); $('#scrim').onclick = () => showSide(false);
document.querySelector('.case').onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.k); };
/* Tema: automático, claro u oscuro */
function theme(next) {
  const h = document.documentElement.dataset, seq = ['auto', 'light', 'dark']; let t = h.theme || 'auto'; if (next) { t = seq[(seq.indexOf(t) + 1) % 3]; if (t === 'auto') delete h.theme; else h.theme = t; store.set('tema', t); }
  const n = { auto: 'Tema según el sistema', light: 'Tema claro', dark: 'Tema oscuro' }[t], b = $('#theme'); b.innerHTML = ICO[t]; b.dataset.tip = n; b.setAttribute('aria-label', n + '. Cambiar'); if (next && !$('#tip').hidden) tipOn(b);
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
const start = d => { d = d || {}; if (d.O) Object.assign(O, d.O); if (d.t) loadText(d.t, d.name); else welcome(); if (d.sel && M) { KIND.forEach((k, j) => d.sel[j].forEach(i => { if (i < sel[k].length) sel[k][i] = 1; })); if (UN[d.u]) { U = UN[d.u]; $('#units').value = d.u; } cs = d.cs || ''; $('#case').value = cs; panes.forEach(p => p.head()); afterSel(); } syncTools(); };
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
if (!R) toast('Este navegador no ofrece WebGL: solo se verán rótulos y símbolos.');
window.visor = { abrir: loadText, estado: () => ({ sel: { nudos: [...sel.n].flatMap((v, i) => v ? N[i].id : []), barras: [...sel.f].flatMap((v, i) => v ? F[i].id : []), placas: [...sel.s].flatMap((v, i) => v ? S[i].id : []) }, panes }), ejecutar: run };
}
