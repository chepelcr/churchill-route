# Cómo probar Vida Porteña en development

[Entrada normal](https://dev.churchill.jcampos.dev/) · [Prueba voluntaria](https://dev.churchill.jcampos.dev/?fase0=1) · [Prueba del mapa 2D](https://dev.churchill.jcampos.dev/?fase0=1&render=2d)

## Recorrido de prueba

1. Para simular una primera visita sin tocar la partida habitual, abrir una ventana privada con la prueba voluntaria. Elegir **Iniciar prueba**. Para comprobar el comportamiento normal usar la entrada sin parámetros o **Jugar sin medir**.
2. Continuar como invitado, crear el perfil y conducir. Girar, acelerar, usar turbo, frenar, recoger y entregar. La práctica termina con la pantalla de resultados. La entrega del tutorial no paga un premio. Las monedas recogidas en la calle sí se guardan y se distinguen como `pickup`.
3. Probar una entrega fuera del tutorial. Comprobar el saldo antes y después. Terminar la prueba antes de recargar. Volver a abrir en la misma ventana para comprobar que el saldo se conserva.
4. En Recorrer, comparar el Balneario del Faro y los cinco tanques del Parque Marino con gráficos bajos y medios. Revisar la continuidad del borde, el agua, las paredes, las sombras y los rótulos al girar, acercarse, caminar y volver al vehículo. Repetir de noche.
5. En la feria, probar una vuelta completa y una salida voluntaria. El registro separa los dos resultados. No se añaden premios ni se cambian precios.
6. En pausa, portada o resultados, tocar **Fase 0 → Terminar y descargar JSON**. El archivo queda en el dispositivo. El botón para borrar elimina de la pestaña el registro y del navegador el código de la prueba. Conserva las partidas y las descargas que ya se hicieron.

## Qué mide

Solo se carga el panel con `?fase0=1` en development o en una compilación local. En el build de main se excluye esa entrada. Cada visita requiere elegir. El ensayo funciona sin servicio de recepción y no transmite el informe. Los eventos solo viven en memoria. Al cerrar o recargar se pierde la sesión que no se haya descargado.

- El JSON guarda versión, sesión aleatoria, plataforma, familia del navegador, entrada directa o QR y existencia de un perfil local previo. Evita nombres, edad, correos, códigos QR, mensajes de excepción, URL y posiciones de descubrimientos. El código de instalación y el día inicial se guardan aparte en `churchill_fase0_v1` cuando el navegador lo permite. Al iniciar otra medición después del día 30 se reemplazan. La ventana se cuenta en hora de Costa Rica.
- `navigationMs` mide el fin de carga del documento cuando está disponible. Los tiempos `ms` parten del consentimiento. `world_ready` es el primer cuadro de juego con la pantalla de conducción activa. `activeMs` descuenta las pausas y el tiempo en segundo plano. Los pulsos se toman aproximadamente cada 30 segundos y el rendimiento en intervalos de al menos 5 segundos con la misma ruta gráfica.
- `tutorial_started`, `tutorial_step_completed` y `tutorial_skipped` distinguen inicio, progreso y regreso explícito al menú desde el tutorial. `activity_started`, `activity_completed` y `activity_cancelled` comparten un número de intento para práctica, entrega o atracción. Una salida solicitada termina en `early_exit`. Un cierre de pestaña no se interpreta como un abandono deliberado.
- Los eventos económicos se anotan tras una escritura local satisfactoria. `account_local` indica una cuenta con copia local, pendiente de distinguir la confirmación en servidor. Si una escritura falla se registra la categoría `storage`. Los códigos de descubrimiento se omiten. La sesión admite hasta 2 000 eventos y declara los descartes en `dropped`.
- Para analizar, deduplicar por sesión. Separar práctica y actividad voluntaria, las versiones y los perfiles nuevos de los recurrentes. Contar D1, D7 y D30 solo con ventanas completas y visitas consentidas en el mismo navegador. El conjunto de informes descargados voluntariamente tiene sesgo de selección. No permite estimar cuántos usuarios abandonaron antes de llegar a la descarga.

## Cambios sobre el diagnóstico de main

Se retiraron el lienzo de hitos Pixi vacío, el modo de superposición sin llamadas y tres funciones sin consumidores. El visor independiente y el arranque conservan Pixi. Los enlaces con `?pixi` siguen abriendo el mapa 2D. La poza de mapas anteriores queda condicionada a que el mundo la contenga. En el Faro las piscinas actuales siguen usando sus polígonos. La hoja de arte conserva la receta decorativa de agua que el mapa ya no ejecuta.

En el Parque Marino la plataforma y el vaso comparten centro, giro y escala. Con la cámara 3D se omite la pintura plana de piscinas en el recolector de un píxel. Las paredes nuevas se ocultan desde el primer cuadro de mapa. Al retirar el relleno auxiliar cambió el color de una franja de hasta 0,708 píxeles en la prueba aislada a escala 1. La [medición final](../evidencia/vida-portena-fase-0/pools-development.json) exige que desactivar ese relleno en la receta ya no afecte al mapa. Revisar el contorno en dispositivos antes de promover a producción.

También se centralizaron los colores de las plataformas elevadoras y se ajustó la prueba histórica para comprobar la sustitución del Gusano por Viaje a Iriria y reconocer el cambio de texto de la etapa de las gaviotas. Los datos del mundo y los identificadores de guardado permanecen iguales.

## Repetición técnica

En el proyecto con las dependencias instaladas, ejecutar `pnpm test`, `pnpm test:phase0`, `python3 tools/world_snapshot.py verify` y `pnpm build`. Para las comprobaciones de navegador usar Vite dev en 8734 y preview en 8799, con Playwright y Chromium.

```sh
node tools/audit-pools.mjs http://127.0.0.1:8734/ --strict
node tools/smoke-drive-stick.mjs http://127.0.0.1:8734/
node tools/audit-mixed.mjs http://127.0.0.1:8799/
node tools/audit-first-session.mjs 'http://127.0.0.1:8799/?render=2d&fase0=1'
node tools/smoke.mjs 'http://127.0.0.1:8799/?pixi'
```

## Cierre pendiente

Registrar dispositivo, versión, red y calidad en Android, APK, Safari de iPhone y escritorio. Observar entre 5 y 10 jugadores nuevos con consentimiento siguiendo el [protocolo de primera sesión](vida-portena-fase-0.md#4-primera-sesión-y-embudo). Contrastar el estado de los contratos de cuenta, revocación, guardado y sincronización de Tsuru con una cuenta de desarrollo. Esta entrega no migra el backend ni enciende cuentas o compras reales.
