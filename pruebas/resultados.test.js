/* node --test */
const test = require('node:test'), assert = require('node:assert/strict'), parse = require('../staad-results.js');
const caso = (u, filas) => `   MEMBER END FORCES    STRUCTURE TYPE = SPACE
   ALL UNITS ARE -- ${u}     (LOCAL )
 MEMBER  LOAD  JT     AXIAL   SHEAR-Y  SHEAR-Z   TORSION     MOM-Y      MOM-Z
${filas}`;

test('fuerzas de extremo, con caso repetido sin número de barra y salto de página', () => {
  const r = parse(caso('KN   METE', `       7    1     3      1.00     2.00     3.00     4.00     5.00     6.00
${caso('KN   METE', '                  4     -1.00    -2.00    -3.00    -4.00     7.00     8.00')}
            2     3     10.00     0.00     0.00     0.00     0.00     0.00
                  4    -10.00     0.00     0.00     0.00     0.00     0.00`));
  assert.deepEqual(r.loads.get('1').F.get(7), { a: 3, b: 4, v: [1, 2, 3, 4, 5, 6, -1, -2, -3, -4, 7, 8] });
  assert.equal(r.loads.get('2').F.get(7).v[0], 10); assert.deepEqual(r.warnings, []);
});
test('convierte unidades recortadas a cuatro letras', () => {
  const v = parse(caso('POUN INCH', `  1  1  1  1000.00 0.00 0.00 0.00 0.00 1000.00\n        2  0.00 0.00 0.00 0.00 0.00 0.00`)).loads.get('1').F.get(1).v;
  assert.ok(Math.abs(v[0] - 4.4482216) < 1e-9); assert.ok(Math.abs(v[5] - .11298483) < 1e-7);
});
test('separa columnas pegadas por el signo y descarta las que no se pueden separar', () => {
  const r = parse(caso('KN METE', `  1  1  1  1.00-12345.67 0.00 0.00 0.00 0.00\n        2  0.00 0.00 0.00 0.00 0.00 0.00\n  2  1  1  1.0012345.67 0.00 0.00 0.00 0.00`));
  assert.equal(r.loads.get('1').F.get(1).v[1], -12345.67); assert.equal(r.loads.get('1').F.has(2), false); assert.match(r.warnings[0], /no se pudieron leer/);
});
test('desplazamientos en cm, reacciones y esfuerzos de placa', () => {
  const r = parse(`   JOINT DISPLACEMENT (CM   RADIANS)    STRUCTURE TYPE = SPACE
 JOINT  LOAD   X-TRANS   Y-TRANS   Z-TRANS   X-ROTAN   Y-ROTAN   Z-ROTAN
     5    1    2.0000    0.0000    0.0000    0.0010    0.0000    0.0000
   ************** END OF LATEST ANALYSIS RESULT **************
   SUPPORT REACTIONS -UNIT KN   METE    STRUCTURE TYPE = SPACE
 JOINT  LOAD   FORCE-X   FORCE-Y   FORCE-Z     MOM-X     MOM-Y     MOM Z
     5    1    1.00    2.00    3.00    0.00    0.00    0.00
   ELEMENT STRESSES    FORCE,LENGTH UNITS= KN   METE
 ELEMENT  LOAD       SQX        SQY         MX         MY        MXY
                    VONT       VONB        SX         SY        SXY
                   TRESCAT    TRESCAB
      9     1       1.00       2.00       3.00       4.00       5.00
                    9.00      10.00       6.00       7.00       8.00
                    0.00       0.00
        TOP : SMAX=      1.00 SMIN=      1.00 TMAX=      1.00 ANGLE=   1.0`).loads.get('1');
  assert.deepEqual(r.U.get(5), [.02, 0, 0, .001, 0, 0]); assert.deepEqual(r.R.get(5).slice(0, 3), [1, 2, 3]); assert.deepEqual(r.P.get(9), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 2]);
});
