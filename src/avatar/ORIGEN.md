# De dónde salen los avatares

La gente del puerto y tu personaje son los avatares de **Tsuru Account**: el mismo pixel art,
las mismas piezas y las mismas reglas. Así un perfil armado aquí se ve igual allá el día
que existan las cuentas (LRC-R26-02), y viceversa.

## La fuente

| | |
|---|---|
| repositorio | `chepelcr/tsuru-design-system` (privado, mismo dueño que este juego) |
| commit | `8a63da5` (2026-10-30, «Altura and peso sliders; one editor category at a time») |
| archivos | `src/avatar/compose.ts`, `src/avatar/schema.ts`, `src/avatar/catalog.json`, `src/pixel/raster.ts` |
| licencia | `UNLICENSED` en su `package.json`: no es software libre, es código propio que el dueño reutiliza en otro producto suyo |
| catálogo | SHA-256 `6cd6da707e59da4e8fe21a07b29d52e0762650c7ae4aaba49aef22656923abad`, fijado en `src/assets/avatars.json → source` |

## Cómo se portó

1. Se transpiló con el `tsc` del propio Tsuru, conservando los comentarios:
   `tsc --target ES2022 --module ESNext --moduleResolution bundler --resolveJsonModule
   --removeComments false --skipLibCheck` sobre los tres `.ts`.
2. Se ajustaron las importaciones: `./catalog.json` con `with { type: "json" }` (lo exige
   Node, que carga estos módulos en las herramientas) y `../pixel/raster` → `./raster.js`.
3. `catalog.json` se copió **byte por byte**.
4. A `compose.js` se le agregaron dos cosas, marcadas `CHURCHILL:` en el código:
   - **el canal de partes** (`composeAvatar(perfil, { parts: true })` → `sprite.parts`):
     qué parte del cuerpo pintó cada celda (`tags`) y la capa propia de cada parte
     (`layers`), escritos al dibujar. Es lo que necesita el tallado en vóxeles: de lado,
     Tsuru pinta el torso encima del brazo cercano, así que el dibujo terminado no puede
     decir dónde está ese brazo;
   - **`outline: false`**: sin la tinta del contorno y con el mismo marco, para que una
     celda quede en la misma fila y columna con contorno o sin él.

   Además, de último, lo propio de un artista del puerto (`performers.js`: DJ Urtech). Sin `profile.performer` no pinta nada.

   Para eso, `put` es el único que escribe en la cuadrícula (dos bucles que escribían
   directo ahora pasan por él) y la geometría le pone `id` a cada brazo y pierna. Los
   rasgos de la cara (ojos, boca, rubor) son una parte propia, `face`: en vóxeles pintan
   sólo la cara de frente, y la de lado no los repite.
   Nada de eso cambia un píxel.

## La compuerta

`pnpm smoke:avatar` arma las fuentes TypeScript de Tsuru con el esbuild que ya trae Vite
y compara, celda por celda, el port contra el original: los perfiles de ejemplo, uno por
cada pieza del catálogo, los extremos de altura y peso y 120 al azar, en las cuatro
vistas, de pie y sentado, en todos los cuadros (11 072 cuadros). Después prueba lo que el
juego agregó. Si las fuentes de Tsuru no están al lado (`../Tsuru-CR/fe/design-system`,
o `TSURU_DS=…`), la paridad se salta y lo dice.

## Para volver a portar

Cuando Tsuru cambie el avatar, se repite el procedimiento entero sobre el commit nuevo,
se vuelven a aplicar las marcas `CHURCHILL:` (son pocas y están todas en `compose.js`),
se actualizan el commit y el SHA-256 aquí y en `src/assets/avatars.json → source`, y
`pnpm smoke:avatar` tiene que salir verde. El juego nunca importa de `tsuru/` directo:
todo pasa por `src/avatar/index.js`, así que nadie más se entera.
