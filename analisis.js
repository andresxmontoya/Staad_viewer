/* Análisis estático lineal en 3D: barras de Timoshenko y placas MITC4 con membrana.
   No depende del visor. Unidades: kN y m. Ejes locales de barra 1, 2, 3 como en SAP2000.

   crearAnalisis({
     nodes:  [[x, y, z]],
     frames: [{ a, b, ax: [e1, e2, e3], A, I2, I3, J, A2, A3, E, G, alpha, rel: [12 valores 0/1] }],
     shells: [{ n: [3 o 4 nudos], t, E, nu, alpha }],
     fix:    Uint8Array(6·nudos), spring: Float64Array(6·nudos)
   }).solve({
     nodal:  [[nudo, [Fx, Fy, Fz, Mx, My, Mz]]],
     frame:  Map(i → { dist: [{ a, b, q0: [3], q1: [3] }], pt: [{ a, F: [3], M: [3] }], dT }),   en ejes locales
     shell:  Map(i → { q: [3] por m² en ejes globales, dT })
   }) → { u, react, end, error, lost }                                                             */
(function (root) {
  'use strict';
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const G2 = 1 / Math.sqrt(3), G3 = [[-Math.sqrt(.6), 5 / 9], [0, 8 / 9], [Math.sqrt(.6), 5 / 9]];

  /* ---------- Barra ---------- */
  function frameK(f, L) {
    const k = new Float64Array(144), put = (i, j, v) => { k[i * 12 + j] += v; if (i !== j) k[j * 12 + i] += v; };
    const EA = f.E * f.A / L, GJ = f.G * f.J / L; put(0, 0, EA); put(6, 6, EA); put(0, 6, -EA); put(3, 3, GJ); put(9, 9, GJ); put(3, 9, -GJ);
    const flex = (I, As, v1, t1, v2, t2, s) => {
      const ph = f.phi(I, As, L), q = f.E * I / (1 + ph), a = 12 * q / L ** 3, b = s * 6 * q / L ** 2, c = (4 + ph) * q / L, d = (2 - ph) * q / L;
      put(v1, v1, a); put(v2, v2, a); put(v1, v2, -a); put(v1, t1, b); put(v1, t2, b); put(t1, v2, -b); put(v2, t2, -b); put(t1, t1, c); put(t2, t2, c); put(t1, t2, d);
    };
    flex(f.I3, f.A2, 1, 5, 7, 11, 1); flex(f.I2, f.A3, 2, 4, 8, 10, -1); return k;
  }
  /* Fuerzas nodales equivalentes con las funciones de forma exactas de Timoshenko */
  function frameF(f, L, ld) {
    const F = new Float64Array(12); if (!ld) return F;
    const shape = (x, ph) => { const s = 1 / (1 + ph), x2 = x * x, x3 = x2 * x; return [[s * (1 - 3 * x2 + 2 * x3 + ph * (1 - x)), s * L * (x - 2 * x2 + x3 + ph / 2 * (x - x2)), s * (3 * x2 - 2 * x3 + ph * x), s * L * (x3 - x2 - ph / 2 * (x - x2))], [s * 6 * (x2 - x) / L, s * (1 - 4 * x + 3 * x2 + ph * (1 - x)), s * 6 * (x - x2) / L, s * (3 * x2 - 2 * x + ph * x)]]; };
    const p3 = f.phi(f.I3, f.A2, L), p2 = f.phi(f.I2, f.A3, L), I2 = [1, 5, 7, 11], I3 = [2, 4, 8, 10], sg = [1, -1, 1, -1];
    const point = (x, q, m, w) => {
      const [N, R] = shape(x, p3), [n, r] = shape(x, p2); F[0] += w * q[0] * (1 - x); F[6] += w * q[0] * x;
      for (let i = 0; i < 4; i++) { F[I2[i]] += w * q[1] * N[i]; F[I3[i]] += w * q[2] * n[i] * sg[i]; if (m) { F[I2[i]] += w * m[2] * R[i]; F[I3[i]] -= w * m[1] * r[i] * sg[i]; } }
      if (m) { F[3] += w * m[0] * (1 - x); F[9] += w * m[0] * x; }
    };
    (ld.dist || []).forEach(d => G3.forEach(([g, w]) => { const t = (1 + g) / 2, x = d.a + (d.b - d.a) * t; point(x / L, d.q0.map((q, i) => q + (d.q1[i] - q) * t), null, w * (d.b - d.a) / 2); }));
    (ld.pt || []).forEach(p => point(p.a / L, p.F, p.M, 1));
    if (ld.dT) { const N = f.E * f.A * (f.alpha || 0) * ld.dT; F[0] -= N; F[6] += N; }
    return F;
  }
  /* Condensa los grados liberados; el mismo orden sirve para rigidez y cargas */
  function release(k, rel) {
    const steps = []; for (let r = 0; r < 12; r++) {
      if (!rel || !rel[r]) continue; const p = k[r * 13]; if (Math.abs(p) < 1e-9) continue; const c = new Float64Array(12); for (let i = 0; i < 12; i++) c[i] = k[i * 12 + r] / p;
      for (let i = 0; i < 12; i++) { const ci = c[i]; if (ci) for (let j = 0; j < 12; j++) if (i !== r || j !== r) k[i * 12 + j] -= ci * k[r * 12 + j] * (i === r ? 0 : 1); }
      for (let i = 0; i < 12; i++) k[r * 12 + i] = k[i * 12 + r] = 0; steps.push([r, c]);
    }
    return steps;
  }
  const relF = (F, steps) => { for (const [r, c] of steps) { const v = F[r]; for (let i = 0; i < 12; i++) F[i] -= c[i] * v; F[r] = 0; } return F; };

  /* ---------- Placa ---------- */
  function shell(s, X) { /* triángulos: cuadrilátero con el último nudo repetido */
    const n = s.n.length === 3 ? [...s.n, s.n[2]] : s.n, P = n.map(i => X[i]), c = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k] + P[3][k]) / 4);
    const z = unit(cross(sub(P[2], P[0]), sub(P[3], P[1]))), d = sub(P[1], P[0]), x = unit(sub(d, z.map(v => v * dot(d, z)))), y = cross(z, x), T = [x, y, z], xy = P.map(p => { const v = sub(p, c); return [dot(v, x), dot(v, y)]; });
    const K = new Float64Array(576), fT = new Float64Array(24), area = [0, 0, 0, 0], E = s.E, nu = s.nu, t = s.t, Gm = E / 2 / (1 + nu), m = E * t / (1 - nu * nu), b = m * t * t / 12, D = [[1, nu, 0], [nu, 1, 0], [0, 0, (1 - nu) / 2]];
    const sx = [-1, 1, 1, -1], sy = [-1, -1, 1, 1];
    const geo = (r, q) => { const Nr = sx.map((a, i) => a * (1 + sy[i] * q) / 4), Nq = sy.map((a, i) => a * (1 + sx[i] * r) / 4), J = [[0, 0], [0, 0]]; for (let i = 0; i < 4; i++) for (const k of [0, 1]) { J[0][k] += Nr[i] * xy[i][k]; J[1][k] += Nq[i] * xy[i][k]; } const j = J[0][0] * J[1][1] - J[0][1] * J[1][0]; return { N: sx.map((a, i) => (1 + a * r) * (1 + sy[i] * q) / 4), Nr, Nq, J, j }; };
    const tie = (r, q, k) => { const g = geo(r, q), d = k ? g.Nq : g.Nr, B = new Float64Array(24); for (let i = 0; i < 4; i++) { B[i * 6 + 2] = d[i]; B[i * 6 + 4] = g.N[i] * g.J[k][0]; B[i * 6 + 3] = -g.N[i] * g.J[k][1]; } return B; };
    const tA = tie(0, -1, 0), tC = tie(0, 1, 0), tB = tie(1, 0, 1), tD = tie(-1, 0, 1);
    const add = (B, C, w) => { for (let p = 0; p < B.length; p++) for (let q = 0; q < B.length; q++) { const v = C[p][q] * w; if (v) for (let i = 0; i < 24; i++) { const a = B[p][i] * v; if (a) for (let j = 0; j < 24; j++) K[i * 24 + j] += a * B[q][j]; } } };
    for (const r of [-G2, G2]) for (const q of [-G2, G2]) {
      const { N, Nr, Nq, J, j } = geo(r, q); if (j <= 1e-12) continue; const nx = Nr.map((a, i) => (J[1][1] * a - J[0][1] * Nq[i]) / j), ny = Nr.map((a, i) => (J[0][0] * Nq[i] - J[1][0] * a) / j);
      const Bm = [0, 1, 2].map(() => new Float64Array(24)), Bb = [0, 1, 2].map(() => new Float64Array(24)), Bs = [new Float64Array(24), new Float64Array(24)], Bd = [new Float64Array(24)];
      for (let i = 0; i < 4; i++) { const o = i * 6; Bm[0][o] = nx[i]; Bm[1][o + 1] = ny[i]; Bm[2][o] = ny[i]; Bm[2][o + 1] = nx[i]; Bb[0][o + 4] = nx[i]; Bb[1][o + 3] = -ny[i]; Bb[2][o + 4] = ny[i]; Bb[2][o + 3] = -nx[i]; Bd[0][o] = ny[i] / 2; Bd[0][o + 1] = -nx[i] / 2; Bd[0][o + 5] = N[i]; area[i] += N[i] * j; }
      for (let i = 0; i < 24; i++) { const gr = (1 - q) / 2 * tA[i] + (1 + q) / 2 * tC[i], gq = (1 + r) / 2 * tB[i] + (1 - r) / 2 * tD[i]; Bs[0][i] = (J[1][1] * gr - J[0][1] * gq) / j; Bs[1][i] = (J[0][0] * gq - J[1][0] * gr) / j; fT[i] += (Bm[0][i] + Bm[1][i]) * m * (1 + nu) * (s.alpha || 0) * j; }
      add(Bm, D, m * j); add(Bb, D, b * j); add(Bs, [[1, 0], [0, 1]], 5 / 6 * Gm * t * j); add(Bd, [[1]], Gm * t * j);
    }
    return { n, T, K: rotate(K, 24, T), fT: turn(fT, T), area };
  }
  /* Kg = Tᵀ K T por bloques de 3 */
  function rotate(K, n, T) {
    const A = new Float64Array(n * n), B = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let b = 0; b < n; b += 3) for (let c = 0; c < 3; c++) A[i * n + b + c] = K[i * n + b] * T[0][c] + K[i * n + b + 1] * T[1][c] + K[i * n + b + 2] * T[2][c];
    for (let b = 0; b < n; b += 3) for (let c = 0; c < 3; c++) for (let j = 0; j < n; j++) B[(b + c) * n + j] = T[0][c] * A[b * n + j] + T[1][c] * A[(b + 1) * n + j] + T[2][c] * A[(b + 2) * n + j];
    return B;
  }
  const turn = (F, T) => F.map((_, i) => { const b = i - i % 3, c = i % 3; return T[0][c] * F[b] + T[1][c] * F[b + 1] + T[2][c] * F[b + 2]; });

  /* ---------- Orden de nudos (Cuthill-McKee inverso) ---------- */
  function order(n, links) {
    const seen = new Uint8Array(n), out = [], deg = i => links[i].length;
    const bfs = (s, mark) => { const q = [s], lv = new Map([[s, 0]]); for (let h = 0; h < q.length; h++) links[q[h]].slice().sort((a, b) => deg(a) - deg(b)).forEach(j => { if (!lv.has(j)) { lv.set(j, lv.get(q[h]) + 1); q.push(j); } }); if (mark) q.forEach(i => { seen[i] = 1; out.push(i); }); return [q[q.length - 1], lv.get(q[q.length - 1])]; };
    for (let i = 0; i < n; i++) if (!seen[i]) { let s = i, h = -1; for (let k = 0; k < 6; k++) { const [e, d] = bfs(s); if (d <= h) break; h = d; s = e; } bfs(s, true); }
    return out.reverse();
  }

  function crearAnalisis(M) {
    const nn = M.nodes.length, links = Array.from({ length: nn }, () => new Set()), join = a => a.forEach(i => a.forEach(j => i !== j && links[i].add(j)));
    const fr = M.frames.map(f => {
      f = { ...f }; f.phi = (I, As, L) => As > 0 && f.G > 0 ? 12 * f.E * I / (f.G * As * L * L) : 0; const L = Math.hypot(...sub(M.nodes[f.b], M.nodes[f.a])), k = frameK(f, L), st = release(k, f.rel); join([f.a, f.b]); return { f, L, k, st, K: rotate(k, 12, f.ax), n: [f.a, f.b] };
    });
    const sh = M.shells.map(s => { const e = shell(s, M.nodes); join([...new Set(e.n)]); return e; });
    /* Numeración de incógnitas y perfil */
    const eq = new Int32Array(6 * nn).fill(-1); let ne = 0; order(nn, links.map(s => [...s])).forEach(i => { for (let k = 0; k < 6; k++) if (!M.fix[i * 6 + k]) eq[i * 6 + k] = ne++; });
    const top = Int32Array.from({ length: ne }, (_, i) => i), els = [...fr, ...sh], dofs = e => e.d || (e.d = e.n.flatMap(i => [0, 1, 2, 3, 4, 5].map(k => eq[i * 6 + k])));
    els.forEach(e => { const d = dofs(e); let lo = ne; d.forEach(q => { if (q >= 0 && q < lo) lo = q; }); d.forEach(q => { if (q >= 0 && lo < top[q]) top[q] = lo; }); });
    const at = new Uint32Array(ne + 1); for (let j = 0; j < ne; j++) at[j + 1] = at[j] + j - top[j] + 1; /* columna j: filas top[j]..j */
    if (at[ne] > 1.2e8) throw new Error('El modelo es demasiado grande para calcularlo en el navegador.');
    const A = new Float64Array(at[ne]); els.forEach(e => { const d = e.d, m = d.length; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (d[i] >= 0 && d[i] <= d[j]) A[at[d[j]] + d[i] - top[d[j]]] += e.K[i * m + j]; });
    for (let i = 0; i < 6 * nn; i++) if (eq[i] >= 0) A[at[eq[i] + 1] - 1] += M.spring[i];
    /* Factorización LDLᵀ por columnas. Un pivote nulo es un grado sin rigidez: se fija en cero. */
    const Dg = new Float64Array(ne), free = new Uint8Array(ne);
    for (let j = 0; j < ne; j++) {
      const tj = top[j], cj = at[j] - tj, d0 = A[cj + j];
      for (let i = tj + 1; i < j; i++) { const ci = at[i] - top[i]; let s = 0, r = 0, k = Math.max(tj, top[i]); for (; k + 3 < i; k += 4) { s += A[ci + k] * A[cj + k] + A[ci + k + 1] * A[cj + k + 1]; r += A[ci + k + 2] * A[cj + k + 2] + A[ci + k + 3] * A[cj + k + 3]; } for (; k < i; k++) s += A[ci + k] * A[cj + k]; A[cj + i] -= s + r; }
      let d = d0; for (let k = tj; k < j; k++) { const v = A[cj + k], l = Dg[k] ? v / Dg[k] : 0; d -= l * v; A[cj + k] = l; }
      if (!(d > 1e-9 * d0) || d0 <= 0) { free[j] = 1; d = 0; } Dg[j] = d;
    }
    return {
      frames: fr, solve(ld) {
        const P = new Float64Array(6 * nn), fe = new Map(); ld.nodal.forEach(([i, v]) => v.forEach((x, k) => P[i * 6 + k] += x));
        const f = P.slice(), push = (e, F) => { fe.set(e, F); e.n.forEach((i, a) => { for (let k = 0; k < 6; k++) f[i * 6 + k] += F[a * 6 + k]; }); };
        ld.frame.forEach((q, i) => { const e = fr[i], F = relF(frameF(e.f, e.L, q), e.st); e.F0 = F; push(e, turn(F, e.f.ax)); });
        ld.shell.forEach((q, i) => { const e = sh[i], F = new Float64Array(24); if (q.q) e.area.forEach((a, k) => { for (let c = 0; c < 3; c++) F[k * 6 + c] += a * q.q[c]; }); if (q.dT) e.fT.forEach((v, k) => F[k] += v * q.dT); push(e, F); });
        const x = new Float64Array(ne); eq.forEach((q, i) => { if (q >= 0) x[q] = f[i]; });
        for (let j = 0; j < ne; j++) { const c = at[j] - top[j]; let s = x[j]; for (let k = top[j]; k < j; k++) s -= A[c + k] * x[k]; x[j] = free[j] ? 0 : s; }
        for (let j = 0; j < ne; j++) if (Dg[j]) x[j] /= Dg[j];
        for (let j = ne - 1; j >= 0; j--) { const c = at[j] - top[j], v = x[j]; if (v) for (let k = top[j]; k < j; k++) x[k] -= A[c + k] * v; }
        const u = new Float64Array(6 * nn); eq.forEach((q, i) => { if (q >= 0) u[i] = x[q]; });
        /* Fuerzas de extremo, reacciones y desequilibrio en los grados libres */
        const react = P.map(v => -v), res = (e, m) => { const ue = e.n.flatMap(i => [...u.subarray(i * 6, i * 6 + 6)]), F = new Float64Array(m), f0 = fe.get(e); for (let i = 0; i < m; i++) { let s = f0 ? -f0[i] : 0; for (let j = 0; j < m; j++) s += e.K[i * m + j] * ue[j]; F[i] = s; } e.n.forEach((i, a) => { for (let k = 0; k < 6; k++) react[i * 6 + k] += F[a * 6 + k]; }); return F; };
        const end = fr.map(e => { const F = res(e, 12), l = new Float64Array(12); for (let b = 0; b < 12; b += 3) for (let r = 0; r < 3; r++) l[b + r] = e.f.ax[r][0] * F[b] + e.f.ax[r][1] * F[b + 1] + e.f.ax[r][2] * F[b + 2]; return l; }); sh.forEach(e => res(e, 24));
        let top_ = 0, bad = 0, lost = -1; for (const v of f) top_ = Math.max(top_, Math.abs(v)); for (const v of react) top_ = Math.max(top_, Math.abs(v));
        for (let i = 0; i < 6 * nn; i++) { if (M.fix[i]) continue; const r = Math.abs(react[i] + M.spring[i] * u[i]); if (r > bad) { bad = r; lost = Math.floor(i / 6); } if (!M.spring[i]) react[i] = 0; }
        return { u, react, end, error: top_ ? bad / top_ : 0, lost };
      }
    };
  }

  /* Fuerzas internas en la abscisa s, con los signos de SAP2000: P de tracción positiva;
     M3 y M2 positivos comprimen las caras +2 y +3. `left` incluye o no lo que actúa justo en s. */
  function fuerzas(F, ld, s, left) {
    let p = F[0], v2 = F[1], v3 = F[2], t = F[3], m2 = F[4] + s * F[2], m3 = -F[5] + s * F[1];
    if (ld) {
      (ld.dist || []).forEach(d => { if (s <= d.a) return; const h = s - d.a, x = Math.min(s, d.b) - d.a, w = i => { const k = (d.q1[i] - d.q0[i]) / (d.b - d.a); return [d.q0[i] * x + k * x * x / 2, d.q0[i] * (h * x - x * x / 2) + k * (h * x * x / 2 - x ** 3 / 3)]; }; p += w(0)[0]; const a = w(1), b = w(2); v2 += a[0]; m3 += a[1]; v3 += b[0]; m2 += b[1]; });
      (ld.pt || []).forEach(q => { if (left ? s <= q.a : s < q.a) return; const h = s - q.a; p += q.F[0]; v2 += q.F[1]; v3 += q.F[2]; m3 += h * q.F[1] - q.M[2]; m2 += h * q.F[2] + q.M[1]; t += q.M[0]; });
    }
    return { P: -p, V2: -v2, V3: -v3, T: -t, M2: m2, M3: m3 };
  }

  /* ---------- Propiedades de sección ---------- */
  /* Perfiles con valores de tabla AISC: A in², Ix in⁴, Iy in⁴, J in⁴, d, tw, bf, tf in. De los demás se integra la silueta. */
  const AISC = { W14X61: [17.9, 640, 107, 2.19, 13.9, .375, 10, .645], W16X40: [11.8, 518, 28.9, .794, 16, .305, 7, .505], W18X50: [14.7, 800, 40.1, 1.24, 18, .355, 7.5, .57], W12X26: [7.65, 204, 17.3, .3, 12.2, .23, 6.49, .38], W8X18: [5.26, 61.9, 7.97, .172, 8.14, .23, 5.25, .33], 'HSS4X4X0.25': [3.37, 7.8, 7.8, 12.8, 4, .466, 4, .28] };
  function propiedades(s) {
    const p = silueta(s), g = s.given || {}; /* lo que declara el archivo manda */
    return { ...p, I3: g.IZ || p.I3, I2: g.IY || p.I2, J: g.IX || p.J, A2: g.AY || p.A2, A3: g.AZ || p.A3 };
  }
  function silueta(s) {
    const i = .0254, t = AISC[s.label]; if (t) return { A: t[0] * i ** 2, I3: t[1] * i ** 4, I2: t[2] * i ** 4, J: t[3] * i ** 4, A2: t[4] * t[5] * i ** 2, A3: 5 / 3 * t[6] * t[7] * i ** 2, table: true };
    const rectJ = (a, b) => { const l = Math.max(a, b), c = Math.min(a, b), r = c / l; return l * c ** 3 * (1 / 3 - .21 * r * (1 - r ** 4 / 12)); };
    if (s.kind === 'Tubular circular' || s.kind === 'Circular') { const D = s.h, A = s.A || Math.PI * D * D / 4, d2 = Math.max(0, D * D - 4 * A / Math.PI), I = Math.PI / 64 * (D ** 4 - d2 * d2), As = d2 > .01 * D * D ? A / 2 : .9 * A; return { A, I2: I, I3: I, J: 2 * I, A2: As, A3: As }; }
    if (s.kind === 'Tubular rectangular') { const { h, b, A } = s, r = Math.sqrt(Math.max(0, (h + b) ** 2 - 4 * A)), e = (h + b - r) / 4, H = h - 2 * e, B = b - 2 * e, a = h - e, c = b - e; return { A, I3: (b * h ** 3 - B * H ** 3) / 12, I2: (h * b ** 3 - H * B ** 3) / 12, J: 2 * e * (a * c) ** 2 / (a + c), A2: 2 * h * e, A3: 2 * b * e }; }
    /* Integra el contorno; el área declarada manda sobre la de la silueta */
    let a = 0, y = 0, z = 0, yy = 0, zz = 0; s.poly.forEach(([y0, z0], k) => { const [y1, z1] = s.poly[(k + 1) % s.poly.length], c = y0 * z1 - y1 * z0; a += c / 2; y += c * (y0 + y1) / 6; z += c * (z0 + z1) / 6; yy += c * (y0 * y0 + y0 * y1 + y1 * y1) / 12; zz += c * (z0 * z0 + z0 * z1 + z1 * z1) / 12; });
    const g = Math.sign(a); a *= g; const I3 = yy * g - (y * g) ** 2 / a, I2 = zz * g - (z * g) ** 2 / a, A = s.A || a;
    if (s.poly.length === 4) return { A, I3, I2, J: rectJ(s.h, s.b), A2: 5 / 6 * a, A3: 5 / 6 * a };
    const p = s.poly, e = p.length === 12 ? [p[0][0] - p[2][0], 2 * Math.abs(p[3][1])] : null, J = e ? (2 * s.b * e[0] ** 3 + (s.h - 2 * e[0]) * e[1] ** 3) / 3 : a ** 4 / (40 * (I2 + I3));
    return { A, I3, I2, J, A2: e ? s.h * e[1] : 0, A3: e ? 5 / 3 * s.b * e[0] : 0 };
  }

  Object.assign(root, { crearAnalisis, fuerzas, propiedades });
  if (typeof module !== 'undefined') module.exports = { crearAnalisis, fuerzas, propiedades };
})(typeof window !== 'undefined' ? window : globalThis);
