# De dónde salen los avatares

La gente del puerto y tu personaje son los avatares de **Tsuru Account**: el mismo dibujo, el mismo cuerpo en 3D y el
mismo paso. Desde el 2026-12-25 no hay dos copias: todo eso vive en el paquete `@chepelcr/tsuru-design-system`, y el juego
y Tsuru Account lo consumen igual.

## Qué es de quién

| del paquete | del juego (`src/avatar/`) |
|---|---|
| el catálogo y el perfil (`catalog`, `normalizeAvatar`) | quién sale al azar y con qué ropa (`random.js`, `people.js`) |
| el dibujo en pixel art (`composeAvatar`) | la ropa que se compra o se gana: su dibujo es data (`avatars.json → wear`, `performers`; `football.json → kits`) y `art.js` la registra |
| el tallado en vóxeles, los huesos, el paso, la silla de ruedas, lo que se lleva en la mano y los trajes | los precios y qué se equipa (`holiday.js`) |
| la capa de Three.js y «ver en 3D» | el horneado del lienzo 2D (`bake2d.js`), los bustos (`busts.js`), el reparto del pesebre (`nativityCast.js`) |
| sus medidas (`TUNING`, antes en `avatars.json`) | el worker que talla (`worker.js`), que registra la misma ropa |

El juego importa **siempre** de `src/avatar/index.js`, nunca del paquete directo: así la ropa ya está registrada cuando
alguien dibuja.

## El paquete viaja en el repositorio

`vendor/tsuru-design-system-0.8.2.tgz` es lo que sale de `pnpm pack` en `chepelcr/tsuru-design-system`. GitHub Packages pide un
token hasta para un paquete público, y así el juego se arma en cualquier lado sin él. El catálogo tiene el SHA-256
`ebfa1352a45cdcf395be84eb37edf469be6919a886d695213be6fad0903d2acf`, fijado con la versión en `avatars.json → source`.

## Para traer uno nuevo

La capa 3D llama a `adjustPose` (si se le pasa) después del paso y antes de que las manos sujeten objetos: ahí entran los
gestos del juego (`gestures.js`: el saludo, los brazos en la feria, las gradas). Hasta la 0.6.0 era un parche de pnpm; desde la
0.7.0 es del paquete, igual que `mood` (`happy` sonríe, `joy` se ríe con los ojos cerrados), que el juego pone al vestir a alguien.

1. En el paquete: el cambio, `pnpm test && pnpm build`, subir la versión y `pnpm pack`.
2. Aquí: copiar el `.tgz` a `vendor/` con su versión, `pnpm add ./vendor/tsuru-design-system-<versión>.tgz`, y actualizar
   `avatars.json → source` y este archivo.
3. `pnpm shot:avatars` (también con `-- --people` y `-- --gait`) antes y después, comparadas con `tools/png-diff.mjs`: si el
   cambio no era del dibujo, salen idénticas. Después, `pnpm smoke:avatar`.
