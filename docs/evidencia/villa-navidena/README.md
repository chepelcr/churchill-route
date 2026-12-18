# Villa Navideña del Parque Mora y Cañas

El carrusel de la villa mide 10,4 m de diámetro. Tiene seis venados, dos trineos y doce espejos con lámparas. La feria conserva sus monturas habituales.

| Modelo de día | Modelo de noche |
| --- | --- |
| ![Paños rojos, pedrería y trineo](modelo-dia.jpg) | ![Faldón iluminado y arcos de luz](modelo-noche.jpg) |

Estas dos vistas aíslan el modelo del juego.

## Reflejos en los doce espejos

| Pasajero reflejado en el modelo de prueba | Trineo en el parque de noche |
| --- | --- |
| ![Venado y pasajero en el panel central](espejos-detalle.jpg) | ![La cámara del viaje muestra las luces y el entorno](espejos-parque.png) |

Cada cristal tiene una cámara virtual al otro lado del plano. De cerca se reflejan las monturas, sus pasajeros y el parque que la escena tiene cargado. El juego actualiza un panel por cuadro y los alterna según su orientación. Al tomar una foto, actualiza juntos los paneles visibles. A partir de 16 m se mezcla la vista con la simulación de monturas, que queda sola a 20 m o desde una vista elevada.

La primera imagen usa el modelo 3D aislado para poder ver al pasajero detrás de la cámara. La segunda es una captura del juego en Chromium con pantalla táctil emulada. La prueba no mide rendimiento en un celular físico.

## En el juego

| Elección de plaza | Embarque |
| --- | --- |
| ![Plazas libres y ocupadas](asientos.png) | ![Vista general nocturna](carrusel.png) |
| ![Paseo diurno en un venado blanco](venado.png) | ![Trineo de noche](trineo.png) |

Las capturas muestran pruebas de desarrollo en Chromium. La vista móvil se emuló a 844 × 390. El precio es de 25 Churchillmonedas por dos vueltas. Si hay otro embarque en curso, el jugador conserva la reserva hasta que termine. Al elegir un trineo con la silla de ruedas, se retira la banca y el costado se abre.

Los once visitantes participan en un circuito independiente de la cámara. En cada parada baja un pasajero si hay suficientes a bordo. Cuando hay fila, una plaza libre gira hasta la entrada. Los pasajeros pueden seguir por los senderos hasta el pesebre, dejar una postal o visitar el taller de faroles.

## Del taller al árbol

| Farol personalizado | Campana junto al tanque |
| --- | --- |
| ![Farol Brisa del Puerto con la plantilla Golfo](farol.png) | ![Elección de color sin farol](campana.png) |
| ![Vista aérea del parque](parque.png) | ![Estrella del árbol al final del encendido](arbol.png) |

Al tocar la campana, la corona del tanque inicia un encendido de doce segundos que recorre los siete pasos iluminados y llega al árbol. La postal enviada conserva el color elegido. Sin postal se usa el farol activo o uno de los tres colores gratuitos. La vista aérea es opcional.

| Retrato | Biblioteca del perfil |
| --- | --- |
| ![El personaje mira a la cámara junto a la campana](retrato.png) | ![Foto guardada sin controles en el dispositivo](biblioteca.png) |
| ![Venaditos en el jardín junto a los regalos](venaditos.png) | ![Puesto de faroles junto al paseo](taller.png) |

El paseo usa adoquines de 36 cm en 3D. Para las juntas, la imagen del terreno solo delimita el área y el sombreado dibuja las líneas según la distancia. Las nueve bancas del parque conservan toda su base sobre césped. Se validaron los cuatro bordes de cada banca contra el dibujo y la superficie que usa el juego.

## Cómo repetir las pruebas

Se necesita Node, pnpm, Python con las dependencias del proyecto y Chromium para Playwright. La prueba general de plantaciones también lee el archivo de configuración del editor privado en `world-editor/vite.config.js`.

```sh
pnpm test
node --test tools/test-carousel.mjs tools/test-holiday.mjs
python3 tools/world_snapshot.py verify
pnpm build
pnpm preview --host 127.0.0.1 --port 8799
```

En otra terminal, ejecutar la prueba del juego compilado y después iniciar el servidor de desarrollo para la simulación.

```sh
node tools/smoke.mjs http://127.0.0.1:8799/
VITE_SEASONS_API_URL=http://127.0.0.1:8787 pnpm dev --host 127.0.0.1 --port 8787 --strictPort
```

Con el servidor activo, la siguiente prueba intercepta el catálogo de temporadas con una copia de prueba de la revisión 16. Usa el reloj de ese catálogo y funciona fuera de diciembre.

```sh
node tools/smoke-villa.mjs http://127.0.0.1:8787/ tests/fixtures/villa-mora-v4.json
node tools/smoke-villa-ui.mjs http://127.0.0.1:8787/ logs/villa
```

