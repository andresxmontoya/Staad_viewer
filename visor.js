/* Visor STAAD: ventanas, selección y despliegue. Usa window.parseStaad (staad-parser.js), window.parseStaadResults (staad-results.js) y three.js.
   Las coordenadas de dibujo tienen siempre Z vertical; `ax` traduce a los ejes globales de STAAD. */
{
const $ = s => document.querySelector(s), el = (t, h, c) => { const e = document.createElement(t); if (h != null) e.innerHTML = h; if (c) e.className = c; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(...a), unit: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
const nf = (v, d = 3) => { const a = Math.abs(v); return (a >= 1e10 || (a && a < 10 ** -d)) ? v.toExponential(3).replace('.', ',') : v.toLocaleString('es-CO', { maximumFractionDigits: a >= 1e5 ? 0 : a >= 1000 ? 1 : d }); };
const fi = n => n.toLocaleString('es-CO');

/* ---------- Unidades ---------- */
const UN = [['tonf · m', 9.80665, 1, 'tonf', 'm'], ['kN · m', 1, 1, 'kN', 'm'], ['kgf · cm', .00980665, .01, 'kgf', 'cm'], ['N · mm', .001, .001, 'N', 'mm'], ['kip · ft', 4.4482216, .3048, 'kip', 'ft'], ['kip · in', 4.4482216, .0254, 'kip', 'in']];
let U = UN[0];
const L_ = (v, d) => nf(v / U[2], d) + ' ' + U[4], F_ = (v, d) => nf(v / U[1], d) + ' ' + U[3], q_ = (v, f, l, d) => nf(v / U[1] ** f / U[2] ** l, d);
const FLu = (f, l) => { const p = (u, e) => e === 1 ? u : u + (e === 2 ? '²' : '³'); const a = []; if (f) a.push(U[3]); if (l > 0) a.push(p(U[4], l)); return a.join('·') + (l < 0 ? '/' + p(U[4], -l) : ''); };
const Q_ = (v, f, l, d) => q_(v, f, l, d) + ' ' + FLu(f, l);

/* ---------- Estado ---------- */
let M = null, ax, N, F, S, sel, hid, prev = null, fileText = '', fileName = '', color = {}, facts = {};
const KIND = ['n', 'f', 's'], NAME = { n: ['nudo', 'nudos'], f: ['barra', 'barras'], s: ['placa', 'placas'] };
const O = { ext: false, fill: true, shrink: false, nodes: true, sup: true, axes: false, rel: true, ln: false, lf: false, ls: false, lsec: false, loads: true, vals: true, sapY: true, def: false, by: 'sec', fr: true, sh: true, persp: false, minus: false };
const O0 = { ...O };
let tool = 'sel', cs = '', nP = 2, panes = [], act = 0, lim = [[null, null], [null, null], [null, null]], big = -1;
const css = n => getComputedStyle(probe[n]).color, probe = {};
for (const n of ['pane', 'ink', 'dim', 'act', 'sel', 'mesh', 'load', 'sup', 'rpos', 'rneg']) { probe[n] = el('i'); probe[n].style.cssText = `display:none;color:var(--${n})`; document.body.append(probe[n]); }
let C = {}; const readC = () => { for (const n in probe) C[n] = css(n); const d = isDark(); PAL = d ? PD : PL; };
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };
const PL = ['#1240e0', '#c25a00', '#00806a', '#7a3fd0', '#8a6d00', '#0085b8', '#a03a5a', '#4d7a16', '#5a5f78', '#b04ac0'], PD = ['#7f9bff', '#ff9d4a', '#36cfae', '#bb90ff', '#dcc04a', '#53c6f2', '#f08aa6', '#9fd05a', '#aab1cc', '#e08af0'];
let PAL = PL;
const rgb = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

/* ---------- Modelo ---------- */
function loadText(text, name, keep) {
  let m; try { m = parseStaad(text); } catch (e) { return toast('No se pudo leer el archivo: ' + e.message); }
  if (!m.nodes.size) return toast('El archivo no contiene coordenadas de nudos de STAAD (JOINT COORDINATES).');
  M = m; fileText = text; fileName = name; RS = null; RC = {}; rq = ''; O.def = false; if ($('#dlg').open) $('#dlg').close();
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
  $('#fname').textContent = name; $('#wait').hidden = true; colors(); closeInfo(); layout(true); side(); status();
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
function axes(f, lit, sap = O.sapY) {
  const x = V.unit(V.sub(N[f.b].p, N[f.a].p)), vert = Math.hypot(x[0], x[1]) < 1e-3; let y, z;
  if (M.zUp && (lit || !sap)) { if (vert) y = [0, 1, 0]; else y = V.unit(V.cross([0, 0, 1], x)); z = V.cross(x, y); }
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
/* Escala de colores de SAP2000: del mínimo (magenta) al máximo (azul), en franjas o continua */
const SAPC = [[.8, 0, .8], [.93, 0, .35], [1, .15, 0], [1, .45, 0], [1, .72, 0], [1, .95, 0], [.65, .95, 0], [.1, .85, .15], [0, .8, .6], [0, .75, .95], [0, .42, 1], [.05, .1, .9]];
const mCont = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, uniforms: { pal: { value: SAPC.map(c => new THREE.Vector3(...c)) }, cont: { value: 0 } },
  vertexShader: 'attribute float t;varying float v;void main(){v=t;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying float v;uniform vec3 pal[12];uniform float cont;void main(){float x=clamp(v,0.,1.);float f=cont>.5?x*11.:min(11.,floor(x*12.));vec3 c=pal[11];for(int i=0;i<11;i++){if(f>=float(i)&&f<float(i+1))c=mix(pal[i],pal[i+1],f-float(i));}gl_FragColor=vec4(c,1.);}'
});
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
  set(type, at) { this.type = type; const k = this.k; if (k >= 0) { this.at = at === undefined ? (k === 2 ? M.pl[k].best : null) : at; Object.assign(this.cam, k === 2 ? { az: -90, el: 90 } : k === 1 ? { az: -90, el: 0 } : { az: 0, el: 0 }); } else { this.at = null; Object.assign(this.cam, { az: -55, el: 25 }); } this.head(); this.build(); this.fit(); }
  head() {
    const k = this.k, list = k >= 0 ? M.pl[k].list : [], sg = k >= 0 ? ax.sg[k] : 1;
    this.bar.innerHTML = `<select aria-label="Tipo de vista">${VT().map(([v, n]) => `<option value="${v}" ${v === this.type ? 'selected' : ''}>${n}</option>`).join('')}</select>` + (k >= 0 ? `<select class="pl" aria-label="Plano">${`<option value="">Todo (proyección)</option>` + list.map(v => `<option value="${v}" ${v === this.at ? 'selected' : ''}>${ax.n[k]} = ${L_(v * sg)}</option>`).join('')}</select><button data-s="-1" title="Plano anterior" aria-label="Plano anterior"><svg viewBox="0 0 16 16"><path d="M3 6l5 5 5-5"/></svg></button><button data-s="1" title="Plano siguiente" aria-label="Plano siguiente"><svg viewBox="0 0 16 16"><path d="M3 10l5-5 5 5"/></svg></button>` : '') +
      `<span class="cnt"></span><button data-s="max" title="Ampliar o restaurar la ventana" aria-label="Ampliar o restaurar la ventana"><svg viewBox="0 0 16 16"><path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3"/></svg></button>`;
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
  fit(only) {
    this.size(); if (!this.w || !this.h) return; const { d, r, u } = this.basis(); let b = [1e99, -1e99, 1e99, -1e99, 1e99, -1e99], ok = 0;
    const add = i => { const p = N[i].p; ok = 1;[r, u, d].forEach((e, k) => { const v = V.dot(p, e); b[k * 2] = Math.min(b[k * 2], v); b[k * 2 + 1] = Math.max(b[k * 2 + 1], v); }); };
    if (only) { sel.n.forEach((v, i) => v && add(i)); sel.f.forEach((v, i) => v && (add(F[i].a), add(F[i].b))); sel.s.forEach((v, i) => v && S[i].n.forEach(add)); }
    else { this.fv.forEach(i => { add(F[i].a); add(F[i].b); }); this.sv.forEach(i => S[i].n.forEach(add)); if (!ok) this.nv.forEach(add); }
    if (!ok) return; const m = k => (b[k * 2] + b[k * 2 + 1]) / 2; this.cam.t = V.add(V.add(V.mul(r, m(0)), u, m(1)), d, m(2));
    this.cam.s = Math.max((b[1] - b[0]) / Math.max(40, this.w - 90), (b[3] - b[2]) / Math.max(40, this.h - 130), only ? .004 : .0005) * (O.persp && this.k < 0 ? 1.12 : 1); draw();
  }
  build() { /* objetos visibles y geometría */
    const k = this.k, on = p => k < 0 || this.at === null || Math.abs(p[k] - this.at) < .003;
    const inL = p => lim.every(([a, b], j) => { const v = p[j] * ax.sg[j]; return (a === null || v >= a - 1e-4) && (b === null || v <= b + 1e-4); });
    const ok = i => on(N[i].p) && inL(N[i].p); this.fv = []; this.sv = []; this.nv = []; const un = new Uint8Array(N.length), nh = M.orphanSet || (M.orphanSet = new Set(M.orphans));
    if (O.fr) F.forEach((f, i) => { if (!hid.f[i] && ok(f.a) && ok(f.b)) { this.fv.push(i); un[f.a] = un[f.b] = 1; } });
    if (O.sh) S.forEach((s, i) => { if (!hid.s[i] && s.n.every(ok)) { this.sv.push(i); s.n.forEach(j => un[j] = 1); } });
    N.forEach((n, i) => { if (!hid.n[i] && ((un[i] || nh.has(n.id) || hid.iso) && ok(i) || (k >= 0 && this.at !== null && ok(i) && O.fr))) this.nv.push(i); });
    this.bar.querySelector('.cnt').textContent = `${fi(this.nv.length)} nudos, ${fi(this.fv.length)} barras, ${fi(this.sv.length)} placas`;
    if (!R) return; this.root.traverse(o => o.geometry && o.geometry.dispose()); this.root.clear();
    const cs_ = rgb(C.sel), me = rgb(C.mesh), cc = {}; for (const c in color) cc[c] = rgb(color[c]);
    const df = O.def && RS ? defo() : null, ext = O.ext && !df, ghost = df ? me : null, pc = rq === 'S' && RS ? contour() : null, np = df ? i => df.at(i) : i => N[i].p, ctri = [], ct = [];
    const ln = [], tri = [], tc = [], t3 = (a, b, c, col) => { tri.push(...a, ...b, ...c); tc.push(...col, ...col, ...col); }, edge = new Set();
    this.fv.forEach(i => {
      const f = F[i], s = sel.f[i], col = s ? cs_ : cc[catF(f)]; let a = N[f.a].p, b = N[f.b].p;
      if (df) { ln.push([a, b, ghost, 1]); const q = df.bar(i); for (let j = 1; j < q.length; j++) ln.push([q[j - 1], q[j], col, s ? 4 : 2.2]); return; } if (O.shrink) { const d = V.sub(b, a); a = V.add(a, d, .1); b = V.add(b, d, -.1); }
      if (ext && f.sec) {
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
      const p = S[i], s = sel.s[i], kc = pc && pc.has(i), col = (s ? cs_ : cc[catS(p)]); let Q = p.n.map(np); if (O.shrink) Q = Q.map(q => V.add(q, V.sub(p.c, q), .15)); const n = Q.length;
      if (df) for (let j = 0; j < n; j++) { const a = p.n[j], b = p.n[(j + 1) % n], e = (a < b ? a * 1e7 + b : b * 1e7 + a) + .5; if (!edge.has(e)) { edge.add(e); ln.push([N[a].p, N[b].p, ghost, .6]); } }
      if (kc) { const w = pc.at(i); for (let j = 1; j < n - 1; j++) { ctri.push(...Q[0], ...Q[j], ...Q[j + 1]); ct.push(pc.t(w[0]), pc.t(w[j]), pc.t(w[j + 1])); } }
      if (ext && p.m.th && !kc) { const h = p.m.th / 2, T = Q.map(q => V.add(q, p.v, h)), D = Q.map(q => V.add(q, p.v, -h)); for (let j = 1; j < n - 1; j++) { t3(T[0], T[j], T[j + 1], col); t3(D[0], D[j + 1], D[j], col); } for (let j = 0; j < n; j++) { const m = (j + 1) % n, a = p.n[j], b = p.n[m]; if (O.shrink || (M.ec || edgeCount()).get(a < b ? a * 1e7 + b : b * 1e7 + a) < 2 || hid.any) { t3(T[j], D[j], D[m], col); t3(T[j], D[m], T[m], col); } } if (s) for (let j = 0; j < n; j++) ln.push([T[j], T[(j + 1) % n], cs_, 2]); else for (let j = 0; j < n; j++) ln.push([T[j], T[(j + 1) % n], col.map(v => v * .6), 1], [D[j], D[(j + 1) % n], col.map(v => v * .6), 1]); }
      else { if ((O.fill || s) && !kc) for (let j = 1; j < n - 1; j++) t3(Q[0], Q[j], Q[j + 1], col); for (let j = 0; j < n; j++) { const m = (j + 1) % n; if (s) ln.push([Q[j], Q[m], cs_, 2.4, 1]); else { const a = p.n[j], b = p.n[m], e = a < b ? a * 1e7 + b : b * 1e7 + a; if (O.shrink || !edge.has(e)) { edge.add(e); ln.push([Q[j], Q[m], me, 1]); } } } }
    });
    this.dl = rq === 'F' && RS ? this.diagrams(ln, tri, tc, ctri, ct) : null;
    if (ctri.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ctri, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(ct, 1)); mCont.uniforms.cont.value = +(rq === 'S' && RV.S.cont); this.root.add(new THREE.Mesh(g, mCont)); }
    if (tri.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); if (ext) g.computeVertexNormals(); this.root.add(new THREE.Mesh(g, ext ? mSolid : mFill)); }
    if (ln.length) { const m = new THREE.Mesh(fatGeo(ln), fat); m.frustumCulled = false; this.root.add(m); }
    if (O.nodes && this.nv.length) { const g = new THREE.BufferGeometry(), p = [], c = [], a = rgb(C.ink); this.nv.forEach(i => { p.push(...np(i)); c.push(...(sel.n[i] ? cs_ : a)); }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); this.root.add(new THREE.Points(g, mPts)); }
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
    if (RS && (rq || O.def)) this.results(x, at, vis, text);
    if (O.axes) this.fv.forEach(i => { const f = F[i], c = this.P(f.c); if (!vis(c)) return; axes(f).forEach((d, j) => arrow(x, c, dirPx(this, f.c, d, 24), ['#e0342a', '#12a150', '#2f6bff'][j], 5)); });
    if (O.lf || O.lsec) this.fv.forEach(i => { const f = F[i], c = this.P(f.c); if (vis(c)) text([O.lf && f.id, O.lsec && (f.m.sec || 'sin sección')].filter(Boolean).join('  '), c[0], c[1] - 9, color[catF(f)], 1); });
    if (O.ln) this.nv.forEach(i => { const p = at(i); if (vis(p)) text(String(N[i].id), p[0] + 6, p[1] - 8, C.ink); });
    if (O.ls || (O.lsec && this.sv.length)) this.sv.forEach(i => { const c = this.P(S[i].c); if (vis(c)) text([O.ls && S[i].id, O.lsec && S[i].sec].filter(Boolean).join('  '), c[0], c[1], C.dim, 1); });
    const B = this.B, o = [48, h - 48]; [0, 1, 2].forEach(k => { const e = [0, 0, 0]; e[k] = ax.sg[k]; const d = [V.dot(e, B.r) * 24, -V.dot(e, B.u) * 24]; if (Math.hypot(...d) < 3) return; arrow(x, o, d, C.ink, 5); x.fillStyle = C.ink; x.textAlign = 'center'; x.fillText(ax.n[k], o[0] + d[0] * 1.42, o[1] + d[1] * 1.42); x.textAlign = 'left'; });
    if (this.rb) { const [a, b, c, d] = this.rb, win = c >= a || this.rbT === 'zoom'; x.strokeStyle = C.act; x.lineWidth = 1.4; x.setLineDash(win ? [] : [6, 4]); if (this.rbT === 'cut') { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); } else { x.globalAlpha = .1; x.fillStyle = C.act; x.fillRect(a, b, c - a, d - b); x.globalAlpha = 1; x.strokeRect(a, b, c - a, d - b); } x.setLineDash([]); }
  }
  /* Diagramas sobre las barras. Los momentos se dibujan del lado en tracción. */
  diagrams(ln, tri, tc, ctri, ct) {
    const g = frameVals(); if (!g) return []; const { q, max } = g, o = RV.F, k = (o.k || (max ? .09 * M.R / max : 0)) * rk, cp = rgb(C.rpos), cn = rgb(C.rneg), ink = rgb(C.ink), d = this.basis().d, out = [], cnt = o.opt === 'cont';
    this.fv.forEach(i => {
      if (!g.has(i)) return; const f = F[i], A = N[f.a].p, x = V.unit(V.sub(N[f.b].p, A)), e = axR(f); let n = V.mul(e[q.ax], q.sg);
      if (this.k >= 0 && Math.abs(V.dot(n, d)) > .7) n = V.unit(V.cross(d, x)); /* de canto no se vería */
      const D = g.v(i), at = s => V.add(A, x, s), P = D.map(([s, v]) => V.add(at(s), n, v * k)), e1 = D.length - 1; let hi = 0;
      const seg = (s0, p0, s1, p1, v0, v1) => { const c = cnt ? ink : v0 + v1 >= 0 ? cp : cn, a = at(s0), b = at(s1), w = [...a, ...p0, ...p1, ...a, ...p1, ...b]; if (cnt) { ctri.push(...w); const t0 = g.t(v0), t1 = g.t(v1); ct.push(t0, t0, t1, t0, t1, t1); } else if (o.opt === 'fill') { tri.push(...w); for (let m = 0; m < 6; m++) tc.push(...c); } ln.push([p0, p1, c, cnt ? 1 : 1.6]); };
      D.forEach(([s, v], j) => {
        if (Math.abs(v) > Math.abs(D[hi][1])) hi = j; if (!j) return; const [r, u] = D[j - 1];
        if (u * v < 0) { const t = u / (u - v), z = r + (s - r) * t; seg(r, P[j - 1], z, at(z), u, 0); seg(z, at(z), s, P[j], 0, v); } else seg(r, P[j - 1], s, P[j], u, v);
      });
      [0, e1].forEach(j => ln.push([at(D[j][0]), P[j], cnt ? ink : D[j][1] >= 0 ? cp : cn, 1.2])); new Set([hi, 0, e1]).forEach(j => { if (Math.abs(D[j][1]) > max * 1e-3) out.push([P[j], D[j][1]]); });
    });
    return out.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 1500);
  }
  results(x, at, vis, text) {
    const c = curCase(), out = [], sp = c && parts() && parts().some(p => p.sp); let bar = null;
    out.push(c ? (c.combo ? 'Combinación ' : 'Caso ') + c.id + ' ' + c.title : 'Elija un caso o una combinación');
    const rng = (get, ids, unit, nm) => { let a = [Infinity, 0], b = [-Infinity, 0]; ids.forEach(i => get(i, (v) => { if (v < a[0]) a = [v, i]; if (v > b[0]) b = [v, i]; })); if (b[0] === -Infinity) return out.push('Sin resultados para los objetos de esta vista'); out.push(`Máx ${unit(b[0])} en ${nm(b[1])}`, `Mín ${unit(a[0])} en ${nm(a[1])}`); };
    if (c && !parts()) out.push(missing());
    else if (c && rq === 'F') {
      const g = frameVals(); if (!g) out.push('El archivo no trae fuerzas de barras para este caso'); else {
        const { q } = g; out.push(`Frame: ${q.n} (${uL(q)}) = ${q.s}`); if (q.h) out.push(q.h); rng((i, f) => g.has(i) && g.v(i).forEach(d => f(d[1])), this.fv, v => q_(v, q.f, q.l, 2), i => 'barra ' + F[i].id);
        const n = this.fv.filter(i => g.has(i) && diag(i, 5).apx).length; if (n) out.push(`${fi(n)} barras con trazo aproximado entre extremos`); if (q.st && this.fv.some(i => F[i].sec && F[i].sec.approx)) out.push('Hay perfiles con sección estimada por su nombre');
        if (sp) out.push('Con espectro: signos de STAAD y recta entre extremos'); if (RV.F.opt === 'cont') bar = g; if (RV.F.opt === 'val' && this.dl) this.dl.forEach(([p, v]) => { const s = this.P(p); if (vis(s)) text(q_(v, q.f, q.l, 2), s[0] + 3, s[1] - 7, v >= 0 ? C.rpos : C.rneg); });
      }
    } else if (c && rq === 'S') {
      const g = contour(); if (!g) out.push('El archivo no trae esfuerzos de placas para este caso'); else {
        const { q } = g; out.push(`Shell: ${q.n} (${uL(q)})` + (q.srf ? `, cara ${{ top: 'superior', bot: 'inferior', mid: 'media' }[RV.S.surf]}` : ''), 'Origen: ' + q.s, RV.S.avg === 'all' ? 'Promedio en nudos de los valores al centro de cada placa' : 'Valor al centro de cada placa');
        if (!RS.top && q.dep) out.push('No se pudo confirmar el signo de los momentos: se muestra el de STAAD'); rng((i, f) => g.has(i) && g.at(i).forEach(f), this.sv, v => q_(v, q.f, q.l, 3), i => 'placa ' + S[i].id); bar = g;
        if (sp) out.push('Con espectro: signos de STAAD'); const dd = O.def && defo(); if (O.vals && this.gap > 34) this.sv.forEach(i => { if (!g.has(i)) return; const p = this.P(dd ? V.mul(S[i].n.map(dd.at).reduce((a, b) => V.add(a, b)), 1 / S[i].n.length) : S[i].c); if (vis(p)) text(q_(g.mid(i), q.f, q.l, 2), p[0], p[1], C.ink, 1); });
      }
    } else if (c && rq === 'R') {
      const g = combine('R', 6); out.push(`Reacciones en los apoyos (${U[3]})`); if (g) { let m = 0; const ids = this.nv.filter(i => g.has[i]); ids.forEach(i => { for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(g.v[i * 6 + k])); });
        const sum = [0, 0, 0]; ids.forEach(i => { const p = at(i); for (let k = 0; k < 3; k++) { const v = g.v[i * 6 + k]; sum[k] += v; if (!m || Math.abs(v) < m * 1e-3 || !vis(p)) continue; const w = dirPx(this, N[i].p, V.mul(gdir('XYZ'[k]), Math.sign(v)), 12 + 30 * Math.abs(v) / m); if (Math.hypot(...w) < 5) { if (O.vals) text(`${'XYZ'[k]} ${q_(v, 1, 0, 2)}`, p[0] + 8, p[1] + 12, C.sup); continue; } arrow(x, [p[0] - w[0], p[1] - w[1]], w, C.sup, 5); if (O.vals) text(q_(v, 1, 0, 2), p[0] - w[0] + 4, p[1] - w[1] + 6, C.sup); } });
        if (!ids.length) out.push('No hay apoyos en esta vista'); else out.push('Suma en la vista: ' + sum.map((v, k) => `${'XYZ'[k]} ${q_(v, 1, 0, 1)}`).join(', ')); if (sp && ids.length) out.push('Con espectro: valores máximos, su suma no es el cortante basal'); const nr = this.nv.filter(i => !g.has[i] && M.supports.has(N[i].id)).length; if (nr) out.push(`${fi(nr)} apoyos sin reacción en el archivo`); }
    }
    if (c && O.def && parts()) { const g = defo(); if (g) { let m = -1, n = 0; this.nv.forEach(i => { const d = g.d(i); if (d > m) { m = d; n = i; } }); out.push(`Deformada × ${nf(g.k, g.k < 10 ? 1 : 0)}` + (m < 0 ? '' : `. Máx ${nf(m * 1000, 2)} mm en nudo ${N[n].id}`)); if (sp && !rq) out.push('Con espectro: magnitudes sin signo, no es una forma real'); } else out.push('El archivo no trae desplazamientos para este caso'); }
    const y0 = 7; out.forEach((s, i) => { const tw = Math.min(this.w - 24, x.measureText(s).width); x.globalAlpha = .86; x.fillStyle = C.pane; x.fillRect(6, y0 + i * 17, tw + 10, 18); x.globalAlpha = 1; x.fillStyle = C.ink; x.fillText(s, 11, y0 + 9 + i * 17, this.w - 24); });
    if (bar && bar.hi > bar.lo) {
      const { q, lo, hi } = bar, y = y0 + out.length * 17 + 6, w = Math.min(26, (this.w - 30) / 12), W = w * 12; if (rq === 'S' && RV.S.cont) { const g = x.createLinearGradient(11, 0, 11 + W, 0); SAPC.forEach((c, i) => g.addColorStop(i / 11, `rgb(${c.map(v => Math.round(v * 255))})`)); x.fillStyle = g; x.fillRect(11, y, W, 12); } else SAPC.forEach((c, i) => { x.fillStyle = `rgb(${c.map(v => Math.round(v * 255))})`; x.fillRect(11 + i * w, y, w, 12); });
      x.fillStyle = C.pane; x.globalAlpha = .86; x.fillRect(6, y + 12, W + 10, 18); x.globalAlpha = 1; x.fillStyle = C.ink; [0, 1, 2, 3, 4].forEach(j => { x.textAlign = j ? j < 4 ? 'center' : 'right' : 'left'; x.fillText(q_(lo + (hi - lo) * j / 4, q.f, q.l, 2), 11 + W * j / 4, y + 21); }); x.textAlign = 'left';
    }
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
    const c = curCase(); x.fillStyle = C.load; x.textAlign = 'right'; const wd = this.w - 10;
    [(c.combo ? 'Combinación ' : 'Caso ') + c.id + ' ' + c.title, mF || mW || mP || mM ? `Valores en ${U[3]}, ${U[4]}` : '', ...notes].filter(Boolean).slice(0, 7).forEach((s, i) => { const tw = Math.min(wd - 10, x.measureText(s).width); x.globalAlpha = .82; x.fillStyle = C.pane; x.fillRect(wd - tw - 6, 7 + i * 17, tw + 10, 18); x.globalAlpha = 1; x.fillStyle = C.load; x.lineWidth = 3; x.strokeStyle = C.pane; x.strokeText(s, wd, 16 + i * 17, wd - 10); x.fillText(s, wd, 16 + i * 17, wd - 10); }); x.textAlign = 'left';
  }
}
function edgeCount() { const m = new Map(); S.forEach(s => s.n.forEach((a, j) => { const b = s.n[(j + 1) % s.n.length], k = a < b ? a * 1e7 + b : b * 1e7 + a; m.set(k, (m.get(k) || 0) + 1); })); return M.ec = m; }
const dirPx = (p, o, d, L) => { const B = p.B; return [V.dot(d, B.r) * L, -V.dot(d, B.u) * L]; };
function arrow(x, a, d, col, s) { const l = Math.hypot(...d); if (l < 2) return; const u = [d[0] / l, d[1] / l], e = [a[0] + d[0], a[1] + d[1]]; x.strokeStyle = x.fillStyle = col; x.lineWidth = 1.5; x.beginPath(); x.moveTo(...a); x.lineTo(e[0] - u[0] * s, e[1] - u[1] * s); x.stroke(); x.beginPath(); x.moveTo(...e); x.lineTo(e[0] - u[0] * s * 1.6 - u[1] * s * .7, e[1] - u[1] * s * 1.6 + u[0] * s * .7); x.lineTo(e[0] - u[0] * s * 1.6 + u[1] * s * .7, e[1] - u[1] * s * 1.6 - u[0] * s * .7); x.fill(); }
/* ---------- Resultados del análisis (.ANL) ---------- */
/* Componentes de Frame como en SAP2000: eje 2 en el plano vertical de la barra y eje 3 horizontal.
   i y m: de qué fuerza interna de STAAD [N, Vy, Vz, T, My, Mz] sale y con qué signo; ax y sg: hacia dónde se dibuja un valor positivo (ejes locales de STAAD). */
