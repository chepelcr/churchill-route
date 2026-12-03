# La Municipalidad y la Clínica San Rafael

Reel de dos lugares nuevos del puerto, grabado dentro del juego.

## Texto (Facebook e Instagram)

```text
🏥🏛️ Dos cuadras del puerto. Un túnel y tres portones corredizos.

En el próximo recorrido de La Ruta del Churchill, bajamos en moto por el túnel que imaginamos bajo la Municipalidad, en el antiguo OIJ, y salimos a Avenida 2. En la Clínica San Rafael se ven la galería de arcos con piso de mosaico, el muro de colores del Paseo y el adoquín de Calle 9.

Los portones de la Clínica se corren solos al acercarte. Entrá por Avenida 2, salí por Calle 13, volvé a entrar por el Paseo y salí otra vez por Avenida 2.

¿Cuál de las dos reconociste primero? Contanos en los comentarios. 👇

Recorré el puerto en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #PuertoDePuntarenas #CostaRica #HechoEnCostaRica
```

## Guion de 30 segundos

| Tiempo | Imagen y montaje | Locución |
| --- | --- | --- |
| 00:00–00:01.4 | Abrí en movimiento sobre Calle 9. Marca de Pacific Code Labs y barquito de carga sobre la toma. | «Dos cuadras. Tres portones.» |
| 00:01.4–00:03.5 | Pasada de norte a sur sobre Calle 9. Fachada, jardines y bandera de la Municipalidad. | «La Municipalidad, en el antiguo OIJ.» |
| 00:03.5–00:09.1 | La moto gira desde Calle 11 y toma la rampa al borde de la acera. En una toma continua, la cámara desciende desde arriba a una vista de seguimiento detrás de la moto, pasa junto a las celdas y vuelve a la cenital al salir por Avenida 2. | «Bajá por el túnel y salí a Avenida Dos.» |
| 00:09.1–00:10.7 | Barrido de oeste a este por la Clínica San Rafael y su muro de colores. | «En San Rafael, el muro del Paseo.» |
| 00:10.7–00:12.2 | Patio de la Clínica. Mostrá el piso de mosaico bajo la galería de arcos. | «Y sus arcos con piso de mosaico.» |
| 00:12.2–00:13 | Detalle del adoquín hexagonal de Calle 9. Cortá a la moto. | «Calle Nueve.» |
| 00:13–00:28 | Una sola toma en moto. Acelerá los enlaces y dejá a velocidad normal la apertura y el cruce de cada portón. Los rótulos cambian antes de cada cruce. | «Entrá por Avenida Dos. Salí por Calle Trece. Volvé a entrar por el Paseo. Salí otra vez por Avenida Dos.» |
| 00:28–00:30 | Cierre con «Date una vuelta por el puerto» y `churchill.jcampos.dev`. Bajá la música y dejá oír las olas. | Olas del juego. |

## La pieza

- **Montaje en Remotion Studio.** `ClinicaMunicipalidad30` dura exactamente 30 s, en vertical a 1080 × 1920 y 30 fps. La vista previa usa los rótulos, la música tropical y las olas del juego. La perspectiva del túnel se grabó con la cámara de desarrollo.
- **Fuente editable.** [Composición](source/2026-11-29-clinica-y-municipalidad/reel-30.jsx), [captura en Vite](source/capture-clinica-municipalidad.mjs) y [ajuste de velocidad de la moto](source/2026-11-29-clinica-y-municipalidad/retime-portones.mjs). El ajuste usa los tiempos de los cuatro cruces que imprime la captura.
- **Proyecto local.** En `trailer/publicaciones/clinica-municipalidad/reel/`, copiá `reel-30.jsx` y `reel-30-portones.json` a `src/`, las tomas a `public/video/reel-30/` y los audios a `public/musica/`. Abrí `npx remotion studio src/reel-30.jsx`.
