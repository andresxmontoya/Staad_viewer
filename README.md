# Visor STAAD

Visor de modelos estructurales de STAAD.Pro (`.std`) en el navegador, con vistas y selección de objetos al estilo de SAP2000.

## Uso

Abra `index.html` en un navegador con WebGL y elija un archivo `.std`, o arrástrelo a la ventana. El archivo se lee en el propio navegador y no se envía a ningún servidor.

Se necesita conexión a internet, porque three.js 0.147 y las fuentes se cargan desde una CDN.

## Qué hace

- 1, 2 o 4 ventanas en 3D, planta o alzado, con avance plano por plano.
- Secciones extruidas, rótulos, ejes locales, apoyos y cargas por caso o combinación.
- Selección por clic, ventana, línea de corte, número, grupo, sección o plano.
- Menú **Cargas** para elegir cada caso o combinación y verlo dibujado en el modelo.
- Menú **Resultados**: diagramas de fuerza axial, cortantes, torsión y momentos en barras; momentos y esfuerzos en placas; reacciones y deformada, por caso o combinación.
- Botón de la casa para volver a la vista inicial, sin selección ni cargas.
- Copia de la selección como lista de STAAD o como tabla.

El menú de ayuda lista los controles de ratón y teclado.

## Resultados del análisis

El `.std` es solo la entrada. Las fuerzas se leen del `.ANL` que escribe STAAD.Pro, siempre que el modelo tenga comandos `PRINT`. Ponga estas líneas después de `PERFORM ANALYSIS` y antes de `FINISH`, con los números de sus casos básicos, y corra el análisis:

```
LOAD LIST 1 TO 11
UNIT KN METER
PRINT JOINT DISPLACEMENTS
PRINT SUPPORT REACTION
PRINT MEMBER FORCES
PRINT ELEMENT STRESSES
```

Abra primero el `.std` y después el `.ANL`, o arrastre los dos juntos. **Resultados > Cómo sacarlos de STAAD** da las líneas ya escritas para el modelo abierto.

- Las combinaciones se calculan sumando los casos básicos con sus factores, como `LOAD COMB`. Las `SRSS` y `ABS` solo se muestran si vienen en el `.ANL`.
- Entre los extremos de una barra, el diagrama sale del equilibrio: fuerzas de extremo de STAAD, cargas de barra del `.std` y el resto como carga uniforme (peso propio). Si no cierra, la vista avisa que el trazo es aproximado.
- Un caso de espectro no tiene signo; en combinaciones se respetan los signos de STAAD y se traza una recta entre extremos.
- El formato del `.ANL` está probado con archivos sintéticos, todavía no con uno real de STAAD.

**Archivo > Abrir el pórtico de prueba** muestra un ejemplo cuyas fuerzas no salen de STAAD.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | Página |
| `visor.css` | Estilos |
| `visor.js` | Ventanas, dibujo y selección |
| `staad-parser.js` | Lector de `.std`, independiente del visor |
| `staad-results.js` | Lector de `.ANL`, independiente del visor |
| `ejemplo.js` | Pórtico de prueba con resultados |
| `pruebas/` | Pruebas del lector de resultados: `node --test pruebas/` |

El lector también funciona en Node y devuelve el modelo en metros y kN:

```js
const parseStaad = require('./staad-parser.js');
const modelo = parseStaad(texto);
```

## Límites

- No corre el análisis ni edita el modelo.
- De las placas se leen los valores en el centro, no en los nudos.
- No lee `REPEAT` en coordenadas, elementos sólidos ni `MEMBER OFFSET`.
- La silueta y el área de los perfiles de tabla (W, IPE, HSS) se estiman por el nombre.
- Con `SET Z UP`, las vigas se dibujan por defecto con `YD` vertical, como en SAP2000. En STAAD el eje local puede ser distinto; se cambia en **Vista > Peralte YD**.

## Modelos

Los archivos de modelos están excluidos en `.gitignore` para no publicar datos de proyectos.