const FQ = () => {
  const z = M.zUp && RS.lit, two = z ? 2 : 1, sag = 'Dibujado del lado en tracción'; /* con Z vertical, el eje 2 puede ser el z local de STAAD */
  const f = (n, i, m, ax, sg, l, s, h) => ({ n, i, m, ax, sg, f: 1, l, s, h }), st = (n, s) => ({ n, s, st: 1, ax: two, sg: 1, f: 1, l: -2, h: 'Calculado con la sección del .std. Positivo tracción' });
  return {
    P: f('Fuerza axial P', 0, 1, two, 1, 0, 'axial de STAAD, positivo tracción'), T: f('Torsión T', 3, 1, two, 1, 1, 'Mx de STAAD en el nudo final'),
    V2: z ? f('Cortante 2-2', 2, -1, 2, 1, 0, '−Fz de STAAD en el nudo inicial') : f('Cortante 2-2', 1, -1, 1, 1, 0, '−Fy de STAAD en el nudo inicial'),
    V3: z ? f('Cortante 3-3', 1, 1, 1, -1, 0, 'Fy de STAAD en el nudo inicial') : f('Cortante 3-3', 2, -1, 2, 1, 0, '−Fz de STAAD en el nudo inicial'),
    M2: z ? f('Momento 2-2', 5, -1, 1, 1, 1, '−Mz de STAAD en el nudo final', sag) : f('Momento 2-2', 4, -1, 2, -1, 1, '−My de STAAD en el nudo final', sag),
    M3: z ? f('Momento 3-3', 4, -1, 2, -1, 1, '−My de STAAD en el nudo final', sag) : f('Momento 3-3', 5, 1, 1, -1, 1, 'Mz de STAAD en el nudo final', sag),
    SA: st('Esfuerzo axial P/A', 'P/A'), SX: st('Esfuerzo S11 máximo', 'mayor P/A ± M·c/I de la sección'), SN: st('Esfuerzo S11 mínimo', 'menor P/A ± M·c/I de la sección')
  };
};
/* Componentes de Shell, a partir de a = [F11, F22, F12, M11, M22, M12, V13, V23] en ejes locales de SAP2000 */
const pr = (a, b, c, g) => (a + b) / 2 + g * Math.hypot((a - b) / 2, c), vm = (a, b, c) => Math.sqrt(Math.max(0, a * a + b * b - a * b + 3 * c * c));
const SQ = (() => {
  const o = {}, F_ = 'esfuerzos SX, SY, SXY de STAAD × espesor, girados a los ejes de SAP2000', M_ = 'momentos MX, MY, MXY de STAAD con los ejes y el signo de SAP2000', V_ = 'cortantes SQX, SQY de STAAD × espesor, girados a los ejes de SAP2000, con signo de STAAD', add = (k, n, l, s, v, e = {}) => o[k] = { n, f: 1, l, s, v, ...e };
  add('F11', 'F11', -1, F_, a => a[0]); add('F22', 'F22', -1, F_, a => a[1]); add('F12', 'F12', -1, F_, a => a[2]);
  add('FMax', 'FMax', -1, 'Principal mayor de F11, F22, F12', a => pr(a[0], a[1], a[2], 1)); add('FMin', 'FMin', -1, 'Principal menor de F11, F22, F12', a => pr(a[0], a[1], a[2], -1)); add('FVM', 'FVM', -1, 'Von Mises de F11, F22, F12', a => vm(a[0], a[1], a[2]));
  const m = { m: 1, dep: 1 }; add('M11', 'M11', 0, M_, a => a[3], m); add('M22', 'M22', 0, M_, a => a[4], m); add('M12', 'M12', 0, M_, a => a[5], m); add('MMax', 'MMax', 0, 'Principal mayor de M11, M22, M12', a => pr(a[3], a[4], a[5], 1), m); add('MMin', 'MMin', 0, 'Principal menor de M11, M22, M12', a => pr(a[3], a[4], a[5], -1), m);
  add('V13', 'V13', -1, V_, a => a[6]); add('V23', 'V23', -1, V_, a => a[7]); add('VMax', 'VMax', -1, 'Resultante de V13 y V23', a => Math.hypot(a[6], a[7]));
  const S_ = (a, t, g) => [0, 1, 2].map(k => a[k] / t - g * 6 * a[k + 3] / t / t), w = (k, s, v) => add(k, k, -2, s, (a, t, g) => v(S_(a, t, g)), { srf: 1, dep: 1 }), fm = 'F/t ∓ 6M/t²';
  w('S11', fm, q => q[0]); w('S22', fm, q => q[1]); w('S12', fm, q => q[2]); w('SMax', 'Principal mayor en la cara', q => pr(...q, 1)); w('SMin', 'Principal menor en la cara', q => pr(...q, -1)); w('SVM', 'Von Mises en la cara', q => vm(...q));
  add('S13', 'S13 promedio', -2, 'V13/t', (a, t) => a[6] / t); add('S23', 'S23 promedio', -2, 'V23/t', (a, t) => a[7] / t); add('SMaxV', 'SMaxV promedio', -2, 'VMax/t', (a, t) => Math.hypot(a[6], a[7]) / t); return o;
})();
const STY = { force: [['F11', 'F22', 'F12', 'FMax', 'FMin', 'FVM'], ['M11', 'M22', 'M12', 'MMax', 'MMin'], ['V13', 'V23', 'VMax']], stress: [['S11', 'S22', 'S12', 'SMax', 'SMin', 'SVM'], ['S13', 'S23', 'SMaxV']] };
const uL = q => q.m === 1 && q.v ? `${U[3]}·${U[4]}/${U[4]}` : FLu(q.f, q.l);
/* Opciones de los dos formularios. k: escala fija del diagrama; lo y hi: rango fijo de colores. En unidades internas (kN, m). */
const RV0 = { F: { c: 'M3', opt: 'fill', k: 0 }, S: { c: 'M11', avg: 'all', surf: 'top', cont: false, lo: null, hi: null } };
let RV = { F: { ...RV0.F }, S: { ...RV0.S } };
let RS = null, RC = {}, rq = '', rk = 1; /* resultados leídos, valores ya calculados del caso actual, magnitud elegida y factor de escala */
const memo = (k, fn) => { if (RC.cs !== cs) RC = { cs }; return k in RC ? RC[k] : (RC[k] = fn()); };

