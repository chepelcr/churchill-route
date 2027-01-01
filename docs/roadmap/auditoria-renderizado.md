# Qué sigue dibujando La Ruta del Churchill

> Este documento conserva el diagnóstico inicial de main. Para probar la versión posterior de desarrollo, consultar la [guía de pruebas de fase 0](pruebas-fase-0.md).

**Corte del 30 de diciembre de 2026** · [Aplicación en main](https://github.com/chepelcr/churchill-route/tree/6d97b4ae66e873da00c4c29db26a6145f284efbc) · [Auditoría de Vida Porteña](vida-portena-fase-0.md) · [Mediciones](../evidencia/vida-portena-fase-0/)

**Conviene omitir la pintura de las piscinas cuando la cámara 3D solo reúne modelos en un lienzo de un píxel.** Mantener el agua que se ve en el mapa y el recorte que abre los vasos en la textura del terreno. Separar el trabajo de retirar la vieja poza del Faro del de unificar la doble pintura de los tanques del Parque Marino. Cada uno tiene dependencias distintas.

## 1. Qué dibuja cada capa

| Situación | Recorrido en `src/render/` | Qué se perdería al quitarlo |
|---|---|---|
| Calidad baja, `?render=2d` o fallo de WebGL2 | `Renderer.js` → `canvas2d.js` → `c2d/*` | Suelo, edificios, vehículos, agua, gente, clima e interfaz del mapa. Es la ruta que permite conducir sin WebGL2. |
| Mapa en media y alta | `Renderer.js` → `three/index.js:drawMixed` y `sink3d.js`. Canvas dibuja el suelo, Three superpone los volúmenes y otro Canvas termina la composición. | Calles, sombras, agua recortada, elementos planos y HUD. Las rutinas de Canvas también entregan cuerpos, aparejos, personas, árboles y luces a Three. |
| Cámara a pie, tomas en perspectiva y transiciones | `three/ground.js` pinta texturas cercanas. `three/terrain.js` completa el paisaje. `three/sea.js` construye agua, paredes y fondos. | Texturas y huecos que dejan ver las piscinas. La cámara puede cambiar incluso al venir del mapa 2D. |
| Recolección de modelos | `three/collect.js:collectAround` monta el receptor 3D sobre un Canvas de 1 × 1. `c2d/gfx.js:flatUnseen` reconoce esta superficie. | Se necesita la entrega de modelos y sus transformaciones. Aquí sí se descartan los píxeles planos. |
| Pixi de hitos | `Renderer.js:43–81,136–145`, `pixi/index.js`, `pixi/scene.js` | Opción explícita `?pixi` o preferencia antigua. El registro de hitos migrados está vacío. Revisar aparte el arranque y el visor. |

**El destino de los píxeles determina qué trabajo se puede omitir.** Tanto la generación de textura como la recolección llaman al compositor con `collect: true`. Retornar por ese indicador, por `sink3d()` o simplemente por tener Three activo borraría partes visibles. Limitar la salida temprana a pintores planos sin entregas al receptor. Validar nuevos contenidos si la receta incorpora volúmenes algún día.

La selección del mapa sale de `src/assets/effects.json` y `Renderer.js`. Las preferencias `auto` y `full` en la URL se interpretan como 3D. La calidad media y alta reclaman los modelos del mapa entero. Parte de los comentarios de arquitectura todavía describe la migración por zonas. `worldRenderZones.js` conserva consumidores para rótulos y rutas de cámara. `?canvas` selecciona 2D. El avatar y las vistas especiales pueden requerir Three por su cuenta.

## 2. Las piscinas, de los datos a los píxeles

### Balneario del Faro

**Hay dos vasos físicos y dos zonas de profundidad.** `tools/shot-punta-preview.mjs:459–489` traduce los polígonos de `content/world/punta.json`, retira la entrada antigua de mar y elimina `manifest.balneario`. Mantiene el hito. El contador del generador incluye las dos zonas bajo el nombre «piscinas». En el mundo cargado, `WORLD2D.BALNEARIO` es falso y `src/domain/pools.js:12–25` excluye las zonas al crear los vasos.

| Elemento | Decisión y evidencia |
|---|---|
| Poza conectada al mar, lancha y bañistas antiguos | Inactivos con el mundo publicado. Seguir `src/render/c2d/ground.js:95`, `water.js:391–431,462–508` y `src/game/spawns.js:874`. El editor y las pruebas todavía conocen el formato en `churchill/world/service/editor_patch.py` y `tests/test_world_editor_patch.py`. Antes de retirar ese recorrido, probar un mapa anterior y definir si el editor debe convertirlo. |
| Borde, plataforma, tres paredes, jardinera, velo horario y bañistas vigentes | Conservar. `c2d/punta.js:743–805` ordena los rellenos y aplica el velo en modo `source-atop` sobre la textura. `game/spawns.js:903` toma las piscinas nuevas. El hito participa en otras funciones, incluido el ambiente sonoro de `game/physics.js`. |
| Agua 2D | `c2d/pools.js:paintPool` recorta por el contorno y usa gradiente, oleaje y reflejos de fondo de `water.js`. Eliminar todo el archivo de agua rompería esta ruta. |
| Agua mixta y en perspectiva | En el mapa, `sea.paintOnMap` produce una lámina que `c2d/seaSheet.js` copia dentro del vaso, con pared y fondo desplazado. En la textura, `destination-out` abre el hueco. En la escena, `three/sea.js:buildPool` usa la geometría común, el fondo, las paredes y el material del agua. |
| Accesorios del diseño anterior | En el mundo actual, con `simple: true` para el balneario, las listas `fun`, `props`, `roofs` y `rotondas` están vacías. `paintFun` y `paintRoof` son candidatos a aislar para mapas antiguos. Eliminar sus llamadas no ahorra dibujo en el mapa medido. |

Hay un riesgo de mantenimiento en `src/domain/pools.js:16`. La condición `p.pts.length < 60` decide si el vaso entero es poco profundo. Redensificar el mismo contorno podría cambiar su profundidad. Introducir una propiedad semántica con lectura compatible y pruebas de profundidad, bordes y jardinera antes de simplificar polígonos. Cualquier cambio de datos debe pasar por el generador.

### Parque Marino del Pacífico

Aquí se ve la superposición. En `c2d/landmarks.js:321–345`, `drawMarinePark` llama a `drawPool` por cada uno de cinco puntos. El intérprete de `c2d/sceneShapes.js` usa `src/assets/world-props.json → scenes.pool` para dibujar el entorno y una elipse con brillos animados (`pool-water`). Luego `paintPool` pinta o recorta cada tanque con un polígono de 40 vértices. `TANK_VIEW` es infinita y, una vez admitido el hito, se procesan todos los tanques.

Para **probar una retirada temporal** en Chromium se generó primero la geometría y después se cambió la receta solo en memoria. Se comparó el hito aislado contra sí mismo y contra la variante, con un lienzo de 960 × 640, escala 1 y tres instantes fijos. La prueba de textura usa el pintor de Canvas en modo textura, sin el sombreado final de la GPU. Cada cifra cuenta píxeles RGBA distintos en el lienzo completo para los cinco tanques juntos.

| Variante | 0 ms | 12 000 ms | 23 333 ms |
|---|---:|---:|---:|
| Repetición de control, ambos modos | 0 | 0 | 0 |
| 2D sin elipse antigua | 568 | 566 | 565 |
| 2D sin sus brillos | 86 | 89 | 79 |
| Textura sin elipse antigua | 569 | 568 | 568 |
| Textura sin sus brillos | 90 | 87 | 81 |

Los centros quedaron opacos en 2D y transparentes en textura. El canal alfa coincidió en todas las comparaciones. Cada píxel alterado quedó a **0,708 píxeles o menos del borde** del polígono. La elipse y el polígono tienen coberturas distintas en el contorno suavizado. Incluso quitar solo los brillos cambia el color. [Datos de referencia](../evidencia/vida-portena-fase-0/pools-base.json).

**Conviene conservar la receta por ahora** porque `domain/pools.js:17–21` busca el propio elemento `pool-water` para leer `waterRx` y `waterRy`. Borrarlo rompería la generación al cargar. Además, `tools/shot-scenes.mjs` y `tests/test_world_props.py` consumen la escena. Primero extraer radios, giro y escala a una única función de geometría. Mantener plataforma, borde y huella de ocupación. Después componer el borde una sola vez con el mismo contorno del agua y eliminar el relleno auxiliar del juego. Preservar la receta autónoma del visor o migrarla junto con sus pruebas. Limitar la pintura a tanques en vista con un margen que incluya la decoración. Revisar día, noche, zoom, rotación y densidades 1× y 2×.

## 3. Limpieza aislada que se pudo probar

Se ensayó una propuesta por separado sobre el mismo commit. La rama de auditoría contiene las mediciones y las herramientas. La rama local `propuesta/evitar-pintura-descartada` contiene el cambio en `4d6444bf`. El parche opcional deja intactos los datos y el aspecto de las recetas. Introduce `flatUnseen()` en `drawMarinePark` y `paintPool` y comparte la función de visibilidad de `createSea` después de cargar los vasos. Actualiza el inventario.

| Ensayo aislado | main | Propuesta |
|---|---:|---:|
| Parque Marino en 1 × 1, elipses / recortes / copias | 25 / 10 / 5 | 0 / 0 / 0 |
| Ambos vasos del Faro en 1 × 1, solo `paintPool`, recortes / copias | 2 / 2 | 0 / 0 |
| Grupos de fondo y pared visibles tras la primera y segunda pasadas de mapa | 5 y 0 | 0 y 0 |
| Grupos visibles al volver a perspectiva | 5 | 5 |
| Imágenes del hito con la misma huella RGBA entre versiones | 6 de 6 | 6 de 6 |

La prueba usa un receptor que falla si se intenta entregar un modelo y cuenta tres operaciones concretas por invocación. La visibilidad se comprobó con el gestor de escena real y un renderizador simulado. `showWorldGround(false)` oculta lo existente y `resident()` puede añadir grupos nuevos después. Antes solo se volvían a ocultar las láminas de agua. Es una discrepancia de estado. Falta verificar si produce algún destello visible en una GPU física. Estos recuentos no miden una ganancia de FPS. [Datos de la propuesta](../evidencia/vida-portena-fase-0/pools-propuesta.json).

## 4. Resto del renderizado

El [inventario de Vite](../evidencia/vida-portena-fase-0/render-modules.json) encontró **183 archivos JavaScript** bajo `src/render` y 178 en fragmentos de página, incluidas importaciones dinámicas. El recuento mide inclusión en la compilación, no uso por cuadro ni tamaño descargado al inicio.

| Fuera de los fragmentos de página | Consumidor comprobado | Tratamiento |
|---|---|---|
| `three/still.worker.js` | `three/stills.js:18`, recurso emitido por Vite | Conservar. Construye elementos estáticos de la isla en otro hilo. |
| `pixi/World2DRenderer.js` | `src/world2d/viewer-pixi.js:9` | Aislar junto al visor independiente si cambia su ubicación. |
| `c2d/plantingShapes.js` | `churchill-world-editor/vite.config.js:114,4528` | Mantener el contrato con el editor. |
| `c2d/noise.js` | `tools/smoke-curves.mjs:10` | Revisar si la prueba sigue representando el algoritmo activo. |
| `three/rideMirrors.js` | `tools/test-carousel.mjs:2` | Contrastar con los espejos actuales antes de moverlo a pruebas. |

Rollup informa 45 exportaciones omitidas. Algunas conservan usuarios externos, como los rieles en pruebas. En el juego, sus herramientas, el editor y el tráiler solo se encontraron definiciones para `offsetPath` (`c2d/depth.js:137`), `figureShadow` (`c2d/shadows.js:190`) e `interiorStaffPainted` (`c2d/interior.js:94`). Son buenos primeros candidatos para eliminar tras revisar accesos dinámicos y contadores auxiliares. Al estar omitidas de la compilación, el beneficio esperado es de mantenimiento.

| Prioridad posterior | Trabajo y límite |
|---|---|
| Alta | Resolver las dos pruebas fallidas de base y registrar imágenes aprobadas del Faro y el Parque Marino. Aplicar la propuesta por separado, con marcha atrás de un commit. |
| Media | Unificar el contorno de los tanques. Probar bordes, islas, nadadores, recorte por cámara y regreso al vehículo. Corregir el conteo de vasos del generador. |
| Media | Revisar `pixi/index.js` y `pixi/scene.js`. La única inicialización del juego pide solo hitos y la lista está vacía. `canvas2d.js:setOverlayMode` carece de llamadas en el recorrido revisado. Retirar la opción del juego tras probar preferencias guardadas, visor y arranque. Mantener `pixi.js` para `src/ui/screens/BootScreen.jsx`. |
| Baja | Aislar la poza y los accesorios antiguos detrás de la compatibilidad del editor. Ambos estadios actuales tienen huella y graderías trazadas, con cuatro y tres cuadriláteros respectivamente. `c2d/landmarks.js:197–214,284–304` conserva la alternativa rectangular para datos incompletos. Probar ese formato antes de retirarla. |

No editar a mano `src/world2d`. La geometría, los identificadores, las colisiones y las partidas deben permanecer estables en una limpieza gráfica. Los comandos, los límites del ensayo y las regresiones pendientes se detallan en la [línea base de fase 0](vida-portena-fase-0.md).
