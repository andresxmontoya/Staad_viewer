# Visor STAAD

Visor de modelos estructurales de STAAD.Pro (`.std`) en el navegador, con vistas y selección de objetos al estilo de SAP2000.

## Uso

Abra `index.html` en un navegador con WebGL y busque un archivo `.std` en el PC con **Abrir** (`Ctrl O`), o arrástrelo a la ventana. **Ver modelo de ejemplo** abre una nave inventada para probar el visor. El archivo se lee en el propio navegador y no se envía a ningún servidor.

Se necesita conexión a internet, porque three.js 0.147 y las fuentes se cargan desde una CDN.

## Qué hace

- 1, 2 o 4 ventanas en 3D, planta o alzado, con avance plano por plano.
- Secciones extruidas, rótulos, ejes locales, apoyos y cargas por caso o combinación.
- **Buscador** (`Ctrl K`): números, rangos, secciones, grupos, casos de carga y comandos.
- **Cubo de vistas** en 3D: clic en una cara, arista o esquina para orientar el modelo.
- Explorador con filtro, colores y un ojo para ocultar o mostrar cada sección, grupo o material. Al pasar por un renglón se señalan sus objetos.
- Al pasar el cursor por el modelo se resalta el objeto que tomaría el clic.
- Tema claro, oscuro o el del sistema.
- Selección por clic, ventana, línea de corte, número, grupo, sección o plano.
- Menú **Cargas** para elegir cada caso o combinación y verlo dibujado en el modelo.
- Botón de la casa para volver a la vista inicial, sin selección ni cargas.
- **Aislar** la selección para ver solo esos objetos, y volver a ver todo.
- Copia de la selección como lista de STAAD o como tabla.

El menú de ayuda lista los controles de ratón y teclado.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | Página |
| `visor.css` | Estilos |
| `visor.js` | Ventanas, dibujo y selección |
| `ejemplo.js` | Modelo de ejemplo |
| `staad-parser.js` | Lector de `.std`, independiente del visor |

El lector también funciona en Node y devuelve el modelo en metros y kN:

```js
const parseStaad = require('./staad-parser.js');
const modelo = parseStaad(texto);
```

## Límites

- No muestra resultados del análisis ni edita el modelo.
- No lee `REPEAT` en coordenadas, elementos sólidos ni `MEMBER OFFSET`.
- La silueta y el área de los perfiles de tabla (W, IPE, HSS) se estiman por el nombre.
- Con `SET Z UP`, las vigas se dibujan por defecto con `YD` vertical, como en SAP2000. En STAAD el eje local puede ser distinto; se cambia en **Vista > Peralte YD**.

## Modelos

Los archivos de modelos están excluidos en `.gitignore` para no publicar datos de proyectos.