function loadResults(text, name) {
  if (!M) return toast('Abra primero el modelo .std y después sus resultados.');
  const r = parseStaadResults(text), c = r.count; if (!(c.F + c.U + c.R + c.P)) { dlgRes('Este archivo no trae tablas de resultados. STAAD solo las escribe si el .std tiene comandos PRINT.'); return; }
  const L = new Map(); let bad = 0, ok = 0; const known = new Set([...M.loads, ...M.combos].map(l => l.id)), extra = [];
  r.loads.forEach((o, id) => {
    if (!known.has(id)) extra.push(id); const t = { n: 0 }; L.set(id, t); const mk = (w, n) => ({ v: new Float64Array(w * n), has: new Uint8Array(n) });
    const fill = (k, w, ix, n) => { if (!o[k].size) return; const a = t[k] = mk(w, n); o[k].forEach((v, id) => { const i = ix.get(id); if (i === undefined || v.length < Math.min(w, 5)) return bad++; if (k === 'P') a.v.fill(NaN, i * w + 8, i * w + 11); a.v.set(v, i * w); a.has[i] = 1; ok++; }); };
    fill('U', 6, M.ix.n, N.length); fill('R', 6, M.ix.n, N.length); fill('P', 11, M.ix.s, S.length);
    if (o.F.size) { const a = t.F = mk(12, F.length); o.F.forEach((e, id) => { const i = M.ix.f.get(id), f = i === undefined ? null : F[i]; if (!f || N[f.a].id !== e.a || N[f.b].id !== e.b) return bad++; a.v.set(e.v, i * 12); a.has[i] = 1; ok++; }); }
  });
  if (!ok || bad > ok * .02) return toast('Los resultados no corresponden a este modelo: no coinciden las barras, placas o nudos.');
  /* Varios .ANL del mismo modelo se suman: el último leído reemplaza lo repetido */
  if (RS) RS.L.forEach((t, id) => { const n = L.get(id); if (!n) L.set(id, t); else for (const k of ['F', 'U', 'R', 'P']) if (!n[k] && t[k]) n[k] = t[k]; });
  RS = { L, name: name, eps: r.eps, warn: [...r.warnings, ...(bad ? [`${bad} resultados son de objetos que no están en el modelo.`] : []), ...(extra.length ? [`Casos del archivo que no están en el modelo: ${extra.slice(0, 8).join(', ')}.`] : [])] };
  RC = {}; RS.lit = localAxes(); RS.top = topSign(); rk = 1; RV = { F: { ...RV0.F }, S: { ...RV0.S } }; const any = k => [...L.values()].some(t => t[k]);
  if (!cs || !parts()) { const f = M.loads.find(l => L.has(l.id)) || M.combos.find(l => L.has(l.id)); if (f) { cs = (f.combo ? 'C' : '') + f.id; $('#case').value = cs; } }
  O.loads = false; rq = any('F') ? 'F' : any('P') ? 'S' : any('R') ? 'R' : ''; if (!rq) O.def = true; side(); rebuild();
  toast(`Resultados leídos: ${fi(L.size)} ${L.size === 1 ? 'caso' : 'casos'}.` + (RS.warn.length ? ' Hay avisos en el Explorador.' : ' Elija qué ver en el menú Resultados.'));
}
const isSpec = l => l.items.some(i => /^SPECTRUM|^TIME HISTORY/i.test(i.raw || ''));
/* De qué casos leídos sale el caso actual: [{ id, k, sp }]. null si falta alguno. */
function parts() {
  return memo('parts', () => {
    const c = curCase(); if (!c || !RS) return null; const out = new Map(); let ok = true, sp = false;
    const add = (id, k, d) => { const l = M.loads.find(l => l.id === id); if (l) { const s = isSpec(l); sp = sp || s; if (!RS.L.has(id)) ok = false; const o = out.get(id) || { id, k: 0, sp: s }; o.k += k; out.set(id, o); return; } const b = M.combos.find(l => l.id === id); if (!b || b.how || d > 6) { ok = false; return; } b.items.forEach(([i, f]) => add(i, k * f, d + 1)); };
    add(c.id, 1, 0); if (ok && out.size) return [...out.values()]; return RS.L.has(c.id) ? [{ id: c.id, k: 1, sp, direct: true }] : null;
  });
}
const missing = () => { const c = curCase(), m = []; if (c && c.combo && !c.how) { const go = (c, d) => c.items.forEach(([id]) => { const b = M.combos.find(l => l.id === id); if (b && d < 6) go(b, d + 1); else if (!RS.L.has(id) && !m.includes(id)) m.push(id); }); go(c, 0); } return m.length ? `El archivo no trae los casos ${m.slice(0, 8).join(', ')}` : 'El archivo no trae resultados de este caso'; };
/* Superposición lineal de los casos: es lo que hace LOAD COMB */
function combine(kind, w, sp) {
  return memo(kind + (sp === undefined ? '' : sp), () => {
    const ps = parts(); if (!ps) return null; const n = kind === 'F' ? F.length : kind === 'P' ? S.length : N.length, v = new Float64Array(n * w), has = new Uint8Array(n).fill(1);
    for (const p of ps) { const a = RS.L.get(p.id)[kind]; if (!a) return null; for (let i = 0; i < n; i++) has[i] &= a.has[i]; if (sp === undefined || !!p.sp === sp) for (let i = 0; i < v.length; i++) v[i] += a.v[i] * p.k; }
    return { v, has };
  });
}
/* Cargas de barra del caso, en ejes locales. El peso propio y lo demás salen del equilibrio en diag(). */
const axR = f => axes(f, RS.lit, true);
function barLoads() {
  return memo('bl', () => {
    const m = new Map(); caseItems().forEach(({ i, k }) => { if (i.k !== 'member' || !/^(UNI|LIN|TRAP|CON)$/.test(i.q)) return; i.ids.forEach(id => {
      const j = M.ix.f.get(id); if (j === undefined) return; const f = F[j], e = axR(f), g = /^(G|P)/.test(i.dir), n = 'XYZ'.indexOf(i.dir.slice(-1)), d = g ? gdir('XYZ'[n]) : null; let u = g ? e.map(a => V.dot(a, d)) : [0, 1, 2].map(q => +(q === n));
      if (i.dir[0] === 'P') u = V.mul(u, Math.sqrt(Math.max(0, 1 - V.dot(e[0], d) ** 2))); const v = i.v, L = f.L, w = [], put = (a, b, p, q) => b > a && w.push({ a, b: Math.min(b, L), p: V.mul(u, p * k), q: V.mul(u, q * k) });
      if (i.q === 'CON') w.push({ a: v[1] === undefined ? L / 2 : v[1], P: V.mul(u, v[0] * k) }); else if (i.q === 'UNI') v[2] ? put(v[1], v[2], v[0], v[0]) : put(0, L, v[0], v[0]); else if (i.q === 'TRAP') v[3] ? put(v[2], v[3], v[0], v[1]) : put(0, L, v[0], v[1]); else if (i.nv === 3 && v[2]) { put(0, L / 2, 0, v[2]); put(L / 2, L, v[2], 0); } else put(0, L, v[0], v[1] || 0);
      m.set(j, [...(m.get(j) || []), ...w]);
    }); }); return m;
  });
}
/* Diagrama [[x, valor]…] de una barra. Parte de las fuerzas de extremo de STAAD, aplica las cargas conocidas
   y reparte el resto del equilibrio como carga uniforme (peso propio). Si no cierra en el extremo final, queda marcado apx. */
