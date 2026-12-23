/* Lector de resultados de STAAD.Pro (.ANL).
   parseStaadResults(texto) lee las tablas de PRINT JOINT DISPLACEMENTS, SUPPORT REACTION,
   MEMBER FORCES y ELEMENT STRESSES y las devuelve en kN, m y rad, con los signos de STAAD.
   No depende del visor: funciona en el navegador (window.parseStaadResults) y en Node (require). */
(function (root) {
  'use strict';
  /* STAAD recorta los nombres de unidades a cuatro letras: METE, POUN, INCH… */
  const LEN = { METE: 1, MET: 1, M: 1, CM: .01, CMS: .01, MM: .001, MMS: .001, DME: .1, KM: 1000, FEET: .3048, FOOT: .3048, FT: .3048, INCH: .0254, INC: .0254, IN: .0254 };
  const FOR = { KN: 1, KNS: 1, N: .001, NEW: .001, NEWT: .001, MN: 1000, MNS: 1000, DN: .01, DNS: .01, KG: .00980665, KGS: .00980665, KGF: .00980665, MTON: 9.80665, MT: 9.80665, KIP: 4.4482216, KIPS: 4.4482216, LB: .0044482216, LBS: .0044482216, POUN: .0044482216 };
  const HEAD = [
    ['F', /MEMBER\s+LOAD\s+(JT|JOINT)\s+AXIAL/], ['U', /JOINT\s+LOAD\s+X-TRANS/],
    ['R', /JOINT\s+LOAD\s+FORCE-X/], ['P', /ELEMENT\s+LOAD\s+SQX/]
  ];
  const UNIT = [['F', /ALL UNITS ARE\s*-*\s*(.*)/], ['U', /JOINT DISPLACEMENT\w*\s*\(([^)]*)/], ['R', /SUPPORT REACTIONS?\s*-*\s*UNITS?\s*(.*)/], ['P', /FORCE,\s*LENGTH UNITS\s*=\s*(.*)/]];
  /* Dos columnas pueden quedar pegadas por el signo; si falta incluso el signo, el renglón se descarta. */
  const nums = s => s.trim().replace(/(\d|\.)(?=[+-])/g, '$1 ').split(/\s+/).map(x => /^[+-]?(\d+\.\d*|\.\d+)(E[+-]?\d+)?$/.test(x) ? Number(x) : NaN);

  /* Placas: [SQX, SQY, MX, MY, MXY, SX, SY, SXY, VONT, VONB, suma de principales arriba] en el centro.
     Lo último sale del renglón TOP y falta si STAAD no lo escribe. */
  function parseStaadResults(text) {
    const loads = new Map(), warnings = [], count = { F: 0, U: 0, R: 0, P: 0 }, un = {};
    let st = '', id = null, ld = null, start = null, last = null, bad = 0;
    const warn = s => { if (!warnings.includes(s)) warnings.push(s); };
    const get = l => { let o = loads.get(l); if (!o) loads.set(l, o = { F: new Map(), U: new Map(), R: new Map(), P: new Map() }); return o; };
    const factors = k => {
      const u = un[k]; if (!u || !u[1] || (k !== 'U' && !u[0])) { warn('Hay una tabla con unidades que no se reconocen; no se leyó.'); return null; }
      const [f, l] = u; return k === 'F' || k === 'R' ? [f, f, f, f * l, f * l, f * l] : k === 'U' ? [l, l, l, 1, 1, 1] : [f / l / l, f / l / l, f, f, f];
    };
    let fac = null;
    for (const raw of text.split(/\r\n|\r|\n/)) {
      const s = raw.toUpperCase(); if (!s.trim()) continue;
      const u = UNIT.find(([, re]) => re.test(s));
      if (u) { const v = [0, 0]; s.match(u[1])[1].split(/[^A-Z]+/).forEach(w => { const k = w.slice(0, 4); if (FOR[k] && !v[0]) v[0] = FOR[k]; else if (LEN[k] && !v[1]) v[1] = LEN[k]; }); un[u[0]] = v; st = ''; continue; }
      const h = HEAD.find(([, re]) => re.test(s));
      if (h) { fac = factors(h[0]); if (st !== h[0]) { /* un salto de página repite el encabezado y no corta la fila */ if (last !== h[0]) id = ld = start = null; } st = last = fac ? h[0] : ''; continue; }
      if (!st) continue;
      if (/^\s*\d+\. /.test(s) || /END OF LATEST|^\s*\*{6}/.test(s)) { st = last = ''; continue; }
      const top = st === 'P' && s.match(/TOP\s*:?\s*SMAX\s*=\s*(\S+)\s+SMIN\s*=\s*(\S+)/);
      if (top) { const o = ld !== null && loads.get(ld), e = o && o.P.get(id), v = (Number(top[1]) + Number(top[2])) * fac[0]; if (e && e.length === 10 && !isNaN(v)) e.push(v); continue; }
      if (/[A-DF-Z]/.test(s)) continue; /* rótulos, TOP y BOTT, números de página */
      const i0 = s.search(/[+-]?\d*\./); if (i0 < 0) continue;
      const ints = s.slice(0, i0).trim().split(/\s+/).filter(Boolean), v = nums(s.slice(i0));
      if (ints.some(x => !/^\d+$/.test(x)) || v.some(isNaN)) { bad++; continue; }
      if (st === 'F') {
        if (v.length !== 6 || !ints.length || ints.length > 3) { bad++; continue; }
        if (ints.length === 3) id = +ints[0]; if (ints.length > 1) { ld = ints[ints.length - 2]; start = null; }
        if (id === null || ld === null) { bad++; continue; }
        const q = v.map((x, k) => x * fac[k]), jt = +ints[ints.length - 1];
        if (!start) start = { n: jt, v: q }; else { get(ld).F.set(id, { a: start.n, b: jt, v: [...start.v, ...q] }); count.F++; start = null; }
      } else if (st === 'P') {
        if (!ints.length) { const o = ld !== null && loads.get(ld), e = o && o.P.get(id); if (e && v.length === 5 && e.length === 5) e.push(...[2, 3, 4, 0, 1].map(k => v[k] * fac[0])); continue; }
        if (v.length !== 5 || ints.length > 2) { bad++; continue; }
        if (ints.length === 2) id = +ints[0]; ld = ints[ints.length - 1]; if (id === null) { bad++; continue; }
        get(ld).P.set(id, v.map((x, k) => x * fac[k])); count.P++;
      } else {
        if (v.length !== 6 || !ints.length || ints.length > 2) { bad++; continue; }
        if (ints.length === 2) id = +ints[0]; ld = ints[ints.length - 1]; if (id === null) { bad++; continue; }
        get(ld)[st].set(id, v.map((x, k) => x * fac[k])); count[st]++;
      }
    }
    if (bad) warn(`${bad} renglones de resultados no se pudieron leer.`);
    /* Tamaño del último decimal impreso en fuerzas, para comprobar el equilibrio */
    return { loads, count, warnings, eps: .01 * ((un.F && un.F[0]) || 1) };
  }
  root.parseStaadResults = parseStaadResults;
  if (typeof module !== 'undefined') module.exports = parseStaadResults;
})(typeof window !== 'undefined' ? window : globalThis);
