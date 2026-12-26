/* Modelo de ejemplo: nave de acero con entrepiso. Es inventado y no corresponde a ningún proyecto.
   Devuelve el texto de un archivo .std para que pase por el mismo lector que cualquier otro. */
(function (root) {
  root.modeloEjemplo = function () {
    const nudos = [], barras = [], placas = [], id = new Map(), g = { COL: [], VIG: [], CUB: [], CORREA: [], ARR: [], ENT: [] };
    const nudo = (x, y, z) => { const k = [x, y, z].join(); if (!id.has(k)) { id.set(k, id.size + 1); nudos.push(`${id.size} ${x} ${y} ${z}`); } return id.get(k); };
    const barra = (grupo, a, b) => { barras.push(`${barras.length + 1} ${a} ${b}`); g[grupo].push(barras.length); };
    const LUZ = 20, SEP = 6, EJES = 7, ALERO = 8, CUMBRE = 10.5, PISO = 4, VANOS = 2;
    const techo = x => +(ALERO + (CUMBRE - ALERO) * (1 - Math.abs(x - LUZ / 2) / (LUZ / 2))).toFixed(3);
    const xs = [0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20];

    for (let i = 0; i < EJES; i++) {
      const z = i * SEP;
      for (const x of [0, LUZ]) { barra('COL', nudo(x, 0, z), nudo(x, PISO, z)); barra('COL', nudo(x, PISO, z), nudo(x, ALERO, z)); }
      for (let j = 0; j + 1 < xs.length; j++) barra('CUB', nudo(xs[j], techo(xs[j]), z), nudo(xs[j + 1], techo(xs[j + 1]), z));
    }
    for (let i = 0; i + 1 < EJES; i++) {
      const z = i * SEP;
      for (const x of xs) barra('CORREA', nudo(x, techo(x), z), nudo(x, techo(x), z + SEP));
      for (const x of [0, LUZ]) barra('VIG', nudo(x, PISO, z), nudo(x, PISO, z + SEP));
    }
    for (const z of [0, (EJES - 2) * SEP]) {
      for (const x of [0, LUZ]) for (const [a, b] of [[0, PISO], [PISO, ALERO]]) { barra('ARR', nudo(x, a, z), nudo(x, b, z + SEP)); barra('ARR', nudo(x, b, z), nudo(x, a, z + SEP)); }
      for (let j = 0; j + 2 < xs.length; j += 2) { barra('ARR', nudo(xs[j], techo(xs[j]), z), nudo(xs[j + 2], techo(xs[j + 2]), z + SEP)); barra('ARR', nudo(xs[j + 2], techo(xs[j + 2]), z), nudo(xs[j], techo(xs[j]), z + SEP)); }
    }
    /* Entrepiso en los primeros vanos, con columnas intermedias y losa de placas de 2,5 × 2 m */
    const primeraViga = VANOS + 1;
    for (let i = 0; i < primeraViga; i++) {
      const z = i * SEP;
      for (const x of [5, 10, 15]) barra('COL', nudo(x, 0, z), nudo(x, PISO, z));
      for (let j = 0; j + 1 < xs.length; j++) barra('ENT', nudo(xs[j], PISO, z), nudo(xs[j + 1], PISO, z));
    }
    for (let j = 0; j + 1 < xs.length; j++) for (let k = 0; k < VANOS * 3; k++) { const z = k * 2; placas.push([nudo(xs[j], PISO, z), nudo(xs[j + 1], PISO, z), nudo(xs[j + 1], PISO, z + 2), nudo(xs[j], PISO, z + 2)]); }

    /* Listas de STAAD, con continuación «-» cada 14 números */
    const lista = (a, fin = '', ini = '') => { const l = []; for (let i = 0; i < a.length; i += 14) l.push(a.slice(i, i + 14).join(' ') + (i + 14 < a.length ? ' -' : ' ' + fin)); return ini + l.join('\n'); };
    const n0 = 1001;
    const base = [...id].filter(([k]) => k.split(',')[1] === '0').map(([, v]) => v), alero = [...id].filter(([k]) => { const [x, y] = k.split(','); return +y === ALERO && +x === 0; }).map(([, v]) => v);
    const colX0 = g.COL.filter(i => { const a = +barras[i - 1].split(' ')[1]; return nudos[a - 1].split(' ')[1] === '0'; });
    const losa = `${n0} TO ${n0 + placas.length - 1}`;
    return `STAAD SPACE
START JOB INFORMATION
JOB NAME Nave de ejemplo
END JOB INFORMATION
UNIT METER KN
JOINT COORDINATES
${nudos.join(';\n')};
MEMBER INCIDENCES
${barras.join(';\n')};
ELEMENT INCIDENCES SHELL
${placas.map((p, i) => `${n0 + i} ${p.join(' ')};`).join('\n')}
START GROUP DEFINITION
MEMBER
${lista(g.COL, '', '_COLUMNAS ')}
${lista(g.CUB, '', '_CUBIERTA ')}
${lista(g.CORREA, '', '_CORREAS ')}
${lista(g.ARR, '', '_ARRIOSTRAMIENTO ')}
${lista(g.ENT, '', '_ENTREPISO ')}
END GROUP DEFINITION
ELEMENT PROPERTY
${losa} THICKNESS 0.15
DEFINE MATERIAL START
ISOTROPIC STEEL
E 2.05e+008
POISSON 0.3
DENSITY 76.8195
ISOTROPIC CONCRETE
E 2.17185e+007
POISSON 0.17
DENSITY 23.5616
END DEFINE MATERIAL
MEMBER PROPERTY AMERICAN
${lista(g.COL, 'TABLE ST W14X61')}
${lista(g.CUB, 'TABLE ST W16X40')}
${lista(g.ENT, 'TABLE ST W18X50')}
${lista(g.VIG, 'TABLE ST W12X26')}
${lista(g.CORREA, 'TABLE ST W8X18')}
${lista(g.ARR, 'TABLE ST HSS4X4X0.25')}
CONSTANTS
MATERIAL STEEL MEMB 1 TO ${barras.length}
MATERIAL CONCRETE MEMB ${losa}
SUPPORTS
${lista(base, 'PINNED')}
MEMBER RELEASE
${lista(g.CORREA, 'START MY MZ')}
${lista(g.CORREA, 'END MY MZ')}
MEMBER TRUSS
${lista(g.ARR, '')}
LOAD 1 LOADTYPE Dead TITLE CARGA MUERTA
SELFWEIGHT Y -1
ELEMENT LOAD
${losa} PR GY -2.5
LOAD 2 LOADTYPE Live TITLE CARGA VIVA ENTREPISO
ELEMENT LOAD
${losa} PR GY -5
LOAD 3 LOADTYPE Roof Live TITLE VIVA DE CUBIERTA
MEMBER LOAD
${lista(g.CUB, 'UNI GY -3')}
LOAD 4 LOADTYPE Wind TITLE VIENTO X
MEMBER LOAD
${lista(colX0, 'UNI GX 4.2')}
JOINT LOAD
${lista(alero, 'FX 12')}
LOAD COMB 5 1.4D
1 1.4
LOAD COMB 6 1.2D + 1.6L + 0.5LR
1 1.2 2 1.6 3 0.5
LOAD COMB 7 1.2D + 1.0W + 1.0L
1 1.2 2 1.0 4 1.0
LOAD COMB 8 0.9D + 1.0W
1 0.9 4 1.0
PERFORM ANALYSIS
FINISH
`;
  };
  if (typeof module !== 'undefined') module.exports = root.modeloEjemplo;
})(typeof window !== 'undefined' ? window : globalThis);