function diag(i, c) {
  return memo('d' + i, () => {
    const L = F[i].L, A = combine('F', 12, false).v.subarray(i * 12, i * 12 + 12), E = combine('F', 12, true).v.subarray(i * 12, i * 12 + 12), ps = parts(), ls = barLoads().get(i) || [], one = ps.every(p => p.sp) && ps.length === 1;
    const G = x => { const g = [0, 0, 0], h = [0, 0, 0]; ls.forEach(l => { const X = x - l.a; if (X < 0) return; for (let k = 0; k < 3; k++) { if (l.P) { g[k] += l.P[k]; h[k] += l.P[k] * X; continue; } const B = l.b - l.a, t = Math.min(X, B), s = (l.q[k] - l.p[k]) / B; g[k] += l.p[k] * t + s * t * t / 2; h[k] += l.p[k] * (X * t - t * t / 2) + s * (X * t * t / 2 - t ** 3 / 3); } }); return [g, h]; };
    const gL = G(L)[0], r = [0, 1, 2].map(k => { const v = -(A[k] + A[k + 6]) - gL[k]; return Math.abs(v) > RS.eps * 1.5 ? v / L : 0; });
    const S0 = x => { const [g, h] = G(x), t = x / L; for (let k = 0; k < 3; k++) { g[k] += r[k] * x; h[k] += r[k] * x * x / 2; } return [-A[0] - g[0], A[1] + g[1], A[2] + g[2], -A[3] + (A[9] + A[3]) * t, -A[4] - x * A[2] - h[2], -A[5] + x * A[1] + h[1]]; };
    const e = S0(L), ey = A[10] - e[4], ez = A[11] - e[5], tol = q => .02 * Math.max(Math.abs(A[q]), Math.abs(A[q + 6])) + RS.eps * 3 * (1 + L); const apx = Math.abs(ey) > tol(4) || Math.abs(ez) > tol(5);
    const xs = new Set([0, L]); if (ls.length || r.some(Boolean)) for (let j = 1; j < 12; j++) xs.add(L * j / 12); ls.forEach(l => { [l.a, l.b].forEach(x => { if (x > 0 && x < L) { xs.add(x); if (l.P) xs.add(x - 1e-6 * L); } }); });
    const a0 = [-E[0], E[1], E[2], -E[3], -E[4], -E[5]], a1 = [E[6], -E[7], -E[8], E[9], E[10], E[11]], X = [...xs].sort((a, b) => a - b);
    const all = X.map(x => { const v = S0(x), t = x / L; v[4] += ey * t; v[5] += ez * t; return v.map((q, k) => q + (one ? Math.abs(a0[k]) + (Math.abs(a1[k]) - Math.abs(a0[k])) * t : a0[k] + (a1[k] - a0[k]) * t)); });
    return [0, 1, 2, 3, 4, 5].map(k => { const d = X.map((x, j) => [x, all[j][k]]); d.apx = apx && k > 3; return d; });
  })[c];
}
/* Con Z vertical hay dos lecturas de los ejes y, z locales. El peso de las barras horizontales dice cuál usó STAAD. */
function localAxes() {
  if (!M.zUp) return true; let y = 0, z = 0; const u = [0, 0, 1];
  M.loads.forEach(l => { const a = RS.L.get(l.id) && RS.L.get(l.id).F; if (!a || isSpec(l) || !l.items.some(i => i.k === 'self' && i.dir === 'Z')) return; F.forEach((f, i) => { if (!a.has[i] || f.m.beta || Math.abs(V.dot(V.unit(V.sub(N[f.b].p, N[f.a].p)), u)) > .1) return; const o = i * 12, r = k => Math.abs(a.v[o + k] + a.v[o + k + 6]); if (Math.max(r(1), r(2)) < RS.eps * 4) return; r(1) > r(2) ? y++ : z++; }); });
  return !(y > z);
}
/* Valores de Frame de la componente elegida: v(i) da [[x, valor]…] */
function frameVals() {
  const g = parts() && combine('F', 12); if (!g) return null;
  return memo('fr' + RV.F.c, () => {
    const q = FQ()[RV.F.c], ch = [], has = i => !!g.has[i] && (!q.st || !!(F[i].sec && F[i].sec.A)), v = i => ch[i] || (ch[i] = q.st ? frameStress(i, RV.F.c) : diag(i, q.i).map(([x, v]) => [x, v * q.m])); let lo = Infinity, hi = -Infinity;
    F.forEach((_, i) => { if (has(i)) v(i).forEach(d => { lo = Math.min(lo, d[1]); hi = Math.max(hi, d[1]); }); }); return { q, has, v, lo, hi, max: Math.max(Math.abs(lo), Math.abs(hi)), t: v => hi > lo ? (v - lo) / (hi - lo) : .5 };
  });
}
function secProps(s) { /* respecto al centroide de la silueta, en ejes y, z locales */
  if (s.pr) return s.pr; let A = 0, y = 0, z = 0, zz = 0, yy = 0; const P = s.poly; P.forEach((p, i) => { const r = P[(i + 1) % P.length], c = p[0] * r[1] - r[0] * p[1]; A += c / 2; y += (p[0] + r[0]) * c / 6; z += (p[1] + r[1]) * c / 6; zz += (p[0] ** 2 + p[0] * r[0] + r[0] ** 2) * c / 12; yy += (p[1] ** 2 + p[1] * r[1] + r[1] ** 2) * c / 12; });
  y /= A; z /= A; return s.pr = { Iz: Math.abs(zz - A * y * y), Iy: Math.abs(yy - A * z * z), P: P.map(p => [p[0] - y, p[1] - z]) };
}
function frameStress(i, c) {
  const s = F[i].sec, { Iz, Iy, P } = secProps(s), n = diag(i, 0), my = diag(i, 4), mz = diag(i, 5); return n.map(([x, v], j) => { const a = v / s.A; if (c === 'SA') return [x, a]; const w = P.map(([y, z]) => a - mz[j][1] * y / Iz + my[j][1] * z / Iy); return [x, c === 'SX' ? Math.max(...w) : Math.min(...w)]; });
}
/* Ejes de una placa: los de STAAD (x del punto medio del lado LI al de JK) y los que SAP2000 asigna por defecto (2 hacia arriba, o +Y si es horizontal) */
function shellAxes(s) {
  if (s.ax) return s.ax; const p = s.n.map(i => N[i].p), md = (a, b) => V.mul(V.add(p[a], p[b]), .5), q = p.length > 3, x = V.unit(q ? V.sub(md(1, 2), md(3, 0)) : V.sub(p[1], p[0])), z = V.unit(V.cross(x, q ? V.sub(md(2, 3), md(0, 1)) : V.sub(p[2], p[0]))), y = V.cross(z, x);
  const e2 = Math.hypot(z[0], z[1]) < 1e-3 ? [0, 1, 0] : V.unit(V.add([0, 0, 1], z, -z[2])), e1 = V.cross(e2, z); return s.ax = { z, e1, a: V.dot(e1, x), b: V.dot(e1, y), c: V.dot(e2, x), d: V.dot(e2, y) };
}
/* STAAD escribe los esfuerzos principales de la cara superior y von Mises en cada cara: con eso se sabe si un MX positivo
   tracciona la cara superior (+1) o la comprime (-1). 0 si los datos no permiten decidir. */