La segunda prueba usa Chromium con pantalla táctil emulada a 844 × 440. Para acortar el recorrido coloca al personaje frente a cada estación y adelanta el reloj de la secuencia de luces. Los botones, el renderizado y el álbum local se prueban en el juego. Las capturas de esta página se eligieron entre varias ejecuciones.

| Verificación | Resultado observado |
| --- | --- |
| Simulación de 420 segundos sin jugador | 13 subidas, 13 bajadas y 5 visitantes distintos frente al pesebre |
| Recorrido | Taller y buzón visitados, sin puntos fuera del piso permitido ni plazas duplicadas |
| Embarque del jugador | Cinco viajes completos con los tres tonos de venado, el trineo y el trineo accesible |
| Cobro | Un solo cargo por viaje, ninguno por saldo insuficiente, asiento inválido u ocupado |
| Salida anticipada | Sexto viaje en trineo con frenado y regreso a piso transitable |
| Fin de temporada | El jugador vuelve al sendero si desaparece la pasarela |
| Taller y encendido | Dos faroles, borrador recuperado, guardado independiente, postal y dos ciclos de luz |
| Geometría, reflejos, equipo y luces | 11 pruebas aprobadas |
| Pruebas generales | 673 aprobadas y 3 omitidas |
| Juego compilado | Arranque y conducción sin excepciones de página |

## Referencias de la primera implementación

Se conservan las capturas anteriores del [carrusel de cuatro plazas](carrusel-anterior.png), el [correo navideño](correo.png) y el [tamborilero](tamborilero.png) para comparar las versiones.

## Recorrido de diciembre

| Acceso al carrusel | Encendido de los túneles | Adelanto del 25 |
| --- | --- | --- |
| ![Escalera y rampa](villa-0362.webp) | ![Onda de color](villa-0536.webp) | ![Luz sobre el lecho](villa-0975.webp) |

Las tomas provienen del [motor de la partida](../../publications/estilos-de-la-villa.md). La última usa el catálogo de Navidad en una sesión local. El catálogo público anterior al 25 conserva la cuna vacía.

La prueba de la villa recorre ocho aproximaciones a la campana, los ocho escalones y las rampas de los tres puestos. En la simulación de siete minutos se registraron trece subidas y trece bajadas de NPC y cinco visitantes al pesebre.

## Recorrer a pie y salida del carrusel

| Menú de Recorrer | Al llegar a la villa |
| --- | --- |
| ![Acceso directo](acceso.webp) | ![Llegada a pie entre las guirnaldas](a-pie.webp) |

| Escalera y rampa de entrada | Salida hacia el sendero sur |
| --- | --- |
| ![Rampa a la par del acceso con gradas](rampa-entrada.jpg) | ![Giros con descansos y pasamanos iluminados](rampa-salida.jpg) |

En Chromium con pantalla táctil emulada de 844 × 390, la prueba de acceso directo confirma que el jugador puede caminar desde el punto inicial, sin un vehículo estacionado ni un pedido activo. Ejecutar `node tools/smoke-villa-direct.mjs http://127.0.0.1:8799/` contra la compilación de lanzamiento.

La prueba `tools/smoke-villa.mjs` recorre los dos giros de la salida en incrementos de hasta 3,2 cm. El mayor desnivel entre muestras fue de 1,5 cm. También verifica los portones y las esquinas, el movimiento de 16 paseantes durante 120 segundos y cinco colores sucesivos en un único recorrido de la cámara.

Para verificar la fecha de la aparición en un alojamiento estático, ejecutar `GITHUB_REF=refs/heads/main node tools/test-villa-calendar.mjs`. Incluye un reloj de teléfono adelantado, una respuesta sin fecha, el cambio de día en Costa Rica y el cierre de temporada.

## Música del parque

La lista empieza con «El tamborilero». Las dos mezclas siguientes conservan los instrumentos de las secuencias suministradas y el pulso del desfile de 118 pasos por minuto. Las tres grabaciones miden entre −16,1 y −16,0 LUFS integrados.

- «Los peces en el río» usa las ocho pistas con notas del MIDI de 129 BPM. La flauta y la viola de la transcripción de @anaprofemusic se aislaron de la versión anterior del juego. Las dos vueltas se alinearon por separado con el acordeón, después de 12 y 80 tiempos, para conservar la introducción y el interludio. La mezcla atenúa esas voces donde las melodías difieren.
- «Campana sobre campana» usa las cinco pistas con notas de la secuencia de Jorge Mateo para Ciudad Futura (1997). Cada paso del desfile corresponde a dos negras de esa secuencia.

Para comprobar la precarga, compilar con `GITHUB_REF=refs/heads/main pnpm build`, servir con `pnpm preview --port 8799` y ejecutar `node tools/smoke-villa-audio.mjs`. La prueba observa la descarga durante la portada, entra a pie y corta la red. Comprueba la reanudación y adelanta el final de cada grabación para verificar la vuelta a «El tamborilero».
