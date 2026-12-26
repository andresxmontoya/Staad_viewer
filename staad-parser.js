/* Lector de archivos de entrada STAAD.Pro (.std).
   parseStaad(texto) devuelve el modelo en metros y kN, con los ejes globales de STAAD.
   No depende del visor: funciona en el navegador (window.parseStaad) y en Node (require). */
(function (root) {
  'use strict';
  const LEN = { METER: 1, METERS: 1, MET: 1, METRE: 1, M: 1, CM: .01, CMS: .01, MMS: .001, MM: .001, DME: .1, KM: 1000, FEET: .3048, FT: .3048, FOOT: .3048, FEE: .3048, INCHES: .0254, INCH: .0254, IN: .0254, INC: .0254 };
  const FOR = { KN: 1, KNS: 1, N: .001, NEWTON: .001, NEW: .001, NEWTONS: .001, MN: 1000, MNS: 1000, DN: .01, DNS: .01, KG: .00980665, KGS: .00980665, KGF: .00980665, MTON: 9.80665, MTONS: 9.80665, MT: 9.80665, KIP: 4.4482216, KIPS: 4.4482216, LB: .0044482216, LBS: .0044482216, POUND: .0044482216, POUNDS: .0044482216 };
  const isNum = t => /^[+-]?(\d+\.?\d*|\.\d+)([ED][+-]?\d+)?$/i.test(t);
  const isInt = t => /^\d+$/.test(t);
  const num = t => parseFloat(String(t).replace(/d/i, 'e'));
  const r3 = v => String(+v.toFixed(3)).replace('.', ',');

  /* Une las líneas que terminan en "-" y descarta comentarios. */
  function logicalLines(text) {
    const out = []; let buf = '', at = 0;
    text.split(/\r\n|\r|\n/).forEach((raw, i) => {
      let s = raw.trim();
      if (!s || s[0] === '*') return;
      const cont = /(^|\s)-$/.test(s);
      if (cont) s = s.slice(0, -1).trim();
      if (!buf) at = i + 1;
      buf = buf ? buf + ' ' + s : s;
      if (!cont) { out.push({ s: buf, n: at }); buf = ''; }
    });
    if (buf) out.push({ s: buf, n: at });
    return out;
  }

  /* ---- Secciones: silueta en el plano local [y, z], en metros ---- */
  const rect = (h, b) => [[h / 2, -b / 2], [h / 2, b / 2], [-h / 2, b / 2], [-h / 2, -b / 2]];
  const circ = d => Array.from({ length: 20 }, (_, i) => { const a = i * Math.PI / 10; return [d / 2 * Math.cos(a), d / 2 * Math.sin(a)]; });
  const wide = (h, b, tw, tf) => { const y = h / 2, z = b / 2, w = tw / 2, f = y - tf; return [[y, -z], [y, z], [f, z], [f, w], [-f, w], [-f, z], [-y, z], [-y, -z], [-f, -z], [-f, -w], [f, -w], [f, -z]]; };
  const chan = (h, b, tw, tf) => { const y = h / 2, z = b / 2; return [[y, -z], [y, z], [y - tf, z], [y - tf, -z + tw], [-y + tf, -z + tw], [-y + tf, z], [-y, z], [-y, -z]]; };
  const angl = (h, b, t) => { const y = h / 2, z = b / 2; return [[y, -z], [y, -z + t], [-y + t, -z + t], [-y + t, z], [-y, z], [-y, -z]]; };
  const tee = (h, bf, hs, bw) => { const y = h / 2, z = bf / 2, w = bw / 2, f = y - hs; return [[y, -z], [y, z], [f, z], [f, w], [-y, w], [-y, -w], [f, -w], [f, -z]]; };
  const polyA = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  const mk = (label, kind, h, b, poly, A, approx) => ({ label, kind, h, b, poly, A: A == null ? polyA(poly) : A, approx: !!approx });
  const IPE = { 80: 46, 100: 55, 120: 64, 140: 73, 160: 82, 180: 91, 200: 100, 220: 110, 240: 120, 270: 135, 300: 150, 330: 160, 360: 170, 400: 180, 450: 190, 500: 200, 550: 210, 600: 220 };

  /* Las propiedades declaradas acompañan a la sección, y también a su nombre para no mezclar secciones distintas */
  function prismatic(t, lf) {
    const s = prisma(t, lf), g = {}, n = [];
    for (let i = 0; i < t.length - 1; i++) { const p = { IX: 4, IY: 4, IZ: 4, AY: 2, AZ: 2 }[t[i]] || (t[i] === 'AX' && t.includes('YD') ? 2 : 0); if (p && num(t[i + 1]) > 0) { const v = num(t[i + 1]) * lf ** p; g[t[i]] = v; n.push(`${t[i]}=${+v.toPrecision(4)}`); } }
    if (n.length) { s.given = g; s.label += ' ' + n.join(' '); }
    return s;
  }
  function prisma(t, lf) {
    const v = {};
    for (let i = 0; i < t.length - 1; i++) if (/^(AX|YD|ZD|YB|ZB|IX|IY|IZ|AY|AZ)$/.test(t[i]) && isNum(t[i + 1])) v[t[i]] = num(t[i + 1]);
    const A = v.AX ? v.AX * lf * lf : null, h = v.YD * lf, b = v.ZD * lf;
    if (v.YD && v.ZD && v.ZB) { const hs = v.YB ? h - v.YB * lf : h / 2; return mk(`Te ${r3(b)}×${r3(h)} m`, 'Te', h, b, tee(h, b, v.YB ? hs : h / 2, v.ZB * lf), A); }
    if (v.YD && v.ZD) return mk(`Rect ${r3(b)}×${r3(h)} m`, 'Rectangular', h, b, rect(h, b), A);
    if (v.YD) return mk(`Circ Ø${r3(h)} m`, 'Circular', h, h, circ(h), A == null ? Math.PI * h * h / 4 : A);
    const s = Math.sqrt(A || .04);
    return mk(`PRIS A=${r3(s * s)} m²`, 'Prismática general', s, s, rect(s, s), A || 0, true);
  }

  /* Para perfiles de tabla no hay base de datos: la silueta se estima a partir del nombre. */
  function byName(name, lf, t) {
    const n = name.toUpperCase(), get = k => { const i = t.indexOf(k); return i >= 0 && isNum(t[i + 1]) ? num(t[i + 1]) * lf : 0; };
    let m;
    if (n === 'PIPE') { const o = get('OD'), i = get('ID'); if (o) return mk(`Tubo Ø${r3(o)} m`, 'Tubular circular', o, o, circ(o), Math.PI * (o * o - i * i) / 4); }
    if (n === 'TUBE') { const th = get('TH'), w = get('WT'), d = get('DT'); if (d && w) return mk(`Tubo ${r3(w)}×${r3(d)} m`, 'Tubular rectangular', d, w, rect(d, w), d * w - (d - 2 * th) * (w - 2 * th)); }
    if ((m = n.match(/^(IPE|IPN|INP|I)(\d+)/)) && +m[2] >= 80) { const h = m[2] / 1000, b = (IPE[m[2]] || m[2] * .5) / 1000, tw = .0035 + h * .0145, tf = .003 + h * .0265; return mk(name, 'Perfil I', h, b, wide(h, b, tw, tf), null, true); }
    if ((m = n.match(/^HE?(\d+)?([ABM])(\d+)?/)) && (m[1] || m[3])) { const h0 = +(m[1] || m[3]), k = m[2], h = (k === 'A' ? h0 - 10 : k === 'M' ? h0 + 20 : h0) / 1000, b = Math.min(h0, 300) / 1000, tf = (k === 'A' ? .7 : k === 'M' ? 2 : 1) * (.006 + h0 * .000045), tw = tf * .6; return mk(name, 'Perfil H', h, b, wide(h, b, tw, tf), null, true); }
    if (m = n.match(/^(W|HP|M|S|UB|UC|UKB|UKC)(\d+\.?\d*)X(\d+\.?\d*)/)) {
      const met = +m[2] > 60, d = met ? m[2] / 1000 : m[2] * .0254, A = met ? m[3] / 7850 : m[3] / 3.4 * .00064516;
      const b = 4.5 * (-d / 30 + Math.sqrt(d * d / 900 + 4 * A / 9)), tf = b / 18; return mk(name, 'Perfil W', d, b, wide(d, b, tf * .6, tf), A, true);
    }
    if (m = n.match(/^(C|MC|UPN|UNP|ISMC|ISLC)(\d+\.?\d*)(?:X(\d+\.?\d*))?/)) { const met = +m[2] > 60, h = met ? m[2] / 1000 : m[2] * .0254, b = h * .33, tw = h * .035, tf = h * .05; return mk(name, 'Canal', h, b, chan(h, b, tw, tf), m[3] && !met ? m[3] / 3.4 * .00064516 : null, true); }
    if (m = n.match(/^(?:HSS[RP]?|TUB|TUBE?)(\d+\.?\d*)X(\d+\.?\d*)(?:X(\d*\.?\d+))?/)) { const u = +m[1] > 40 ? .001 : .0254, h = m[1] * u, b = m[2] * u; const th = (m[3] || .05 * m[1]) * u; return mk(name, 'Tubular rectangular', h, b, rect(h, b), h * b - Math.max(0, h - 2 * th) * Math.max(0, b - 2 * th), true); }
    if (m = n.match(/^L(\d+\.?\d*)X(\d+\.?\d*)X(\d*\.?\d+)/)) { const u = +m[1] > 15 ? .001 : .0254; return mk(name, 'Ángulo', m[1] * u, m[2] * u, angl(m[1] * u, m[2] * u, m[3] * u), null, true); }
    if (m = n.match(/^L(\d)(\d)(\d)(\d)(\d+)$/)) { const h = (+m[1] + m[2] / 10) * .0254, b = (+m[3] + m[4] / 10) * .0254, th = m[5] / 16 * .0254; return mk(name, 'Ángulo', h, b, angl(h, b, th), null, true); }
    return mk(name, 'Sin dimensiones conocidas', .2, .2, rect(.2, .2), 0, true);
  }

  function parseStaad(text) {
    const M = {
      title: '', zUp: false, unitLabel: '', nodes: new Map(), members: new Map(), plates: new Map(), solids: 0,
      sections: new Map(), materials: new Map(), supports: new Map(), groups: new Map(), loads: [], combos: [], warnings: [], skipped: new Map(), info: {}
    };
    const upt = {}; let uptNo = 0, uptKind = '', uptName = '';
    let lf = 1, ff = 1, lu = '', fu = '', st = '', sub = '', cur = null, mat = null;
    const warn = s => { if (M.warnings.length < 200 && !M.warnings.includes(s)) M.warnings.push(s); };
    const skip = k => M.skipped.set(k, (M.skipped.get(k) || 0) + 1);

    /* Lista de STAAD: "1 TO 9 BY 2", "ALL", "_GRUPO". Devuelve [ids, posición siguiente]. */
    function list(t, i, kind) {
      const ids = [], pool = kind === 'J' ? M.nodes : kind === 'E' ? M.plates : M.members;
      const has = kind === 'ME' ? id => M.members.has(id) || M.plates.has(id) : id => pool.has(id);
      while (i < t.length) {
        const k = t[i];
        if (/^(MEMB|MEMBER|MEMBERS|BEAM|JOINT|ELEMENT|PLATE|LIST)$/.test(k)) { i++; continue; }
        if (k === 'ALL') { ids.push(...pool.keys()); if (kind === 'ME') ids.push(...M.plates.keys()); i++; continue; }
        if (k[0] === '_') { const g = M.groups.get(k); if (g) for (const s of (kind === 'J' ? ['J'] : kind === 'E' ? ['E'] : kind === 'ME' ? ['M', 'E'] : ['M'])) ids.push(...g[s]); else warn(`El grupo ${k} se usa pero no está definido.`); i++; continue; }
        if (!isInt(k)) break;
        if (t[i + 1] === 'TO' && isInt(t[i + 2] || '')) {
          let step = 1, a = +k, b = +t[i + 2]; i += 3;
          if (t[i] === 'BY') { step = +t[i + 1] || 1; i += 2; }
          if ((b - a) / step > 2e6) { warn(`Rango ${a} TO ${b} demasiado grande.`); continue; }
          for (let q = a; q <= b; q += step) if (has(q)) ids.push(q);
        } else { if (has(+k)) ids.push(+k); i++; }
      }
      return [ids, i];
    }
    const setSec = (ids, sec) => { const old = M.sections.get(sec.label); if (!old) M.sections.set(sec.label, sec); ids.forEach(id => { const m = M.members.get(id); if (m) m.sec = sec.label; }); };
    const newLoad = (id, title, type) => { cur = { id, title, type, items: [] }; M.loads.push(cur); sub = ''; };

    const H = [ /* encabezados: [expresión, acción] */
      [/^STAAD\b/, (t, s) => { M.title = s.replace(/^STAAD\s+\S+\s*/i, '').trim(); st = ''; }],
      [/^START JOB/, () => st = 'job'], [/^END JOB/, () => st = ''],
      [/^SET Z UP/, () => M.zUp = true], [/^SET\b/, () => { }],
      [/^UNITS?\b/, t => { t.slice(1).forEach(k => { if (LEN[k]) { lf = LEN[k]; lu = k; } else if (FOR[k]) { ff = FOR[k]; fu = k; } }); if (!M.unitLabel || !M.nodes.size) { M.unitLabel = (fu + ' ' + lu).trim(); M.unit = [ff, lf]; } }],
      [/^JOINT COORD/, t => { st = 'nodes'; if (/^CYL/.test(t[2] || '')) warn('Las coordenadas cilíndricas no se convierten.'); }],
      [/^MEMBER INCI/, () => st = 'memb'], [/^ELEMENT INCI/, t => { st = t.includes('SOLID') ? 'solid' : 'elem'; }],
      [/^ELEMENT (SOLID|PLANE STRESS)/, () => st = 'elem'],
      [/^START USER TABLE/, () => st = 'upt'], [/^END$/, () => st = ''],
      [/^DEFINE MATERIAL/, () => { st = 'mat'; }], [/^END DEFINE/, () => { st = ''; cur = null; }],
      [/^DEFINE REFERENCE LOAD/, () => st = 'load'],
      [/^DEFINE\b/, (t, s) => { st = 'skip'; skip(s.split(/\s+/).slice(0, 3).join(' ').toUpperCase()); }],
      [/^START GROUP/, () => { st = 'group'; sub = 'J'; }], [/^END GROUP/, () => st = ''],
      [/^CONSTANTS?$/, () => st = 'const'],
      [/^MEMBER PROP/, () => st = 'prop'], [/^ELEMENT PROP/, () => st = 'eprop'],
      [/^SUPPORTS?$/, () => st = 'supp'],
      [/^MEMBER RELEASE/, () => st = 'rel'],
      [/^MEMBER (TRUSS|TENSION|COMPRESSION|CABLE)/, t => { st = 'mtype'; sub = { TRUSS: 'Cercha', TENSION: 'Solo tracción', COMPRESSION: 'Solo compresión', CABLE: 'Cable' }[t[1]]; }],
      [/^LOAD COMB/, (t, s) => { const i = isInt(t[2] || '') ? 2 : 3; cur = { id: t[i], title: s.trim().split(/\s+/).slice(i + 1).join(' '), items: [], combo: true, how: i === 3 ? t[2] : '' }; M.combos.push(cur); st = 'comb'; }],
      [/^LOAD LIST/, () => st = 'skip'],
      [/^LOAD(ING)?\s+R?\d+/, (t, s) => {
        const w = s.trim().split(/\s+/), i = t.indexOf('LOADTYPE'), j = t.indexOf('TITLE');
        const type = i > 0 ? w.slice(i + 1, j > 0 ? j : undefined).join(' ') : '';
        newLoad(t[1], j > 0 ? w.slice(j + 1).join(' ') : i > 0 ? '' : w.slice(2).join(' '), type); st = 'load';
      }],
      [/^(PERFORM|PDELTA|PARAMETER|PRINT|CHANGE|FINISH|START CONCRETE|START STEEL|DESIGN|CHECK CODE|SELECT|STEEL TAKE|CONCRETE TAKE|SECTION|CUT OFF|INACTIVE|IGNORE|SUBSTRUCTURE)\b/, () => st = 'skip'],
      [/^MEMBER (OFFSET|CRACKED|CURVED|FIREPROOF)/, (t, s) => { st = 'skip'; skip(s.toUpperCase()); if (/OFFSET/.test(t[1])) warn('MEMBER OFFSET no se aplica: las barras se dibujan entre nudos.'); }],
      [/^(ELEMENT RELEASE|SLAVE|MASTER|FLOOR DIAPHRAGM|ELEMENT PLANE)/, (t, s) => { st = 'skip'; skip(s.toUpperCase().slice(0, 40)); }]
    ];
    const LH = /^(JOINT LOAD|MEMBER LOAD|ELEMENT LOAD|TEMPERATURE LOAD|SELFWEIGHT|SPECTRUM|FLOOR LOAD|ONEWAY LOAD|AREA LOAD|PRESTRESS|FIXED END|SUPPORT DISP|WIND LOAD|REFERENCE LOAD|NOTIONAL LOAD|REPEAT LOAD|MODAL CALC|TIME HISTORY|1893 LOAD|UBC LOAD|IBC LOAD|PLATE LOAD|SOLID LOAD|SNOW LOAD|LINK LOAD)/;

    function spec(ids, t, raw) { /* propiedad de barra */
      if (/^PRIS/.test(t[0])) return setSec(ids, prismatic(t, lf));
      if (t[0] === 'UPTABLE' || t[0] === 'UPT') { const u = (upt[t[1]] || {})[t[2]]; return setSec(ids, u || byName(t[2] || 'UPT', lf, t)); }
      if (t[0] === 'TAPERED') { const v = t.slice(1).filter(isNum).map(x => num(x) * lf), h = Math.max(v[0], v[2]), b = v[3]; warn('Las barras TAPERED se dibujan con su peralte mayor constante.'); return setSec(ids, mk(`Variable ${r3(v[0])}→${r3(v[2])} m`, 'Alma variable', h, b, wide(h, b, v[1], v[4]), null, true)); }
      if (t[0] === 'TABLE') { const i = /^(ST|D|T|LD|SD|RA|CM|TC|BC|TB|FR|SA)$/.test(t[1]) ? 2 : 1; const s = byName(t[i] || '?', lf, t); if (!/^(ST|T\w?)$/.test(t[1]) && i === 2) s.label = t[1] + ' ' + s.label; return setSec(ids, s); }
      if (t[0] === 'ASSIGN') return setSec(ids, mk('ASSIGN ' + (t[1] || ''), 'Asignada por STAAD', .2, .2, rect(.2, .2), 0, true));
      skip('MEMBER PROPERTY ' + t[0]);
    }

    for (const { s, n } of logicalLines(text)) {
      const U = s.toUpperCase(), t = U.split(/[\s,]+/);
      if (st === 'group' && /^(JOINT|MEMBER|ELEMENT|FLOOR|SOLID|GEOMETRY)$/.test(U)) { sub = { JOINT: 'J', MEMBER: 'M', ELEMENT: 'E', GEOMETRY: 'G' }[U] || ''; continue; }
      if (st === 'upt' && !/^END$/.test(U)) {
        if (t[0] === 'TABLE') { uptNo = t[1]; upt[uptNo] = {}; uptKind = ''; continue; }
        if (t[0] === 'UNIT') { t.slice(1).forEach(k => { if (LEN[k]) lf = LEN[k]; if (FOR[k]) ff = FOR[k]; }); continue; }
        if (/^(WIDE FLANGE|CHANNEL|TUBE|PIPE|ANGLE|DOUBLE ANGLE|TEE|GENERAL|ISECTION|PRISMATIC)$/.test(U)) { uptKind = U; uptName = ''; continue; }
        if (!uptName || !t.every(isNum)) { uptName = t[0]; continue; }
        const v = t.map(num), L = lf;
        const d = uptKind === 'WIDE FLANGE' ? ['Perfil I', v[1] * L, v[3] * L, wide(v[1] * L, v[3] * L, v[2] * L, v[4] * L), v[0] * L * L] : uptKind === 'CHANNEL' ? ['Canal', v[1] * L, v[3] * L, chan(v[1] * L, v[3] * L, v[2] * L, v[4] * L), v[0] * L * L] :
          uptKind === 'TUBE' ? ['Tubular rectangular', v[1] * L, v[2] * L, rect(v[1] * L, v[2] * L), v[0] * L * L] : uptKind === 'PIPE' ? ['Tubular circular', v[0] * L, v[0] * L, circ(v[0] * L), Math.PI * (v[0] ** 2 - v[1] ** 2) * L * L / 4] : null;
        if (d && upt[uptNo] && !upt[uptNo][uptName]) upt[uptNo][uptName] = mk(uptName, ...d);
        uptName = ''; continue;
      }
      if (st === 'load' && LH.test(U)) {
        const k = U.match(LH)[1];
        if (k === 'SELFWEIGHT') { cur && cur.items.push({ k: 'self', dir: (t.find(x => /^[XYZ]$/.test(x)) || (M.zUp ? 'Z' : 'Y')), f: num(t.filter(isNum)[0] || -1) }); sub = ''; }
        else if (k === 'JOINT LOAD') sub = 'jl'; else if (k === 'MEMBER LOAD') sub = 'ml';
        else if (k === 'ELEMENT LOAD' || k === 'PLATE LOAD') sub = 'el'; else if (k === 'TEMPERATURE LOAD') sub = 'tl';
        else { cur && cur.items.push({ k: 'text', raw: s }); sub = 'raw'; }
        continue;
      }
      const h = H.find(([re]) => re.test(U));
      if (h) { h[1](t, s); continue; }

      switch (st) {
        case 'job': { const m = s.match(/^(JOB NAME|JOB CLIENT|ENGINEER NAME|ENGINEER DATE|JOB NO|JOB PART)\s*(.*)$/i); if (m) M.info[m[1].toUpperCase()] = m[2]; break; }
        case 'nodes': case 'memb': case 'elem': case 'solid':
          if (/^REPEAT/.test(U)) { warn(`Línea ${n}: la generación REPEAT no se lee; faltarán objetos. Guarde el archivo desde STAAD para expandirla.`); break; }
          for (const seg of U.split(';')) {
            const a = seg.trim().split(/[\s,]+/).filter(Boolean); if (!a.length) continue;
            if (!isInt(a[0])) { skip(a[0]); continue; }
            const v = a.filter(x => x !== 'TO').map(num);
            if (st === 'nodes') {
              if (v.length < 3) { warn(`Línea ${n}: nudo incompleto (${seg.trim()}).`); continue; }
              const p = [v[1] * lf, v[2] * lf, (v[3] || 0) * lf]; M.nodes.set(v[0], p);
              if (v.length >= 8) { const dn = v[8] || 1, q = [v[5] * lf, v[6] * lf, v[7] * lf], N = (v[4] - v[0]) / dn; for (let i = 1; i <= N; i++) M.nodes.set(v[0] + i * dn, p.map((c, k) => c + (q[k] - c) * i / N)); }
            } else if (st === 'memb') {
              const add = (id, i, j) => M.members.set(id, { a: i, b: j, sec: '', mat: '', beta: 0, rel: null, type: '' }); add(v[0], v[1], v[2]);
              if (v.length > 3) { const di = v[4] || 1, dj = v[5] || 1; for (let id = v[0] + di, c = 1; id <= v[3]; id += di, c++) add(id, v[1] + c * dj, v[2] + c * dj); }
            } else if (st === 'elem') {
              const k = a.indexOf('TO'), c = a.slice(1, k > 0 ? k : 5).map(num), add = (id, o) => M.plates.set(id, { n: c.map(x => x + o).filter((x, i, r) => r.indexOf(x) === i), th: 0, mat: '' }); add(v[0], 0);
              if (k > 0) { const e2 = +a[k + 1], de = +a[k + 2] || 1, dn = +a[k + 3] || 1; for (let id = v[0] + de, q = 1; id <= e2; id += de, q++) add(id, q * dn); }
            } else M.solids++;
          } break;
        case 'group': if (t[0][0] === '_') {
          const g = M.groups.get(t[0]) || { J: new Set(), M: new Set(), E: new Set() }; M.groups.set(t[0], g);
          if (sub === 'G') { list(t, 1, 'M')[0].forEach(x => g.M.add(x)); list(t, 1, 'E')[0].forEach(x => g.E.add(x)); }
          else if (sub) { list(t, 1, sub)[0].forEach(x => g[sub].add(x)); if (sub === 'M') list(t, 1, 'E')[0].forEach(x => g.E.add(x)); }
        } break;
        case 'mat':
          if (/^(ISOTROPIC|2DORTHOTROPIC|ORTHOTROPIC\w*)$/.test(t[0])) { mat = { name: s.split(/\s+/).slice(1).join(' ') || 'Material' }; M.materials.set(mat.name.toUpperCase(), mat); }
          else if (mat && isNum(t[1] || '')) { if (t[0] === 'E') mat.E = num(t[1]) * ff / lf / lf; if (t[0] === 'DENSITY') mat.dens = num(t[1]) * ff / lf ** 3; if (t[0] === 'POISSON') mat.nu = num(t[1]); if (t[0] === 'ALPHA') mat.alpha = num(t[1]); }
          break;
        case 'const': {
          const k = t[0], named = k === 'MATERIAL', [ids] = list(t, named ? t.findIndex((x, i) => i > 1 && /^(MEMB|ALL|BEAM|ELEM|\d|_)/.test(x)) : 2, 'ME');
          const std = { STEEL: { E: 199947961, dens: 76.8195, nu: .3 }, CONCRETE: { E: 21718500, dens: 23.5616, nu: .17 }, ALUMINUM: { E: 68947573, dens: 26.6, nu: .33 } };
          ids.forEach(id => {
            const o = M.members.get(id) || M.plates.get(id);
            if (named) o.mat = t[1];
            else if (k === 'BETA') { if (isNum(t[1])) o.beta = num(t[1]); else warn('BETA ' + t[1] + ' no se interpreta; se toma 0.'); }
            else { const key = { E: 'E', DENSITY: 'dens', POISSON: 'nu', ALPHA: 'alpha' }[k]; if (!key) return; const q = o.c || (o.c = {}); q[key] = isNum(t[1]) ? num(t[1]) * (k === 'E' ? ff / lf / lf : k === 'DENSITY' ? ff / lf ** 3 : 1) : (std[t[1]] || {})[key]; if (!isNum(t[1])) q.name = t[1]; }
          });
          if (!/^(E|DENSITY|POISSON|ALPHA|BETA|MATERIAL|CDAMP|DAMP|G)$/.test(k)) skip('CONSTANTS ' + k);
          break;
        }
        case 'prop': { const [ids, i] = list(t, 0, 'M'); if (i < t.length && i > 0) spec(ids, t.slice(i), s); break; }
        case 'eprop': { const [ids, i] = list(t, 0, 'E'); if (/^THI/.test(t[i] || '')) ids.forEach(id => M.plates.get(id).th = num(t[i + 1]) * lf); break; }
        case 'supp': {
          const [ids, i] = list(t, 0, 'J'); if (!i) break; const r = t.slice(i), k = {}, free = [];
          r.forEach((x, j) => { if (/^K[FM][XYZ]$/.test(x)) k[x] = num(r[j + 1]) * (x[1] === 'F' ? ff / lf : ff * lf); });
          if (r.includes('BUT')) r.slice(r.indexOf('BUT') + 1).forEach(x => { if (/^[FM][XYZ]$/.test(x)) free.push(x); });
          const type = Object.keys(k).length ? 'Resorte' : r.some(x => /^(ELASTIC|PLATE)$/.test(x)) ? 'Elástico' : r[0] === 'PINNED' && !free.length ? 'Articulado' : free.length === 3 && free.every(x => x[0] === 'M') ? 'Articulado' : free.length ? 'Parcial' : 'Empotrado';
          ids.forEach(id => M.supports.set(id, { type, k, free, raw: s.split(/\s+/).slice(i).join(' '), pinned: r[0] === 'PINNED' })); break;
        }
        case 'rel': { const [ids, i] = list(t, 0, 'M'); ids.forEach(id => { const m = M.members.get(id); m.rel = m.rel || {}; let e = ''; t.slice(i).forEach(x => { if (/^(START|END|BOTH)$/.test(x)) { e = x; if (!m.rel[e]) m.rel[e] = ''; } else if (e) m.rel[e] += (m.rel[e] ? ' ' : '') + x; }); }); break; }
        case 'mtype': list(t, 0, 'M')[0].forEach(id => M.members.get(id).type = sub); break;
        case 'comb': if (cur) for (let i = 0; i + 1 < t.length; i += 2) cur.items.push([t[i], num(t[i + 1])]); break;
        case 'load': {
          if (!cur) break;
          if (sub === 'jl') { const [ids, i] = list(t, 0, 'J'), f = {}; for (let j = i; j < t.length; j++) if (/^[FM][XYZ]$/.test(t[j])) f[t[j]] = num(t[j + 1]) * (t[j][0] === 'F' ? ff : ff * lf); cur.items.push({ k: 'joint', ids, f }); }
          else if (sub === 'ml') {
            const [ids, i] = list(t, 0, 'M'), q = t[i], d = /^[A-Z]+$/.test(t[i + 1] || '') ? t[i + 1] : 'Y', v = t.slice(i + 1).filter(isNum).map(num);
            const w = { UNI: ff / lf, LIN: ff / lf, TRAP: ff / lf, UMOM: ff, CON: ff, CMOM: ff * lf }[q];
            if (!w) { cur.items.push({ k: 'text', raw: s }); break; }
            const nv = { UNI: 1, UMOM: 1, CON: 1, CMOM: 1, LIN: v.length > 2 ? 3 : 2, TRAP: 2 }[q];
            cur.items.push({ k: 'member', ids, q, dir: d, v: v.map((x, j) => x * (j < nv ? w : lf)), nv });
          }
          else if (sub === 'el') { const [ids, i] = list(t, 0, 'E'); if (/^(PR|PRESSURE)$/.test(t[i] || '')) { const d = /^[A-Z]+$/.test(t[i + 1] || '') ? t[i + 1] : 'Z', v = t.slice(i + 1).filter(isNum).map(num); cur.items.push({ k: 'plate', ids, dir: d, p: v[0] * ff / lf / lf }); } else cur.items.push({ k: 'text', raw: s }); }
          else if (sub === 'tl') { const [ids, i] = list(t, 0, 'ME'); cur.items.push({ k: 'temp', ids, v: t.slice(i + 1).filter(isNum).map(num) }); }
          else if (sub !== 'raw') skip(t[0]);
          break;
        }
        case 'skip': break;
        default: skip(t.slice(0, 2).join(' '));
      }
    }

    /* Materiales definidos solo por constantes */
    for (const map of [M.members, M.plates]) for (const o of map.values()) {
      if (!o.mat && o.c) { const c = o.c, nm = c.name || (c.E ? `E = ${(c.E / 1e6).toFixed(2).replace('.', ',')} GPa` : 'Sin módulo E'); o.mat = nm; if (!M.materials.has(nm.toUpperCase())) M.materials.set(nm.toUpperCase(), { name: nm, ...c }); }
      if (o.mat && !M.materials.has(o.mat.toUpperCase())) M.materials.set(o.mat.toUpperCase(), { name: o.mat });
      delete o.c;
    }
    /* Revisión de topología */
    const used = new Set(); let bad = 0;
    for (const [id, m] of M.members) { if (!M.nodes.has(m.a) || !M.nodes.has(m.b)) { M.members.delete(id); bad++; } else { used.add(m.a); used.add(m.b); } }
    for (const [id, p] of M.plates) { if (p.n.length < 3 || p.n.some(x => !M.nodes.has(x))) { M.plates.delete(id); bad++; } else p.n.forEach(x => used.add(x)); }
    if (bad) warn(`${bad} objetos usan nudos que no existen y se omitieron.`);
    const orphan = [...M.nodes.keys()].filter(x => !used.has(x)); if (orphan.length) warn(`${orphan.length} nudos sueltos, sin barras ni placas.`);
    M.orphans = orphan;
    const seen = new Map(), dup = []; for (const [id, p] of M.nodes) { const k = p.map(c => Math.round(c * 1000)).join(); if (seen.has(k)) dup.push(id); else seen.set(k, id); }
    if (dup.length) warn(`${dup.length} nudos coinciden con otro a menos de 1 mm.`); M.dups = dup;
    const ns = [...M.members.values()].filter(m => !m.sec).length; if (ns) warn(`${ns} barras sin sección asignada.`);
    const nt = [...M.plates.values()].filter(p => !p.th).length; if (nt) warn(`${nt} placas sin espesor asignado.`);
    if ([...M.sections.values()].some(x => x.approx)) warn('Hay perfiles de tabla: su silueta y su área se estiman a partir del nombre.');
    if (M.solids) warn(`${M.solids} elementos sólidos no se dibujan.`);
    if (M.skipped.size) warn('Comandos no interpretados: ' + [...M.skipped.keys()].slice(0, 12).join(', ') + '.');
    if (!M.unit) M.unit = [ff, lf];
    return M;
  }
  root.parseStaad = parseStaad;
  if (typeof module !== 'undefined') module.exports = parseStaad;
})(typeof window !== 'undefined' ? window : globalThis);