function topSign() {
  let p = 0, n = 0; RS.L.forEach(t => { if (!t.P) return; S.forEach((s, i) => {
    if (!t.P.has[i] || !s.m.th || p + n > 4000) return; const v = t.P.v.subarray(i * 11, i * 11 + 11), h = s.m.th, face = (g, f) => f([0, 1, 2].map(k => v[5 + k] + g * 6 * v[2 + k] / h / h)), sum = !isNaN(v[10]), f = sum ? q => q[0] + q[1] : q => vm(...q), a = face(1, f), b = face(-1, f), r = v[sum ? 10 : 8];
    if (Math.abs(a - b) <= .05 * Math.max(Math.abs(a), Math.abs(b)) + RS.eps * 20) return; Math.abs(r - a) < Math.abs(r - b) ? p++ : n++;
  }); });
  return p + n < 3 ? 0 : p > 3 * n ? 1 : n > 3 * p ? -1 : 0;
}
function shellBase() { /* [F11…V23] por placa, ya superpuestos y girados a los ejes de SAP2000 */
  const g = parts() && combine('P', 11); if (!g) return null;
  return memo('sb', () => {
    const v = new Float64Array(S.length * 8), sg = -(RS.top || -1); S.forEach((s, i) => { if (!g.has[i]) return; const p = g.v.subarray(i * 11, i * 11 + 11), t = s.m.th, { a, b, c, d } = shellAxes(s), rot = (x, y, w, k) => [(a * a * x + b * b * y + 2 * a * b * w) * k, (c * c * x + d * d * y + 2 * c * d * w) * k, (a * c * x + b * d * y + (a * d + b * c) * w) * k]; v.set([...rot(p[5], p[6], p[7], t), ...rot(p[2], p[3], p[4], sg), (a * p[0] + b * p[1]) * t, (c * p[0] + d * p[1]) * t], i * 8); });
    const by = N.map(() => []); S.forEach((s, i) => { if (g.has[i] && s.m.th) s.n.forEach(j => by[j].push(i)); });
    /* Se promedian solo placas de igual espesor y orientación */
    const node = (i, j) => { const o = shellAxes(S[i]), r = new Float64Array(8); let n = 0; by[j].forEach(k => { const w = shellAxes(S[k]); if (V.dot(w.z, o.z) < .95 || V.dot(w.e1, o.e1) < .95 || Math.abs(S[k].m.th - S[i].m.th) > 1e-6) return; n++; for (let c = 0; c < 8; c++) r[c] += v[k * 8 + c]; }); return r.map(x => x / n); };
    return { v, has: i => !!g.has[i] && !!S[i].m.th, node };
  });
}
function contour() {
  const b = shellBase(), o = RV.S; if (!b) return null;
  const r = memo(`ct${o.c}${o.avg}${o.surf}`, () => {
    const q = SQ[o.c], g = { top: 1, bot: -1, mid: 0 }[o.surf], ev = (i, a) => q.v(a, S[i].m.th, g), mid = i => ev(i, b.v.subarray(i * 8, i * 8 + 8)), ch = [], at = i => ch[i] || (ch[i] = o.avg === 'all' ? S[i].n.map(j => ev(i, b.node(i, j))) : S[i].n.map(() => mid(i))); let lo = Infinity, hi = -Infinity;
    S.forEach((_, i) => { if (b.has(i)) at(i).forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }); }); return { q, has: b.has, at, mid, lo, hi };
  });
  const lo = o.lo === null ? r.lo : o.lo, hi = o.hi === null ? r.hi : o.hi; return { ...r, lo, hi, t: v => hi > lo ? (v - lo) / (hi - lo) : .5 };
}
function defo() {
  const g = parts() && combine('U', 6); if (!g) return null; const d = i => Math.hypot(g.v[i * 6], g.v[i * 6 + 1], g.v[i * 6 + 2]), m = memo('um', () => N.reduce((m, _, i) => Math.max(m, d(i)), 0));
  const k = m ? .08 * M.R * rk / m : 1, vec = (i, o) => ax.to([g.v[i * 6 + o], g.v[i * 6 + o + 1], g.v[i * 6 + o + 2]]), at = i => V.add(N[i].p, vec(i, 0), k);
  return { d, k, at, bar: i => { /* curva cúbica con los giros de los nudos; recta si la barra tiene liberaciones */
    const f = F[i], A = N[f.a].p, x = V.unit(V.sub(N[f.b].p, A)), n = f.m.rel || f.m.type ? 1 : 8; if (n === 1) return [at(f.a), at(f.b)]; const ua = vec(f.a, 0), ub = vec(f.b, 0), ta = V.cross(vec(f.a, 3), x), tb = V.cross(vec(f.b, 3), x), xa = V.dot(ua, x), xb = V.dot(ub, x), va = V.add(ua, x, -xa), vb = V.add(ub, x, -xb);
    return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, t2 = t * t, t3 = t2 * t; let u = V.mul(va, 1 - 3 * t2 + 2 * t3); u = V.add(u, ta, f.L * (t - 2 * t2 + t3)); u = V.add(u, vb, 3 * t2 - 2 * t3); u = V.add(u, tb, f.L * (t3 - t2)); u = V.add(u, x, xa + (xb - xa) * t); return V.add(V.add(A, x, f.L * t), u, k); }); } };
}
function setResult(k) { rq = k; if (k || O.def) { O.loads = false; if (!cs || !parts()) { const f = M.loads.find(l => RS.L.has(l.id)); if (f) setCase(f.id); } } if (tab === 'vis') pVis(); rebuild(); }
function resMenu() {
  if (!M) return [['open', 'Abra primero un archivo .std…']]; const top = [['open', 'Abrir resultados .ANL…'], ['rhelp', 'Cómo sacarlos de STAAD…']]; if (!RS) return top;
  const any = k => [...RS.L.values()].some(t => t[k]), it = (k, n) => ['rq_' + k, n, , 2, rq === k], c = curCase(); const o = [...top, 0, it('', 'Sin diagrama')];
  o.push(0); if (any('F')) o.push(['frame', 'Fuerzas y esfuerzos en Frame…', 'F8', 2, rq === 'F']); if (any('P')) o.push(['shell', 'Fuerzas y esfuerzos en Shell…', 'F9', 2, rq === 'S']); if (any('R')) o.push(it('R', 'Reacciones en apoyos'));
  if (any('U')) o.push(0, ['def', 'Deformada', , 1]); o.push(0, ['rup', 'Ampliar la escala', ']'], ['rdn', 'Reducir la escala', '['], ['vals', 'Mostrar valores', , 1], 0, ['rcomb', c && c.combo ? `Combinación ${c.id} ${c.title}…` : 'Combinación…', fi(M.combos.length)], ['lnext', 'Caso siguiente', '.'], ['lprev', 'Caso anterior', ',']); return o;
}
/* Formularios de Frame y de Shell, con el orden de los de SAP2000 */
function dlgShow(kind) {
  if (!RS) return dlgRes('Primero hay que abrir los resultados del análisis.'); const any = k => [...RS.L.values()].some(t => t[k]); if (!any(kind === 'F' ? 'F' : 'P')) return toast(kind === 'F' ? 'El .ANL no trae fuerzas de barras (PRINT MEMBER FORCES).' : 'El .ANL no trae esfuerzos de placas (PRINT ELEMENT STRESSES).');
  const d = $('#dlg'), shell = kind === 'S', num = v => +v.toPrecision(4), fv = v => String(num(v)).replace('.', ','), rd = s => { const v = parseFloat($(s).value.replace(',', '.')); return isNaN(v) ? null : v; };
  if (d.open) d.close(); d.onclose = null;
  const radio = (n, v, t, on, x = '') => `<label><input type="radio" name="${n}" value="${v}" ${on ? 'checked' : ''} ${x}>${t}</label>`, grp = (t, h, c = '') => `<fieldset class="${c}"><legend>${t}</legend>${h}</fieldset>`;
  const cases = `<select id="fc" aria-label="Caso o combinación">${$('#case').innerHTML.replace('<option value="">Sin cargas</option>', '')}</select>`, unit = q => { const f = U[1] ** q.f * U[2] ** q.l; return f; };
  const btns = '<div class="btns all"><button class="btn" type="button" id="f-def">Valores por defecto</button><button class="btn pri" type="button" id="f-ok">Aceptar</button><button class="btn" type="button" id="f-ap">Aplicar</button><button class="btn" type="button" id="f-no">Cerrar</button></div>';
  let o = { ...RV[kind] };
  const draw_ = () => {
    if (!shell) {
      const Q = FQ(), st = !!Q[o.c].st, g = [['P', 'Fuerza axial'], ['T', 'Torsión'], ['V2', 'Cortante 2-2'], ['M2', 'Momento 2-2'], ['V3', 'Cortante 3-3'], ['M3', 'Momento 3-3']], h = [['SX', 'S11 máximo'], ['SN', 'S11 mínimo'], ['SA', 'P/A']];
      d.innerHTML = `<h2>Fuerzas y esfuerzos en Frame</h2><form class="sap">${grp('Caso o combinación', cases)}${grp('Tipo', `<div class="c2">${radio('ty', 'f', 'Fuerza', !st)}${radio('ty', 's', 'Esfuerzo', st)}</div>`)}${grp('Componente', `<div class="c2">${(st ? h : g).map(([k, n]) => radio('co', k, n, o.c === k)).join('')}</div><p id="f-src"></p>`)}`
        + grp('Escala del diagrama', radio('sc', 'a', 'Automática', !o.k) + `<label><input type="radio" name="sc" value="u" ${o.k ? 'checked' : ''}>Definida, ${U[4]} por ${uL(Q[o.c])}<input type="text" id="f-k" inputmode="decimal" aria-label="Escala" value="${o.k ? fv(o.k * unit(Q[o.c]) / U[2]) : ''}"></label>`) + grp('Opciones del diagrama', radio('op', 'fill', 'Relleno', o.opt === 'fill') + radio('op', 'cont', 'Relleno con contornos de color', o.opt === 'cont') + radio('op', 'val', 'Mostrar valores', o.opt === 'val')) + btns + '</form>';
    } else {
      const ty = STY.force.some(a => a.includes(o.c)) ? 'force' : 'stress', q = SQ[o.c], no = 'disabled title="El .ANL de STAAD no trae este dato"', auto = o.lo === null && o.hi === null;
      d.innerHTML = `<h2>Fuerzas y esfuerzos en Shell</h2><form class="sap">${grp('Caso o combinación', cases)}${grp('Tipo de componente', radio('ty', 'force', 'Fuerzas resultantes', ty === 'force') + radio('ty', 'stress', 'Esfuerzos de la placa', ty === 'stress') + radio('ty', 'x', 'Deformaciones unitarias', 0, no) + radio('ty', 'y', 'Esfuerzos y deformaciones por capa', 0, no))}`
        + grp('Rango de contornos', radio('ra', 'a', 'Automático', auto) + radio('ra', 'u', `Definido, en ${uL(q)}`, !auto) + `<label>Mínimo<input type="text" id="f-lo" inputmode="decimal" value="${o.lo === null ? '' : fv(o.lo / unit(q))}"></label><label>Máximo<input type="text" id="f-hi" inputmode="decimal" value="${o.hi === null ? '' : fv(o.hi / unit(q))}"></label>`)
        + grp('Componente', `<div class="c3">${STY[ty].map(a => [...a, ...Array(6 - a.length).fill('')].map(k => k ? radio('co', k, k, o.c === k) : '<span></span>').join('')).join('')}</div><p id="f-src"></p>`)
        + grp('Promedio', radio('av', 'none', 'Ninguno', o.avg === 'none') + radio('av', 'all', 'En todos los nudos', o.avg === 'all')) + (ty === 'stress' ? grp('Cara', radio('su', 'top', 'Superior (+3)', o.surf === 'top') + radio('su', 'mid', 'Media', o.surf === 'mid') + radio('su', 'bot', 'Inferior (−3)', o.surf === 'bot')) : '')
        + grp('Otras opciones', `<label><input type="checkbox" id="f-def3" ${O.def ? 'checked' : ''} ${any('U') ? '' : 'disabled'}>Mostrar deformada</label><label><input type="checkbox" id="f-cont" ${o.cont ? 'checked' : ''}>Contornos continuos</label>`) + btns + '</form>';
    }
    $('#fc').value = d.pick || cs; const q = shell ? SQ[o.c] : FQ()[o.c]; $('#f-src').textContent = `Origen: ${q.s}.`; wire();
  };
  const val = n => { const e = d.querySelector(`[name=${n}]:checked`); return e && e.value; };
  const read = () => { const p = { ...o, c: val('co') }; if (!shell) { const v = val('sc') === 'u' ? rd('#f-k') : null, q = FQ()[p.c]; p.opt = val('op'); p.k = v > 0 ? v * U[2] / unit(q) : 0; } else { const u = unit(SQ[p.c]), on = val('ra') === 'u', a = rd('#f-lo'), b = rd('#f-hi'); p.lo = on && a !== null ? a * u : null; p.hi = on && b !== null ? b * u : null; p.avg = val('av'); p.surf = val('su') || o.surf; p.cont = $('#f-cont').checked; } return p; };
  const apply = () => { o = read(); if (shell && o.lo !== null && o.hi !== null && o.lo >= o.hi) { toast('El mínimo del rango debe ser menor que el máximo.'); return false; } if (shell) O.def = $('#f-def3').checked; RV[kind] = o; if (!shell) rk = 1; rq = kind; O.loads = false; setCase($('#fc').value); syncTools(); return true; };
  const wire = () => {
    d.querySelector('form').onsubmit = e => { e.preventDefault(); apply(); };
    d.querySelectorAll('[name=ty],[name=co]').forEach(e => e.onchange = () => { d.pick = $('#fc').value; const old = o; o = read(); if (e.name === 'ty') o.c = { f: 'M3', s: 'SX', force: 'M11', stress: 'S11' }[e.value]; if (o.c !== old.c) { if (shell) o.lo = o.hi = null; else o.k = 0; } if (shell) O.def = $('#f-def3').checked; draw_(); const n = d.querySelector(`[name=${e.name}]:checked`); if (n) n.focus(); });
    const chk = (id, n) => { const e = $(id); if (e) e.oninput = () => { d.querySelector(`[name=${n}][value=u]`).checked = true; }; }; chk('#f-k', 'sc'); chk('#f-lo', 'ra'); chk('#f-hi', 'ra');
    $('#f-def').onclick = () => { o = { ...RV0[kind] }; if (shell) O.def = false; draw_(); }; $('#f-ap').onclick = apply; $('#f-ok').onclick = () => { if (apply()) d.close(); }; $('#f-no').onclick = () => d.close();
  };
  /* se arrastra por el título para no tapar el modelo */
  d.onpointerdown = e => { if (e.target.tagName !== 'H2' || !d.matches('.side')) return; const b = d.getBoundingClientRect(), dx = e.clientX - b.left, dy = e.clientY - b.top, mv = m => { d.style.inset = `${Math.max(0, Math.min(innerHeight - 40, m.clientY - dy))}px auto auto ${Math.max(60 - b.width, Math.min(innerWidth - 60, m.clientX - dx))}px`; }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; e.preventDefault(); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); };
  d.onkeydown = e => { if (e.key === 'Escape' && d.matches('.side')) d.close(); };
  d.style.inset = ''; d.pick = ''; d.className = 'side' + (shell ? ' wide' : ''); if (!cs) { const f = M.loads.find(l => RS.L.has(l.id)); if (f) d.pick = f.id; } draw_(); d.show();
}
/* Comandos que hacen falta en el .std para que STAAD escriba las tablas */
function printCommands() { const ids = M.loads.map(l => +l.id).filter(Boolean); return `${ids.length ? 'LOAD LIST ' + staadList(ids) + '\n' : ''}UNIT KN METER\nPRINT JOINT DISPLACEMENTS\nPRINT SUPPORT REACTION\nPRINT MEMBER FORCES${S.length ? '\nPRINT ELEMENT STRESSES' : ''}`; }
function dlgRes(msg) {
  const d = $('#dlg'), t = printCommands(); d.onclose = null; d.innerHTML = `<h2>Sacar los resultados de STAAD</h2><form class="f" method="dialog">${msg ? `<p>${esc(msg)}</p>` : ''}<p>1. En una copia del .std, pegue estas líneas después de PERFORM ANALYSIS y antes de FINISH.</p><pre>${esc(t)}</pre><p>2. Corra el análisis. STAAD escribe un archivo .ANL con el mismo nombre, en la misma carpeta.</p><p>3. Abra aquí ese .ANL. El visor calcula las combinaciones a partir de los casos básicos.</p><div class="btns"><button class="btn pri" type="button" id="rc">Copiar las líneas</button><button class="btn">Cerrar</button></div></form>`; d.className = d.style.inset = '', d.open && d.close(), d.showModal(); $('#rc').onclick = () => { copy(t); d.close(); };
}
/* Tabla de resultados de un objeto para el caso actual */
function resRows(k, i) {
  const c = curCase(); if (!RS || !c || !parts()) return ''; const tr = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`, r = [];
  const six = (g, o, nm, l) => nm.map((n, j) => tr(n, Q_(g.v[o + j], 1, j > 2 ? l : 0, 3)));
  if (k === 'n') { const u = combine('U', 6), q = combine('R', 6); if (u && u.has[i]) { ['X', 'Y', 'Z'].forEach((n, j) => r.push(tr('Desplazamiento ' + n, nf(u.v[i * 6 + j] * 1000, 3) + ' mm'))); ['X', 'Y', 'Z'].forEach((n, j) => r.push(tr('Giro ' + n, nf(u.v[i * 6 + 3 + j], 5) + ' rad'))); } if (q && q.has[i]) r.push(...six(q, i * 6, ['Reacción FX', 'Reacción FY', 'Reacción FZ', 'Reacción MX', 'Reacción MY', 'Reacción MZ'], 1)); }
  else if (k === 'f') { const g = combine('F', 12); if (g && g.has[i]) { const f = F[i], nm = ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz']; r.push(tr('Extremo', `Nudo ${N[f.a].id}<br>Nudo ${N[f.b].id}`)); nm.forEach((n, j) => r.push(tr(n, `${Q_(g.v[i * 12 + j], 1, j > 2 ? 1 : 0, 3)}<br>${Q_(g.v[i * 12 + 6 + j], 1, j > 2 ? 1 : 0, 3)}`))); } }
  else { const g = shellBase(); if (g && g.has(i)) STY.force.flat().forEach(k => { const q = SQ[k]; r.push(tr(k, q_(q.v(g.v.subarray(i * 8, i * 8 + 8), S[i].m.th, 0), q.f, q.l, 3) + ' ' + uL(q))); }); }
  return r.length ? `<h3>Resultados, ${esc(c.id + ' ' + c.title)}</h3><table>${r.join('')}</table>` + (k === 'f' ? '<p>Fuerzas de extremo con los signos y ejes locales de STAAD.</p>' : k === 's' ? '<p>Valores al centro, en ejes locales de SAP2000.</p>' : '') : '';
}

/* Menú Cargas: qué contiene cada caso, y cambio de caso */
const LK = { self: 'Peso propio', joint: 'En nudos', member: 'En barras', plate: 'En placas', temp: 'Temperatura' };
const loadKinds = l => [...new Set(l.items.map(i => LK[i.k] || (/^SPECTRUM/i.test(i.raw) ? 'Espectro' : 'Otras')))].join(', ') || 'Vacío';
function setCase(v) {
  cs = v; const res = RS && (rq || O.def); if (!res) O.loads = true; $('#case').value = v; if ($('#fc')) $('#fc').value = v; if (tab === 'vis') pVis(); res ? rebuild() : draw();
  $('#toast').classList.remove('on');
  if (v && !res && !caseItems().some(({ i }) => /^(joint|member|plate|temp)$/.test(i.k))) toast('Este caso no tiene cargas sobre nudos, barras ni placas. Su contenido se indica en la esquina de la vista.');
}
/* Desde el menú Cargas se quieren ver las cargas, no los resultados */
const seeLoads = v => { rq = ''; O.def = false; if (RS) rebuild(); setCase(v); };
function stepCase(d) { const s = $('#case'), n = s.options.length; setCase(s.options[(s.selectedIndex + d + n) % n].value); }
function loadMenu() {
  if (!M) return [['open', 'Abra primero un archivo .std…']]; if (!M.loads.length && !M.combos.length) return [['', 'El modelo no tiene casos de carga']];
  const on = O.loads && !rq ? cs : '', c = on && curCase();
  return [['lc_', 'Sin cargas', , 2, !on], 0, ...M.loads.map(l => ['lc_' + l.id, l.id + ' ' + l.title, loadKinds(l), 2, on === l.id]),
    ...(M.combos.length ? [0, ['lcomb', c && c.combo ? `Combinación ${c.id} ${c.title}…` : 'Combinación…', fi(M.combos.length), 2, !!(c && c.combo)]] : []),
    0, ['lnext', 'Caso siguiente', '.'], ['lprev', 'Caso anterior', ','], 0, ['vals', 'Mostrar valores', , 1]];
}
function dlgCombos(use = setCase) {
  const d = $('#dlg'); d.onclose = null; d.innerHTML = '<h2>Elegir combinación</h2><form class="f" method="dialog"><label for="cq">Buscar por número o nombre</label><input type="text" id="cq" autocomplete="off"><div id="cl"></div><div class="btns"><button class="btn" type="button" id="cx">Cerrar</button></div></form>';
  const name = id => (M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id) || {}).title || id;
  const list = () => { const q = $('#cq').value.trim().toUpperCase(), r = M.combos.filter(c => (c.id + ' ' + c.title).toUpperCase().includes(q)); $('#cl').innerHTML = r.slice(0, 100).map(c => `<button type="button" class="row${'C' + c.id === cs ? ' on' : ''}" data-c="C${esc(c.id)}"><span>${esc(c.id + ' ' + c.title)}<br><small>${esc(c.items.map(([id, f]) => `${nf(f)} ${name(id)}`).join(' + ').replace(/\+ -/g, '− '))}</small></span></button>`).join('') + (r.length > 100 ? `<p>Hay ${fi(r.length - 100)} más. Escriba parte del número o del nombre.</p>` : r.length ? '' : '<p>Ninguna combinación coincide.</p>'); };
  const pick = v => { d.close(); use(v); };
  $('#cq').oninput = list; $('#cl').onclick = e => { const b = e.target.closest('[data-c]'); if (b) pick(b.dataset.c); }; $('#cx').onclick = () => d.close();
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const b = $('#cl [data-c]'); if (b) pick(b.dataset.c); };
  list(); d.className = d.style.inset = '', d.open && d.close(), d.showModal(); $('#cq').focus();
}
const curCase = () => cs[0] === 'C' ? M.combos.find(c => 'C' + c.id === cs) : M.loads.find(l => l.id === cs);
function caseItems() { const c = curCase(); if (!c) return []; const out = [], add = (c, k, d) => { if (d > 6) return; if (!c.combo) c.items.forEach(i => out.push({ i, k })); else c.items.forEach(([id, f]) => { const l = M.loads.find(l => l.id === id) || M.combos.find(l => l.id === id); if (l) add(l, k * f, d + 1); }); }; add(c, 1, 0); return out; }

let raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
function render() {
  if (!M) return; const st = $('#stage'), w = st.clientWidth, h = st.clientHeight, r = devicePixelRatio || 1, bx = st.getBoundingClientRect();
  if (R) { if (R.w !== w || R.h !== h || R.r !== r) { R.setPixelRatio(r); R.setSize(w, h, false); R.w = w; R.h = h; R.r = r; } }
  panes.forEach((p, i) => { if (big >= 0 && big !== i || i >= nP) return; if (p.w !== p.v.clientWidth || p.h !== p.v.clientHeight || p.c.width !== Math.floor(p.w * r)) p.size(); if (!p.w || !p.h) return; const c = p.camera();
    if (R) { const b = p.v.getBoundingClientRect(), y = h - (b.bottom - bx.top); R.setViewport(b.left - bx.left, y, p.w, p.h); R.setScissor(b.left - bx.left, y, p.w, p.h); R.setClearColor(new THREE.Color(C.pane), 1); R.clear(); fat.uniforms.vp.value.set(p.w, p.h); mPts.size = Math.max(1.2, Math.min(4.5, p.gap * .22)) * r; R.render(p.scene, c); }
    p.over(); });
}
const rebuild = () => { hid.any = KIND.some(k => hid[k].includes(1)); panes.slice(0, nP).forEach(p => p.build()); hidUI(); draw(); };
function hidUI() { /* aviso y botón mientras haya objetos ocultos */
  let b = $('#hid'); if (!b) { b = el('button', null, 'btn'); b.id = 'hid'; b.type = 'button'; b.onclick = () => A_.unhide(); $('#stage').append(b); }
  b.hidden = !hid.any; b.innerHTML = `${hid.iso ? 'Selección aislada' : 'Hay objetos ocultos'} <b>Ver todo</b>`; const t = $('#tools [data-k=iso]'); if (t) t.setAttribute('aria-pressed', !!hid.any);
}
function setAct(i) { act = i; panes.forEach((p, j) => p.d.classList.toggle('on', j === i)); syncTools(); }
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
function afterSel() { rebuild(); status(); side(); }
function status() { const c = count(), t = c.map((v, i) => v ? `${fi(v)} ${NAME[KIND[i]][v > 1 ? 1 : 0]}` : '').filter(Boolean), one = c[0] + c[1] + c[2] === 1; $('#s-sel').textContent = t.length ? t.join(', ').replace(/, ([^,]*)$/, ' y $1') + (one ? (c[0] ? ' seleccionado' : ' seleccionada') : c[0] && !c[1] && !c[2] ? ' seleccionados' : c[0] ? ' seleccionados' : ' seleccionadas') : 'Nada seleccionado'; }
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return [Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t), a[2] + (b[2] - a[2]) * t]; };
const inside = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
const segX = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
/* Objetos bajo el cursor, del más probable al menos: nudo, barra, placa */
function hits(p, x, y, tol = 6) {
  const m = [x, y], P = p.at2, a = [], b = [], c = [];
  if (O.nodes) p.nv.forEach(i => { const q = P(i), d = Math.hypot(q[0] - x, q[1] - y); if (d <= tol + 1) a.push({ k: 'n', i, d, z: q[2] }); });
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
    cs = ''; rq = ''; rk = 1; RV = { F: { ...RV0.F }, S: { ...RV0.S } }; if ($('#dlg').open) $('#dlg').close(); $('#case').value = ''; const { by, sapY } = O; Object.assign(O, O0, { by, sapY }); nP = innerWidth < 860 ? 1 : 2; big = -1; act = 0;
    panes.forEach((p, i) => p.type = i || nP > 1 ? ['p2', '3d', 'p1', 'p0'][i] : '3d');
    closeInfo(); $('#toast').classList.remove('on'); setTool('sel'); layout(true); side(); status(); syncTools(); },
  show: () => { KIND.forEach(k => hid[k].fill(0)); hid.iso = false; lim = [[null, null], [null, null], [null, null]]; side(); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); },
  fit: () => panes[act].fit(), fitS: () => count().some(Boolean) ? panes[act].fit(true) : toast('No hay objetos seleccionados.'),
  zin: () => zoomAt(panes[act], .8), zout: () => zoomAt(panes[act], 1.25)
};
const selNodes = () => { const u = new Set(); sel.n.forEach((v, i) => v && u.add(i)); sel.f.forEach((v, i) => v && (u.add(F[i].a), u.add(F[i].b))); sel.s.forEach((v, i) => v && S[i].n.forEach(j => u.add(j))); return u; };
function zoomAt(p, k, x = p.w / 2, y = p.h / 2) { const a = p.un(x, y); p.cam.s = Math.max(1e-5, Math.min(M.R, p.cam.s * k)); p.camera(); const b = p.un(x, y); p.cam.t = V.add(p.cam.t, V.sub(a, b)); draw(); }

/* ---------- Ratón y táctil ---------- */
function bind(p) {
  const v = p.v, pt = new Map(); let g = null, pinch = null; const xy = e => { const b = v.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  v.addEventListener('contextmenu', e => e.preventDefault());
  v.addEventListener('wheel', e => { e.preventDefault(); const q = xy(e); zoomAt(p, Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 18 : 1))) * .0035), ...q); }, { passive: false });
  v.addEventListener('pointerdown', e => {
    if (e.target.closest('.info,.pick')) return; closeInfo(); const q = xy(e); pt.set(e.pointerId, q); try { v.setPointerCapture(e.pointerId); } catch (_) { }
    if (e.button === 1) e.preventDefault(); if (pt.size === 2) { g = null; p.rb = null; const [a, b] = [...pt.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; draw(); return; }
    let m = e.button === 1 ? (e.shiftKey ? 'rot' : 'pan') : e.button === 2 ? 'ctx' : tool; g = { m, a: q, l: q, mv: false, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey };
    if (e.pointerType === 'touch' && m === 'sel') g.t = setTimeout(() => { if (g && !g.mv) { const h = hits(p, ...g.a, 14)[0]; g = null; if (h) info(p, h, q); } }, 550);
    g.touch = e.pointerType === 'touch';
  });
  v.addEventListener('pointermove', e => {
    const q = xy(e); coord(p, q); if (!pt.has(e.pointerId)) return; pt.set(e.pointerId, q);
    if (pinch && pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; pan(p, c[0] - pinch.c[0], c[1] - pinch.c[1]); zoomAt(p, pinch.d / (d || 1), ...c); pinch = { d, c }; return; }
    if (!g) return; if (!g.mv && Math.hypot(q[0] - g.a[0], q[1] - g.a[1]) < (g.touch ? 9 : 4)) return; g.mv = true; clearTimeout(g.t); const dx = q[0] - g.l[0], dy = q[1] - g.l[1]; g.l = q;
    let m = g.m === 'ctx' ? 'rot' : g.m; if (m === 'rot' && p.k >= 0) m = 'pan';
    if (m === 'pan') pan(p, dx, dy); else if (m === 'rot') { p.cam.az -= dx * .4; p.cam.el = Math.max(-90, Math.min(90, p.cam.el + dy * .4)); draw(); } else { p.rb = [...g.a, ...q]; p.rbT = m; draw(); }
  });
  const up = e => {
    if (!pt.delete(e.pointerId)) return; if (pinch) { if (!pt.size) pinch = null; return; } const s = g; g = null; if (!s) return; clearTimeout(s.t); const rb = p.rb; p.rb = null; if (e.type === 'pointercancel') return draw();
    if (s.mv) { if (s.m === 'sel') boxSel(p, rb); else if (s.m === 'cut') cutSel(p, rb); else if (s.m === 'zoom') { const w = Math.abs(rb[2] - rb[0]), h = Math.abs(rb[3] - rb[1]); if (w > 5 && h > 5) { p.cam.t = p.un((rb[0] + rb[2]) / 2, (rb[1] + rb[3]) / 2); p.cam.s *= Math.max(w / p.w, h / p.h); } setTool('sel'); } return draw(); }
    const h = hits(p, ...s.a, s.touch ? 14 : 6); if (s.m === 'ctx') { if (h[0]) info(p, h[0], s.a); return; }
    if (s.m !== 'sel') return; if (s.ctrl && h.length > 1) return picker(p, h, s.a); if (h[0]) { const o = h[0]; change(() => sel[o.k][o.i] ^= 1); }
  };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); v.addEventListener('pointerleave', () => $('#s-xyz').textContent = '');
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
  const e = el('div', `<header><span>${o.k === 'n' ? 'Nudo' : o.k === 'f' ? 'Barra' : 'Placa'} ${id}</span><button aria-label="Cerrar">×</button></header><div><table>${r.join('')}</table>${resRows(o.k, o.i)}${more}</div>`, 'info'); e.querySelector('button').onclick = closeInfo; place(e, p, q);
}
const weight = (k, i) => k === 'f' ? (F[i].sec && F[i].mat && F[i].mat.dens ? F[i].sec.A * F[i].L * F[i].mat.dens : 0) : k === 's' ? (S[i].mat && S[i].mat.dens ? S[i].A * S[i].m.th * S[i].mat.dens : 0) : 0;

/* Lista en formato STAAD con TO y continuación "-" */
function staadList(ids) { ids = [...ids].sort((a, b) => a - b); const t = []; for (let i = 0; i < ids.length;) { let j = i; while (ids[j + 1] === ids[j] + 1) j++; if (j - i > 1) t.push(`${ids[i]} TO ${ids[j]}`); else for (let k = i; k <= j; k++) t.push(String(ids[k])); i = j + 1; } let out = '', l = ''; t.join(' ').split(' ').forEach(w => { if ((l + ' ' + w).length > 72) { out += l + ' -\n'; l = w; } else l = l ? l + ' ' + w : w; }); return out + l; }

/* ---------- Panel lateral ---------- */
let tab = 'exp';
function side() {
  $('.tabs').innerHTML = [['exp', 'Explorador'], ['sel', 'Selección'], ['vis', 'Vista']].map(([k, n]) => `<button role="tab" aria-selected="${k === tab}" data-k="${k}">${n}</button>`).join('');
  $('.tabs').onclick = e => { const k = e.target.dataset.k; if (k) { tab = k; side(); } };['exp', 'sel', 'vis'].forEach(k => $('#p-' + k).hidden = k !== tab); if (M) ({ exp: pExp, sel: pSel, vis: pVis })[tab]();
}
const tally = (key) => { const m = new Map(); const add = (k, t, i) => { if (!k) return; const o = m.get(k) || { f: [], s: [] }; m.set(k, o); o[t].push(i); }; F.forEach((f, i) => add(key(f, 'f'), 'f', i)); S.forEach((s, i) => add(key(s, 's'), 's', i)); return m; };
let rows = [];
function pExp() {
  rows = []; const sect = (t, m, by) => m.size ? `<h2>${t}</h2>` + [...m].map(([k, o]) => { const n = o.f.length + o.s.length, on = n && o.f.every(i => sel.f[i]) && o.s.every(i => sel.s[i]); rows.push(o); return `<button class="row ${on ? 'on' : ''}" data-r="${rows.length - 1}">${O.by === by && color[k] ? `<i class="sw" style="background:${color[k]}"></i>` : ''}<span>${esc(k)}</span><em>${fi(n)}</em></button>`; }).join('') : '';
  const g = new Map([...M.groups].map(([k, g]) => [k, { f: [...g.M].map(i => M.ix.f.get(i)).filter(i => i !== undefined), s: [...g.E].map(i => M.ix.s.get(i)).filter(i => i !== undefined), n: [...g.J].map(i => M.ix.n.get(i)).filter(i => i !== undefined) }]));
  const st = new Map(); N.forEach((n, i) => { const s = M.supports.get(n.id); if (s) { const k = s.type + (s.type === 'Resorte' ? s.free.includes(M.zUp ? 'FZ' : 'FY') ? ' (vertical libre)' : ' (vertical fijo)' : ''); if (!st.has(k)) st.set(k, { f: [], s: [], n: [] }); st.get(k).n.push(i); } });
  const sup = [...st].map(([k, o]) => { rows.push(o); return `<button class="row ${o.n.every(i => sel.n[i]) ? 'on' : ''}" data-r="${rows.length - 1}"><span>${esc(k)}</span><em>${fi(o.n.length)}</em></button>`; }).join('');
  const bx = M.box.map((b, k) => `${ax.n[k]} ${nf((b[1] - b[0]) / U[2], 2)}`).join(' × ');
  $('#p-exp').innerHTML = `<h2>${esc(M.info['JOB NAME'] || M.title || fileName)}</h2><div class="facts"><div><b>${fi(N.length)}</b>nudos</div><div><b>${fi(F.length)}</b>barras</div><div><b>${fi(S.length)}</b>placas</div></div><p>${bx} ${U[4]}. Eje vertical ${M.zUp ? 'Z' : 'Y'}. ${fi(M.loads.length)} ${M.loads.length === 1 ? 'caso' : 'casos'} y ${fi(M.combos.length)} ${M.combos.length === 1 ? 'combinación' : 'combinaciones'}.</p><p>Toque un renglón para seleccionar sus objetos.</p>`
    + sect('Secciones', tally((o, t) => t === 'f' ? o.m.sec || 'Sin sección' : o.sec), 'sec') + sect('Grupos', g, 'grp') + sect('Materiales', tally(o => o.m.mat || 'Sin material'), 'mat') + (sup ? '<h2>Apoyos</h2>' + sup : '')
    + (RS ? `<h2>Resultados</h2><p>${esc(RS.name)}: ${fi(RS.L.size)} casos.</p>` + RS.warn.map(w => `<p>${esc(w)}</p>`).join('') : '')
    + (M.warnings.length ? '<h2>Avisos de lectura</h2>' + M.warnings.map(w => `<p>${esc(w)}</p>`).join('') : '<h2>Avisos de lectura</h2><p>Ninguno. Todo el archivo se interpretó.</p>');
  $('#p-exp').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; const o = rows[b.dataset.r], on = !b.classList.contains('on') && !O.minus; change(() => KIND.forEach(k => (o[k] || []).forEach(i => put(k, i, on)))); };
}
function pSel() {
  const c = count(), pick = k => { const a = []; sel[k].forEach((v, i) => v && a.push(i)); return a; }, f = pick('f'), s = pick('s'), n = pick('n'); if (!c.some(Boolean)) { $('#p-sel').innerHTML = '<h2>Nada seleccionado</h2><p>Haga clic en un nudo, barra o placa. Cada clic agrega o quita el objeto.</p><p>Arrastre de izquierda a derecha para tomar lo que quede completo dentro de la ventana, o de derecha a izquierda para incluir también lo que toque.</p><p>Ctrl + clic lista los objetos superpuestos. Clic derecho muestra sus propiedades.</p>'; return; }
  const L = f.reduce((a, i) => a + F[i].L, 0), vol = f.reduce((a, i) => a + (F[i].sec ? F[i].sec.A * F[i].L : 0), 0) + s.reduce((a, i) => a + S[i].A * S[i].m.th, 0), W = f.reduce((a, i) => a + weight('f', i), 0) + s.reduce((a, i) => a + weight('s', i), 0), ar = s.reduce((a, i) => a + S[i].A, 0);
  const lists = [['Nudos', n.map(i => N[i].id)], ['Barras', f.map(i => F[i].id)], ['Placas', s.map(i => S[i].id)]].filter(l => l[1].length).map(([t, a]) => [t, staadList(a), a.length]);
  const bySec = new Map(); f.forEach(i => { const o = bySec.get(F[i].m.sec) || [0, 0]; o[0]++; o[1] += F[i].L; bySec.set(F[i].m.sec, o); });
  $('#p-sel').innerHTML = `<div class="btns" id="iso"><button class="btn pri" data-a="only">Aislar</button><button class="btn" data-a="hide">Ocultar</button>${hid.any ? '<button class="btn" data-a="unhide">Ver todo</button>' : ''}</div><table>${f.length ? `<tr><th>Longitud de barras</th><td>${L_(L, 2)}</td></tr>` : ''}${s.length ? `<tr><th>Área de placas</th><td>${Q_(ar, 0, 2, 2)}</td></tr>` : ''}${vol ? `<tr><th>Volumen</th><td>${Q_(vol, 0, 3, 2)}</td></tr>` : ''}${W ? `<tr><th>Peso propio</th><td>${F_(W, 2)}</td></tr>` : ''}</table>`
    + (vol ? '<p>Suma de objetos completos entre nudos, sin descontar traslapos en las uniones.</p>' : '') + (bySec.size ? `<h2>Barras por sección</h2><table>${[...bySec].map(([k, o]) => `<tr><th>${esc(k || 'Sin sección')}</th><td>${fi(o[0])}</td><td>${L_(o[1], 2)}</td></tr>`).join('')}</table>` : '')
    + lists.map(([t, x, k], i) => `<h2>${t} (${fi(k)})</h2><pre>${esc(x)}</pre><button class="btn" data-l="${i}">Copiar lista STAAD</button>`).join('') + `<div class="btns"><button class="btn" data-t="1">Copiar tabla para Excel</button>${f.length && RS && parts() && combine('F', 12) ? '<button class="btn" data-r="1">Copiar fuerzas de barras</button>' : ''}</div>`;
  $('#p-sel').onclick = e => { const d = e.target.dataset; if (d.a) return A_[d.a](); if (d.r) { const g = combine('F', 12), c = curCase(); copy([['Caso', 'Barra', 'Nudo', ...['Fx', 'Fy', 'Fz'].map(x => `${x} (${U[3]})`), ...['Mx', 'My', 'Mz'].map(x => `${x} (${FLu(1, 1)})`)], ...f.filter(i => g.has[i]).flatMap(i => [0, 6].map(o => [c.id + ' ' + c.title, F[i].id, N[o ? F[i].b : F[i].a].id, ...[0, 1, 2, 3, 4, 5].map(j => String(+(g.v[i * 12 + o + j] / U[1] / (j > 2 ? U[2] : 1)).toFixed(4)).replace('.', ','))]))].map(r => r.join('\t')).join('\n')); } if (d.l) copy(lists[d.l][1]); if (d.t) copy([['Tipo', 'Número', 'Nudos', 'Sección', 'Material', `Longitud (${U[4]}) o área (${U[4]}²)`, `Peso (${U[3]})`], ...n.map(i => ['Nudo', N[i].id, ax.from(N[i].p).map(v => +(v / U[2]).toFixed(4)).join(' ; '), '', '', '', '']), ...f.map(i => ['Barra', F[i].id, `${N[F[i].a].id} ; ${N[F[i].b].id}`, F[i].m.sec, F[i].m.mat, +(F[i].L / U[2]).toFixed(4), +(weight('f', i) / U[1]).toFixed(4)]), ...s.map(i => ['Placa', S[i].id, S[i].n.map(j => N[j].id).join(' ; '), S[i].sec, S[i].m.mat, +(S[i].A / U[2] ** 2).toFixed(4), +(weight('s', i) / U[1]).toFixed(4)])].map(r => r.map(v => typeof v === 'number' ? String(v).replace('.', ',') : v).join('\t')).join('\n')); };
}
function pVis() {
  const ck = (k, t) => `<label><input type="checkbox" id="o-${k}" data-o="${k}" ${O[k] ? 'checked' : ''}>${t}</label>`;
  $('#p-vis').innerHTML = `<h2>Objetos</h2>${ck('nodes', 'Nudos')}${ck('fr', 'Barras')}${ck('sh', 'Placas')}${ck('sup', 'Apoyos')}${ck('rel', 'Liberaciones')}<h2>Aspecto</h2>${ck('ext', 'Secciones extruidas')}${ck('fill', 'Relleno de placas')}${ck('shrink', 'Objetos encogidos')}${ck('persp', 'Perspectiva en 3D')}${ck('axes', 'Ejes locales de barras')}<p>Eje x rojo, y verde, z azul.</p><label>Color por <select id="o-by"><option value="sec">sección</option><option value="mat">material</option><option value="grp">grupo</option><option value="type">orientación</option><option value="one">tipo de objeto</option></select></label>
  ${M.zUp ? `<label>Peralte YD <select id="o-sapY"><option value="1">vertical, como SAP2000</option><option value="0">eje y local de STAAD</option></select></label>` : ''}<h2>Rótulos</h2>${ck('ln', 'Números de nudo')}${ck('lf', 'Números de barra')}${ck('ls', 'Números de placa')}${ck('lsec', 'Secciones')}<h2>Cargas</h2>${ck('loads', 'Dibujar el caso elegido')}${ck('vals', 'Valores')}
  <h2>Límites de la vista (${U[4]})</h2><div class="lim"><span></span><span>Desde</span><span>Hasta</span>${[0, 1, 2].map(k => `<b>${ax.n[k]}</b>` + [0, 1].map(j => `<input id="l-${k}${j}" aria-label="${ax.n[k]} ${j ? 'hasta' : 'desde'}" value="${lim[k][j] === null ? '' : +(lim[k][j] / U[2]).toFixed(4)}" placeholder="${nf((ax.sg[k] > 0 ? M.box[k][j] : -M.box[k][1 - j]) / U[2], 2)}">`).join('')).join('')}</div><div class="btns"><button class="btn" id="l-ok">Aplicar límites</button><button class="btn" id="l-no">Quitar</button></div>`;
  $('#o-by').value = O.by; if (M.zUp) { $('#o-sapY').value = +O.sapY; $('#o-sapY').onchange = e => { O.sapY = e.target.value === '1'; rebuild(); }; }
  $('#o-by').onchange = e => { O.by = e.target.value; colors(); rebuild(); }; $('#p-vis').onchange = e => { const k = e.target.dataset.o; if (k) opt(k, e.target.checked); };
  $('#l-ok').onclick = () => { lim = [0, 1, 2].map(k => [0, 1].map(j => { const v = parseFloat($(`#l-${k}${j}`).value.replace(',', '.')); return isNaN(v) ? null : v * U[2]; })); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); }; $('#l-no').onclick = () => { lim = [[null, null], [null, null], [null, null]]; pVis(); rebuild(); panes.slice(0, nP).forEach(p => p.fit()); };
}
function opt(k, v) { O[k] = v === undefined ? !O[k] : v; if (tab === 'vis') pVis(); syncTools(); rebuild(); }

