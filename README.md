# STAAD Viewer

Browser viewer for STAAD.Pro structural models (`.std`), with views, object selection and results in the style of SAP2000.

## Use

Open `index.html` in a browser with WebGL and find a `.std` file on your computer with **Open** (`Ctrl O`), or drop it on the window. **Open sample model** loads an invented industrial building to try the viewer. The file is read in the browser and is not sent to any server.

An internet connection is needed, because three.js 0.147 and the fonts load from a CDN.

## What it does

- One, two or four views in 3D, plan or elevation, moving plane by plane.
- Extruded sections, labels, local axes, supports, and loads by case or combination.
- **Search** (`Ctrl K`): numbers, ranges, sections, groups, load cases and commands.
- **View cube** in 3D: click a face, edge or corner to orient the model.
- Explorer with filter, colors, and an eye to hide or show each section, group or material. Pointing at a row highlights its objects.
- The object a click would take is highlighted under the cursor.
- Light, dark or system theme.
- Selection by click, window, cutting line, number, group, section or plane.
- **Loads** menu to choose each case or combination and see it drawn on the model.
- **Results** menu (`F8`): axial force, shears, torsion, moments, deformed shape and reactions, with the presentation and signs of SAP2000. Right-clicking a diagram opens the diagrams for that member, with values by position. Reactions appear as arrows, at each joint, or in a table that can be copied to Excel.
- **Envelopes** (`F9`): maximum and minimum of all combinations, a range of them, or the load cases, with the combination that produces each value. Combinations that cannot be solved, such as those with response spectra, are left out and counted on screen.
- **Governing cases**: any number of combinations reduces to the maximum and minimum of P, V2, V3, T, M2 and M3, each with the concurrent forces of the same combination at the same section, plus the largest resultant moment for columns with axial force. By section, group, member or support, and also as cases to draw on the model.
- Tables of forces by member and of reactions, ready to copy to Excel.
- **Export** (`Ctrl P`): high-resolution image, copy to the clipboard, or a report with views, tables and member diagrams to print or save as PDF.
- Home button to return to the initial view, without selection or loads.
- **Isolate** the selection to see only those objects, and show everything again.
- Copy the selection as a STAAD list or as a table.

The help menu lists the mouse and keyboard controls.

## Files

| File | Contents |
|---|---|
| `index.html` | Page |
| `visor.css` | Styles |
| `visor.js` | Views, drawing and selection |
| `analisis.js` | Linear static analysis, independent of the viewer |
| `pruebas.js` | Comparison of the analysis with exact solutions (`node pruebas.js`) |
| `ejemplo.js` | Sample model |
| `staad-parser.js` | `.std` reader, independent of the viewer |

The reader also works in Node and returns the model in meters and kN:

```js
const parseStaad = require('./staad-parser.js');
const model = parseStaad(text);
```

## Limits

- It does not edit the model.
- The `.std` file does not store results: the viewer computes them with a linear static analysis. Compare them with STAAD or SAP2000 before using them in a design.
- It does not solve response spectra, static seismic loads, SRSS or ABS combinations, P-delta or continuous elastic supports, and it does not show plate stresses.
- It does not read `REPEAT` in coordinates, solid elements or `MEMBER OFFSET`.
- The outline and properties of table shapes (W, IPE, HSS) are estimated from the name, except for the inertias and areas of the shapes in the sample model, taken from AISC.
- With `SET Z UP`, beams are drawn by default with `YD` vertical, as in SAP2000. The local axis in STAAD can be different; change it in **View > YD depth**.

## Models

Model files are excluded in `.gitignore` so that project data is not published.