/* ---------- Menús, barra y diálogos ---------- */
const ic = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const T = [['side', 'Panel lateral', ic('<path d="M4 5h16v14H4zM10 5v14"/>')], 0,
['sel', 'Seleccionar (clic o ventana)', ic('<path d="M6 3l12 9-5 1 3 6-3 1-3-6-4 4z"/>')], ['cut', 'Seleccionar con línea de corte', ic('<path d="M4 20L20 4M5 7h6M13 17h6" />')], ['pan', 'Desplazar', ic('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>')], ['rot', 'Girar la vista 3D', ic('<path d="M4 12a8 4 0 1 0 8-4M12 8l4-3M12 8l3 4"/>')], ['zoom', 'Ampliar una ventana', ic('<rect x="4" y="4" width="11" height="11" stroke-dasharray="2 2.5"/><path d="M15 15l5 5"/>')], 0,
['zin', 'Acercar', ic('<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5M7 10h6M10 7v6"/>')], ['zout', 'Alejar', ic('<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5M7 10h6"/>')], ['fit', 'Ver todo el modelo', ic('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="9" y="9" width="6" height="6"/>')], 0,
['v3d', 'Vista 3D', '3D'], ['v2', '', ''], ['v1', '', ''], ['v0', '', ''], ['dn', 'Plano anterior', ic('<path d="M6 9l6 6 6-6"/>')], ['up', 'Plano siguiente', ic('<path d="M6 15l6-6 6 6"/>')], 0,
['all', 'Seleccionar todo', 'Todo'], ['ps', 'Recuperar la selección anterior', 'Anterior'], ['clr', 'Limpiar la selección', 'Limpiar'], 0,
['reset', 'Volver al estado original: sin selección, cargas ni diagramas (O)', ic('<path d="M3 11.5L12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6"/>')], ['ext', 'Secciones extruidas', ic('<path d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9"/>')], ['iso', 'Aislar la selección, o volver a ver todo (I)', ic('<path d="M8 8h8v8H8z" fill="currentColor"/><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>')], ['shrink', 'Objetos encogidos', ic('<path d="M4 4h16v16H4z" stroke-dasharray="2 3"/><path d="M8 8h8v8H8z"/>')], ['ln', 'Números de nudo', 'N°n'], ['lf', 'Números de barra', 'N°b'], ['ls', 'Números de placa', 'N°p'], 0,
['w1', 'Una ventana', ic('<path d="M4 5h16v14H4z"/>')], ['w2', 'Dos ventanas', ic('<path d="M4 5h16v14H4zM12 5v14"/>')], ['w4', 'Cuatro ventanas', ic('<path d="M4 5h16v14H4zM12 5v14M4 12h16"/>')]];
function run(k) {
  if (k === 'side') { if (innerWidth > 860) { const a = $('#side'); a.hidden = !a.hidden; } else $('#side').classList.toggle('open'); requestAnimationFrame(() => panes.slice(0, nP).forEach(p => p.size())); return draw(); }
  if (k === 'open') return $('#file').click(); if (k === 'demo') return demo(); if (!M) return;
  if (/^(sel|cut|pan|rot|zoom)$/.test(k)) return setTool(k); if (k[0] === 'w' && k[1]) { nP = +k[1]; big = -1; return layout(); }
  if (k === 'v3d') return panes[act].set('3d'); if (/^v\d$/.test(k)) return panes[act].set('p' + k[1]); if (k === 'up' || k === 'dn') return panes[act].step(k === 'up' ? 1 : -1);
  if (/^lc_/.test(k)) return seeLoads(k.slice(3)); if (k === 'lcomb') return dlgCombos(seeLoads); if (k === 'rcomb') return dlgCombos(); if (/^rq_/.test(k)) return setResult(k.slice(3)); if (k === 'rhelp') return dlgRes(); if (k === 'frame') return dlgShow('F'); if (k === 'shell') return dlgShow('S'); if (k === 'rup' || k === 'rdn') { rk = Math.max(.05, Math.min(50, rk * (k === 'rup' ? 1.5 : 1 / 1.5))); return rebuild(); } if (k === 'lnext' || k === 'lprev') return stepCase(k === 'lnext' ? 1 : -1);
  if (/^k_/.test(k)) return A_.kind(k[2]); if (/^pl\d/.test(k)) return A_.plane(+k[2]); if (k === 'ids') return dlgIds(); if (k === 'keys') return dlgHelp(); if (k === 'def') { O.def = !O.def; return setResult(rq); } if (k in O) return opt(k); A_[k] && A_[k]();
}
function setTool(t) { tool = t; syncTools(); document.querySelectorAll('.view').forEach(v => v.dataset.t = t); if (t === 'rot' && panes[act].k >= 0) toast('Una planta o un alzado no gira. Active una ventana 3D.'); }
function syncTools() {
  const nm = { v2: ['Planta ' + pn(2), pn(2)], v1: ['Alzado ' + pn(1), pn(1)], v0: ['Alzado ' + pn(0), pn(0)] }, p = panes[act]; const pressed = k => k === tool || (O[k] === true && k in O) || k === 'w' + nP || (p && (k === 'v3d' ? p.k < 0 : /^v\d$/.test(k) && p.k === +k[1]));
  const h = $('#tools'); if (!h.children.length) { h.innerHTML = T.map(t => t ? `<button data-k="${t[0]}"></button>` : '<i></i>').join(''); h.onclick = e => { const b = e.target.closest('button'); if (b) run(b.dataset.k); }; }
  T.filter(Boolean).forEach(([k, t, i]) => { const b = h.querySelector(`[data-k="${k}"]`), [t2, i2] = nm[k] || [t, i]; b.title = t2; b.setAttribute('aria-label', t2); if (b.h !== i2) { b.innerHTML = i2; b.h = i2; } if (/^(sel|cut|pan|rot|zoom|v3d|v\d|w\d|ext|shrink|ln|lf|ls)$/.test(k)) b.setAttribute('aria-pressed', !!pressed(k)); });
  document.querySelectorAll('.view').forEach(v => v.dataset.t = tool);
}
const MENU = () => { return [
  ['Archivo', [['open', 'Abrir modelo .std o resultados .ANL…', 'Ctrl O'], ['demo', 'Abrir el ejemplo de prueba con resultados']]],
  ['Ver', [['v3d', 'Vista 3D'], ['v2', 'Planta ' + pn(2)], ['v1', 'Alzado ' + pn(1)], ['v0', 'Alzado ' + pn(0)], ['up', 'Plano siguiente', 'Re Pág'], ['dn', 'Plano anterior', 'Av Pág'], 0, ['fit', 'Ver todo', 'F'], ['fitS', 'Acercar a la selección'], ['zoom', 'Ampliar una ventana', 'Z'], 0, ['only', 'Aislar la selección', 'I'], ['hide', 'Ocultar la selección'], ['unhide', 'Volver a ver todo'], ['show', 'Quitar ocultos y límites'], ['reset', 'Volver al estado original', 'O'], 0, ['persp', 'Perspectiva', , 1], ['ext', 'Secciones extruidas', 'E', 1]]],
  ['Seleccionar', [['all', 'Todo', 'Ctrl A'], ['ps', 'Selección anterior', 'P'], ['inv', 'Invertir'], ['clr', 'Limpiar', 'Esc'], 0, ['k_n', 'Todos los nudos'], ['k_f', 'Todas las barras'], ['k_s', 'Todas las placas'], ['supp', 'Nudos con apoyo'], 0, ['ids', 'Por número, grupo o rango…', 'N'], ['cut', 'Con línea de corte', 'L'], ['pl2', `En el plano ${pn(2)} del nudo elegido`], ['pl1', `En el plano ${pn(1)} del nudo elegido`], ['pl0', `En el plano ${pn(0)} del nudo elegido`], 0, ['same', 'De la misma sección'], ['par', 'Barras paralelas a la elegida'], ['conn', 'Conectados a la selección'], ['nod', 'Nudos de la selección'], 0, ['minus', 'Quitar en vez de agregar', , 1]]],
  ['Cargas', loadMenu()],
  ['Resultados', resMenu()],
  ['Ayuda', [['keys', 'Ratón y teclado']]]]; };
function menus() {
  const n = $('#menus'); n.innerHTML = MENU().map((m, i) => `<div><button aria-haspopup="true" aria-expanded="false" data-m="${i}">${m[0]}</button></div>`).join('');
  const close = () => n.querySelectorAll('.drop').forEach(d => { d.previousElementSibling.setAttribute('aria-expanded', false); d.remove(); });
  const open = b => { close(); const d = el('div', MENU()[b.dataset.m][1].map(x => x ? `<button data-k="${esc(x[0])}" ${x[3] ? `aria-checked="${x[3] === 2 ? x[4] : O[x[0]]}" role="menuitem${x[3] === 2 ? 'radio' : 'checkbox'}"` : ''}><span>${esc(x[1])}</span>${x[2] ? `<kbd>${esc(x[2])}</kbd>` : ''}</button>` : '<hr>').join(''), 'drop'); b.after(d); d.style.left = Math.min(0, innerWidth - 8 - d.getBoundingClientRect().right) + 'px'; b.setAttribute('aria-expanded', true); };
  n.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { b.getAttribute('aria-expanded') === 'true' ? close() : open(b); } else { close(); run(b.dataset.k); } };
  n.onpointerover = e => { const b = e.target.closest('[data-m]'); if (b && e.pointerType === 'mouse' && n.querySelector('.drop') && b.getAttribute('aria-expanded') !== 'true') open(b); };
  document.addEventListener('pointerdown', e => { if (!n.contains(e.target)) close(); }, true); n.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); e.stopPropagation(); } });
}
function dlgIds() {
  const d = $('#dlg'); d.innerHTML = `<h2>Seleccionar por número o grupo</h2><form class="f" method="dialog"><label for="ids">Escriba números, rangos o grupos de STAAD</label><input type="text" id="ids" placeholder="161 TO 163 324 _GRUPO" autocomplete="off"><div class="btns">${[['f', 'Barras'], ['n', 'Nudos'], ['s', 'Placas']].map(([k, n], i) => `<label><input type="radio" name="idk" id="idk-${k}" value="${k}" ${i ? '' : 'checked'}>${n}</label>`).join('')}</div><div class="btns"><button class="btn pri" value="ok">Seleccionar</button><button class="btn" value="no">Cancelar</button></div></form>`; d.className = d.style.inset = '', d.open && d.close(), d.showModal(); $('#ids').focus();
  d.onclose = () => { if (d.returnValue !== 'ok') return; const k = d.querySelector('[name=idk]:checked').value, t = $('#ids').value.toUpperCase().replace(/-/g, ' TO ').split(/[\s,;]+/).filter(Boolean), out = [], miss = [], ix = M.ix[k], has = id => ix.has(id) ? out.push(ix.get(id)) : miss.push(id); const gk = { f: 'M', s: 'E', n: 'J' }[k];
    for (let i = 0; i < t.length; i++) { if (t[i] === 'TO' || t[i] === 'BY') continue; if (t[i][0] === '_') { const g = M.groups.get(t[i]); g ? g[gk].forEach(has) : miss.push(t[i]); continue; } if (!/^\d+$/.test(t[i])) { miss.push(t[i]); continue; } if (t[i + 1] === 'TO' && +t[i + 2]) { const a = +t[i], b = +t[i + 2], by = t[i + 3] === 'BY' ? +t[i + 4] || 1 : 1; ix.forEach((q, id) => { if (id >= a && id <= b && (id - a) % by === 0) out.push(q); }); i += by > 1 ? 4 : 2; } else has(+t[i]); }
    if (out.length) change(() => out.forEach(i => put(k, i))); if (miss.length) toast('No existen: ' + miss.slice(0, 8).join(', ') + (miss.length > 8 ? '…' : '')); else if (!out.length) toast('Ningún objeto en ese rango.'); d.returnValue = ''; };
}
function dlgHelp() { const d = $('#dlg'); d.onclose = null; d.innerHTML = `<h2>Ratón y teclado</h2><form class="f" method="dialog"><table>${[['Clic', 'Agrega o quita un objeto'], ['Ventana hacia la derecha', 'Toma lo que queda completo dentro'], ['Ventana hacia la izquierda', 'Toma también lo que toca'], ['Ctrl + clic', 'Lista los objetos superpuestos'], ['Clic derecho', 'Propiedades y cargas del objeto'], ['Rueda', 'Acerca y aleja en el cursor'], ['Botón central', 'Desplaza'], ['Arrastrar con el derecho', 'Gira en 3D'], ['Dos dedos', 'Desplaza y amplía'], ['Mantener pulsado', 'Propiedades en pantalla táctil'], ['Re Pág y Av Pág', 'Plano siguiente y anterior'], ['Teclas . y ,', 'Caso de carga siguiente y anterior'], ['Teclas ] y [', 'Ampliar y reducir la escala de los resultados'], ['1, 2, 3, 4', 'Planta, alzados y 3D'], ['S, L, D, G, Z', 'Seleccionar, corte, desplazar, girar, ampliar'], ['F, E, N, P, Esc', 'Ver todo, extruir, por número, anterior, limpiar'], ['I', 'Aislar la selección o volver a ver todo'], ['F8 y F9', 'Resultados en Frame y en Shell'], ['O', 'Volver al estado original']].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table><div class="btns"><button class="btn pri">Cerrar</button></div></form>`; d.className = d.style.inset = '', d.open && d.close(), d.showModal(); }
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
async function copy(s) { try { await navigator.clipboard.writeText(s); toast('Copiado al portapapeles.'); } catch (_) { const t = el('textarea'); t.value = s; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); toast(ok ? 'Copiado al portapapeles.' : 'El navegador no permitió copiar. Seleccione el texto a mano.'); } }

/* ---------- Archivos y arranque ---------- */
async function openFiles(l) { const a = [...l], std = a.filter(f => !/\.(anl|out)$/i.test(f.name)); for (const f of [...std, ...a.filter(f => !std.includes(f))]) await openFile(f); }
function demo() { loadText(EJEMPLO.std, 'Ejemplo de prueba (no es un proyecto).std'); loadResults(EJEMPLO.anl, EJEMPLO.origen); }
async function openFile(f) { if (!f) return; if (/\.(db|bak|zip|sdb|s2k|b2k)$/i.test(f.name)) return toast('Ese no es un archivo de entrada STAAD. Elija un .std o un .ANL.'); const b = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (_) { t = new TextDecoder('windows-1252').decode(b); } /\.(anl|out)$/i.test(f.name) ? loadResults(t, f.name) : loadText(t, f.name); }
function welcome() { $('#wait').innerHTML = '<span>Abra un archivo .std para empezar, o arrástrelo a esta ventana.<br><br><button class="btn pri" id="w-open">Abrir archivo .std</button></span>'; $('#w-open').onclick = () => $('#file').click(); }
$('#file').onchange = e => { openFiles(e.target.files); e.target.value = ''; };
let dg = 0; addEventListener('dragenter', e => { e.preventDefault(); dg++; document.body.classList.add('drag'); }); addEventListener('dragleave', () => { if (--dg <= 0) { dg = 0; document.body.classList.remove('drag'); } }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); dg = 0; document.body.classList.remove('drag'); openFiles(e.dataTransfer.files); });
addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea') || ($('#dlg').open && !$('#dlg.side'))) return; const k = e.key.toLowerCase(); if (k === 'escape' && $('#dlg.side[open]')) return $('#dlg').close(); if (e.ctrlKey || e.metaKey) { if (k === 'a') { e.preventDefault(); run('all'); } if (k === 'o') { e.preventDefault(); run('open'); } return; } if (e.altKey) return;
  if (k === 'escape') { if (document.querySelector('.info,.pick')) return closeInfo(); if (tool !== 'sel') return setTool('sel'); return run('clr'); }
  const m = { s: 'sel', l: 'cut', d: 'pan', g: 'rot', z: 'zoom', f: 'fit', e: 'ext', n: 'ids', o: 'reset', i: 'iso', p: 'ps', 1: 'v2', 2: 'v1', 3: 'v0', 4: 'v3d', pageup: 'up', pagedown: 'dn', '.': 'lnext', ',': 'lprev', f8: 'frame', f9: 'shell', ']': 'rup', '[': 'rdn', '+': 'zin', '-': 'zout' }[k]; if (m) { e.preventDefault(); run(m); }
});
$('#units').innerHTML = UN.map((u, i) => `<option value="${i}">${u[0]}</option>`).join(''); $('#units').onchange = e => { U = UN[e.target.value]; if ($('#dlg').open) $('#dlg').close(); if (M) { panes.forEach(p => p.head()); rebuild(); side(); closeInfo(); } };
$('#case').onchange = e => setCase(e.target.value);
const retheme = () => { if (M) { colors(); RC = {}; rebuild(); side(); } else readC(); };
new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', retheme);
const ro = new ResizeObserver(() => { if (M) { panes.slice(0, nP).forEach(p => { const w = p.w, h = p.h; p.size(); if (w && p.w && Math.abs(p.w - w) + Math.abs(p.h - h) > 2) p.cam.s *= Math.max(w / p.w, h / p.h) > 1.6 ? 1.6 : Math.max(w / p.w, h / p.h); }); draw(); } }); ro.observe($('#stage'));
addEventListener('resize', () => { $('#dlg').style.inset = ''; });
if (innerWidth < 860) nP = 1; readC(); syncTools(); menus(); side();
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => M ? { t: fileText.length < 2e6 ? fileText : '', name: fileName, sel: KIND.map(k => { const a = []; sel[k].forEach((v, i) => v && a.push(i)); return a; }), u: UN.indexOf(U), cs, O } : {});
const start = d => { d = d || {}; if (d.O) Object.assign(O, d.O, { def: false }); if (d.t) loadText(d.t, d.name); else welcome(); if (d.sel && M) { KIND.forEach((k, j) => d.sel[j].forEach(i => { if (i < sel[k].length) sel[k][i] = 1; })); if (UN[d.u]) { U = UN[d.u]; $('#units').value = d.u; } cs = d.cs || ''; $('#case').value = cs; panes.forEach(p => p.head()); afterSel(); } syncTools(); };
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
if (!R) toast('Este navegador no ofrece WebGL: solo se verán rótulos y símbolos.');
window.visor = { abrir: loadText, resultados: loadResults, diagrama: (id, c) => { const o = RV.F.c; RV.F.c = c; const v = frameVals().v(M.ix.f.get(id)); RV.F.c = o; return v; }, estado: () => ({ sel: { nudos: [...sel.n].flatMap((v, i) => v ? N[i].id : []), barras: [...sel.f].flatMap((v, i) => v ? F[i].id : []), placas: [...sel.s].flatMap((v, i) => v ? S[i].id : []) }, panes }), ejecutar: run };
}
