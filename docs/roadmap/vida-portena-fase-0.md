# Vida Porteña · Fase 0

> Este documento conserva el diagnóstico inicial de main. Para probar la versión posterior de desarrollo, consultar la [guía de pruebas de fase 0](pruebas-fase-0.md).

**Auditoría técnica y línea base inicial** · 30 de diciembre de 2026 · [Diseño v1.2, sección 10](vida-portena.md#10-roadmap-y-orden-de-implementación) · [Auditoría de renderizado](auditoria-renderizado.md) · [Evidencias](../evidencia/vida-portena-fase-0/)

## Decisión para la transición

Se puede empezar por limpiar el dibujo que se descarta, medir la primera sesión y preparar una actividad sobre el mundo actual. **Mantener abierta la fase 0** hasta contrastar los contratos de cuentas en desarrollo, verificar teléfonos reales y observar de 5 a 10 jugadores nuevos. No hay una línea base de retención con la que atribuir pérdidas de jugadores a la carga, los controles o la falta de objetivos.

| Pregunta del diseño | Evidencia disponible | Qué falta para cerrar |
|---|---|---|
| ¿Qué se puede limpiar? | El mapa mixto todavía usa Canvas. En los cinco tanques del Parque Marino se pinta dos veces el agua. La poza anterior del Faro está inactiva. Se probó una optimización aislada con seis imágenes idénticas. | Validar las transiciones en dispositivos y la compatibilidad del editor antes de retirar formatos. |
| ¿Coinciden las versiones? | Mismo código de cliente en ambas ramas. Los dos sitios identifican sus respectivos commits. Los esquemas del backend divergen y faltan tres procedimientos de cuenta en ambas ramas. | Verificar migraciones realmente aplicadas, sesión de prueba, permisos, compatibilidad y recuperación en desarrollo. |
| ¿Se puede jugar y guardar? | En tres sesiones locales de invitado se llegó a conducir y se guardó el perfil. Se inventariaron progreso, economía, fotos, isla y atracciones. | Completar una entrega, cobrar, recargar, regresar y cambiar de cuenta en la matriz física. |
| ¿Qué se puede medir hoy? | Tiempos sintéticos, actividad de renderizado, errores locales y llamadas parciales a analítica. | Instrumentación consentida, validación de recepción y cohortes con denominadores estables. |

## 1. Revisión reproducible de versiones

Las rutas de código sin repositorio indicado corresponden al cliente. Se trabajó con copias aisladas desde la referencia remota de `main`. La copia de trabajo original estaba dos commits detrás. Se consultaron versiones públicas sin cambiar despliegues, cuentas o bases remotas.

| Repositorio y rama | Revisión comprobada | Evidencia |
|---|---|---|
| [churchill-route · main](https://github.com/chepelcr/churchill-route/tree/6d97b4ae66e873da00c4c29db26a6145f284efbc) | `6d97b4ae66e8` | [Producción](https://churchill.jcampos.dev/version.json) informó `v2.0.0`, compilación `6d97b4ae66e8-my9eq9dw`. |
| [churchill-route · development](https://github.com/chepelcr/churchill-route/tree/f32920e6346c44ab84b94522b4baa1bc450adc85) | `f32920e6346c` | [Desarrollo](https://dev.churchill.jcampos.dev/version.json) informó `v2.0.0`, compilación `f32920e6346c-my9eqdzn`. |
| [churchill-route-backend · main](https://github.com/chepelcr/churchill-route-backend/tree/1711ad7b123f568cd1896a321a21f8ff82f6fc20) | `1711ad7b123f` | Migración de regalos y pases de enlaces y sus pruebas. |
| [churchill-route-backend · development](https://github.com/chepelcr/churchill-route-backend/tree/01c22808b17135477798d8d765b995007a0f31a5) | `01c22808b171` | Migraciones anteriores de perfiles y edad. También cambian las opciones de autenticación en Amplify. |

Para el **cliente**, `git rev-list --left-right --count origin/main...origin/development` dio 7 y 0. La única diferencia de archivos era `docs/roadmap/vida-portena.md`, presente en main. El flujo de `.github/workflows/deploy.yml` publica en Amplify y GitHub Pages respectivamente. Inyecta configuración por entorno y condiciona el APK a su firma. El commit servido acredita el código del sitio. No acredita la configuración efectiva de cuentas ni la versión instalada del APK.

En el **backend** hay un commit exclusivo de main y tres exclusivos de development, con seis archivos de diferencia. Comparar `20261211190000_player_profiles.sql`, `20261211210000_player_profile_age.sql` y `20261223233000_launch_gifts.sql` antes de integrar. No decidir el esquema por la fecha de la rama. El proyecto contiene FastAPI y PostgreSQL. En el adaptador de Amplify, `deploys/amplify/server.mjs` sirve `GET /v1/seasons/active` con paquetes v4, compatibles con `src/content/seasons.js` (envoltorio v1, paquete v4). Revisar la mención a v3 en el README. Falta contrastar las respuestas y las migraciones del servicio activo con permisos de lectura del entorno.

## 2. Sistemas reutilizables y persistencia

| Sistema | Lo comprobado en código o datos | Implicación para Vida Porteña |
|---|---|---|
| Modos y mapa | Historia tiene 9 etapas en el inventario, incluidas variantes de penal y travesía. También hay Arcade y Recorrer. El inventario enumera 12 distritos, 45 hitos, 24 clientes y 820 parcelas. | Corregir la guía que todavía enumera 7 etapas. Preservar modo libre y puntos de entrada actuales. |
| Conducción, caminar y entregas | `src/game/modes.js`, `input.js`, `physics.js`, `delivery.js` y `tutorial.js` ya gestionan vehículos, recogida, entrega, puntaje y controles. | Usar la primera entrega como actividad trazable. Distinguir práctica, primera victoria y repetición voluntaria. |
| Perfil y progreso | `profile.js` guarda `churchill_player_v1`. `progress.js` usa `churchill_progress_v1` y un sufijo por propietario con cuenta. `account/levels.js` combina desbloqueos y mejores marcas. | Conservar lecturas de partidas antiguas y la separación de propietarios. Probar invitado → cuenta → cierre → segunda cuenta. |
| Economía, garaje y apariencia | `economy.js`, `accountWallet.js` y `walletQueue.js` gestionan saldo, compras, mejoras, equipo, regalos y pases. Catálogo v1 con 607 artículos, huella `ed1cf0e69a48b36a`. Cola local `churchill_wallet_v1:<propietario>`. | Reutilizar operaciones y deduplicación. Distinguir cambios locales pendientes y confirmados. Evitar dos autoridades para un saldo. |
| NPC, tráfico, clima y temporadas | Hay simulación, horarios ambientales, villa navideña, feria y contenido remoto de temporada. | Enlazar actividades a interacciones existentes. Probar una temporada ausente, caducada y sin conexión. |
| Fotografía | `src/game/photos.js` guarda JPEG en IndexedDB, base `churchill-park`, colección `photos`, clave `date`. La lectura devuelve todo el álbum local. | En dispositivos compartidos las fotos carecen de partición por cuenta. Definir un álbum del dispositivo o propiedad explícita antes de prometer privacidad o sincronización. |
| Progresión común | Se encontraron registros por sistema y premios concretos. No se identificó un pasaporte, un saldo de XP global o un registro uniforme de actividades y descubrimientos. | Añadir estados compatibles y premios por instancia sobre el progreso existente. |

### Isla, montaña rusa y descubrimientos

Iriria ya tiene recorridos, atracciones, visitantes y cámara de viaje. El inventario de atracciones con configuración para montar contiene **12 de las 26 entradas** del mundo. La montaña rusa forma parte de este sistema. `src/game/feriaVisit.js:55–64,140–194` cobra al iniciar mediante `payRide` (pase o saldo), controla subida, viaje, frenado y salida. En ciertos recorridos una salida solicitada y el fin del ciclo llegan a `brake`. **Registrar la causa antes de que converjan**. Pagar, sentarse o bajarse por sí solos serían señales insuficientes para otorgar XP de recorrido completo.

| Categoría inventariada | Persistencia y cobertura |
|---|---|
| Un descubrimiento con premio único identificado en la isla | Se invoca `claimGift`. `economy.js:229` registra el regalo en la partida y guarda el progreso. Existe una ruta para la billetera de cuenta. Probar recarga, importación y dos dispositivos antes de garantizar unicidad global. |
| Recorridos e interacciones ocultas de la isla | Se encontraron condiciones locales. Falta acreditar un registro permanente común de descubrimiento y de repetición. |
| Descubrimientos fuera de la isla, incluidos los marítimos | Hay lógica propia de exploración. Falta verificar su equivalencia con un logro persistido. |

Inventario mínimo confirmado, sin nombres, posiciones, identificadores reveladores ni soluciones. Para VP-16, completar una ficha privada por descubrimiento con identificador opaco y estable, versión, disponibilidad, condición verificable, pista opcional, premio, almacenamiento y política de repetición. Para VP-17, migrar los regalos cobrados al estado descubierto sin volver a pagar. Probar cada caso con partida nueva, partida antigua, recarga y reconexión. Mantener el catálogo público libre de soluciones.

## 3. Contratos con Tsuru

El cliente habilita cuentas solo cuando `src/account/config.js` recibe URL de API, cliente de identidad, URL de backend de perfil y clave publicable. Los avisos y Google tienen configuración adicional. `src/account/player.js` combina datos de Churchill con `GET /api/customer/me`. Confirmar cada entorno de forma independiente.

Las RPC `my_game`, `save_player` y `save_progress` que consume el cliente faltan en las dos ramas habituales del backend. Sí se encontraron en `migrations/20261226190000_players.sql` de la rama compartida `claude/epic-cori-i6t9of`. La [nota de integración de cuentas](https://github.com/chepelcr/churchill-route-backend/blob/562d25fb1e89fb02bc8d49467df833c5814c856b/docs/cuentas-pendientes.md) las describía sin desplegar el 27 de diciembre. Esa nota y las pruebas locales dejan pendiente verificar el estado actual del servicio.

| Responsable propuesto | Evidencia y dependencia | Criterio previo a habilitarlo |
|---|---|---|
| Churchill Backend | `562d25fb` incorpora jugador y progreso. Las pruebas locales incluyen permisos, borrado, nombres y concurrencia. | Conciliar tablas previas y regalos, emisores permitidos y acceso a los procedimientos. Probar migración y reversión con partidas de ambas ramas. |
| Tsuru Account e identidad | `tsuru-account` main `49c0c63e` y develop `fbce6599` carecen de las rutas de escritura de avatar y tienda del juego en `api/routes.json`. En integración `20f2ad63` aparecen. | Validar emisor y sujeto estable de Cognito, vinculación consentida, recuperación, caducidad, revocación y eliminación. No unir cuentas por correo. Validar orígenes, plantillas de acceso, firma Android y Google. |
| Tsuru Design System y cliente | main `a011f923` usa 0.2.0. Integración `a6c9c7b9` y paquete del juego usan 0.6.0. El manifiesto de Account en integración pide 0.6.0 y su archivo de bloqueo aún fija 0.2.0. El catálogo de avatar revisado coincide entre el paquete del juego y los repositorios de integración. | Publicar o fijar el artefacto acordado, actualizar el bloqueo y probar instalación reproducible, avatar anterior y derechos sobre accesorios. |
| Tsuru Store y Churchill Economía | `tsuru-store-be` en `ecd94e5a` contiene `game_shop_service.py`. Su catálogo coincide byte por byte con el del juego. Las rutas de integración bajo `/api/customer/me/churchill/` cubren tienda, historial, compras, equipo, regalos, sincronización e importación. | Acordar por escrito que Churchill define reglas y emisiones del juego y qué servicio conserva el saldo definitivo. En la integración revisada lo lleva Tsuru Store. Validar el catálogo, los reintentos, el gasto concurrente y una sola importación por partida. |
| Tsuru Sales, organizaciones y comercios | El plan de integración depende de avisos de AppSync y plantillas de Cognito. Los pedidos de Tsuru y la feria lúdica del juego son sistemas separados. No se acreditó un contrato de feria comercial listo para el juego. | Tsuru será responsable de ferias, identidad de comercios, precios, stock, pedidos, pagos y soporte. Churchill mapeará los puestos, navegación y visuales. Probar primero catálogo de solo lectura con caducidad. |

Mantener apagadas las compras reales hasta validar un pedido idempotente, precio y stock revalidados, consentimiento, estado, cancelación, soporte y caída del servicio. Conservar el juego disponible si Tsuru falla. Acordar versiones de feria, puesto, catálogo y pedido, reintentos y deduplicación de avisos. Separar moneda del juego de dinero real y premiar el descubrimiento. Respetar el acceso gratuito de los comercios y la ausencia de comisión de las plataformas establecida en la sección 9.1.

## 4. Primera sesión y embudo

La entrada observada en una compilación de invitado fue **carga → tres páginas de introducción → perfil → avatar → ajustes del tutorial → conducción**. El perfil pide nombre y admite edad opcional. El flujo guiado tiene siete pasos de datos en `src/content/progression.json` que cubren giro, velocidad, turbo, frenado, recogida, entrega y cierre. La prueba llegó a mover el vehículo. Los pasos restantes se verificaron leyendo el código.

`src/ui/App.jsx:117–133,450–475` distingue enlaces, cuentas y perfiles previos. Con cuentas configuradas puede aparecer antes la elección de acceso. Un QR puede dirigir al lugar saltando la introducción. Un perfil previo puede llegar a la portada. Separar estas rutas al medir. `churchill_tutorial_played_v1` se escribe al empezar y `churchill_tutorial_done_v1` al ganar. Usar el primero para contar finalizaciones sobreestimaría la conversión.

### Ensayo sintético de conducción

Una sesión limpia por perfil en **Chromium 156 sobre Linux**, sin usuario, con `?render=2d`, servidor local, red externa y service worker bloqueados. Los perfiles de Pixel y iPhone emulan pantalla y tacto. Las tres filas usan el mismo motor y equipo. El reloj parte de la navegación e incluye esperas de la automatización. `load` indica el fin de la carga del documento. El primer cuadro se toma en la siguiente animación tras detectar el tutorial activo.

| Perfil y tamaño CSS | load | Introducción | Primer cuadro del tutorial | Cuadros / intervalo | FPS locales | Desplazamiento |
|---|---:|---:|---:|---:|---:|---:|
| Escritorio, 1280 × 720 | 0,86 s | 13,39 s | 32,89 s | 30 / 5,04 s | 5,95 | 619 px |
| Pixel 5 emulado, 802 × 293 | 0,56 s | 9,62 s | 22,41 s | 39 / 5,09 s | 7,66 | 691 px |
| iPhone 13 emulado, 750 × 342 | 0,59 s | 10,37 s | 23,98 s | 46 / 5,17 s | 8,89 | 767 px |

En las tres pruebas se guardó la bienvenida, se avanzó mediante teclado o palanca táctil y se registraron cero excepciones de página o respuestas locales HTTP de error. [Registro completo](../evidencia/vida-portena-fase-0/primera-sesion.jsonl). El entorno de cómputo compartido y el renderizado de software limitan los resultados. Sirven para repetir el procedimiento. Falta medir Safari, Android, APK, equipos físicos y tiempos humanos. No se comprobó la primera recompensa ni la retención.

### Qué medir antes de cambiar la bienvenida

`src/monetize/analytics.js` requiere `VITE_GA_ID`. El flujo de despliegue consultado no lo inyecta en la compilación. En desarrollo se registra en consola. Hay ocho nombres en el código, `run_start`, `pickup`, `delivery`, `stage_clear`, `district_unlock`, `run_end`, `run_quit` y `launch_link`. Un inicio de partida llega después de la entrada. Faltan datos de quienes se van antes. La auditoría añadió medición local en herramientas de prueba. No se habilitó la recopilación de datos de jugadores.

| Señal propuesta para VP-02 | Punto de captura y regla |
|---|---|
| `session_started`, `world_ready` | Inicio una vez por visita medible. Registrar por separado el primer cuadro visible con mundo cargado y controles disponibles, en la entrada correspondiente. Conservar tiempos desde navegación y pantalla de origen. |
| `tutorial_started`, `tutorial_step_completed`, `tutorial_skipped` | Registrar la entrada de `initTutorial`, la transición de cada paso y la omisión explícita si se ofrece. Un cierre inesperado queda como sesión incompleta. |
| `activity_viewed`, `activity_started`, `activity_completed`, `activity_cancelled` | Un identificador por intento y causa terminal única. Incluir visita a isla, atracción completada, descubrimiento o pista con categoría agregada. |
| `reward_granted`, `purchase_completed`, `vehicle_upgraded` | Emitir tras persistencia confirmada, una vez por operación, indicando saldo local o verificado. Separar las visitas a puestos, catálogos y errores comerciales en otro embudo. |
| `performance_sample`, `client_error`, `session_ended` | Muestrear FPS, tiempo por cuadro, calidad y modo efectivo. Clasificar errores sin cargas personales. Proponer pulso cada 30 s en primer plano y cierre inferido tras 90 s sin pulso. Excluir intervalos ocultos y pausas de la duración activa. |

Antes del envío acordar consentimiento, conservación y supresión. Usar versión de esquema, versión compilada, dispositivo, navegador, canal, sesión aleatoria y, solo si procede, identificador seudónimo estable de cohorte. Evitar nombre, edad, correo, claves de cuenta, texto libre, URL completa, datos de pedidos o coordenadas de secretos. Mantener identificadores separados para intentos, recompensas y sesiones.

Para las **cohortes propuestas**, agrupar por fecha del primer inicio medible en `America/Costa_Rica`, versión, canal y tipo de entrada. Separar nuevos, recurrentes e identidad desconocida. Un nuevo almacenamiento de invitado equivale a una instalación observada. Documentar reinicios de almacenamiento y cambios de cuenta. Excluir automatización y sesiones internas. Medir las siguientes proporciones con sus recuentos.

- Conversión de carga = sesiones con mundo listo / sesiones iniciadas. Activación = jugadores nuevos que completan su primera actividad / jugadores nuevos que cargan el mundo.
- Medianas desde mundo listo hasta primer inicio y primera finalización, por separado. Informar también la fracción sin inicio o sin finalización. Separar tutorial de actividad voluntaria.
- D1, D7 y D30 = integrantes de la cohorte que regresan el día correspondiente / integrantes de la cohorte con ventana completa. Reportar duración activa, repetición voluntaria entre quienes completaron, emisión y gasto por activo y actividad, FPS, carga y errores por dispositivo.
- Tomar como hipótesis del diseño menos de 2 minutos hasta el inicio y menos de 5 hasta completar. Fijar ventana, muestra y límites de regresión tras la línea base. Comparar versiones por canal, campañas y temporada. Los tres ensayos locales no permiten evaluar esas metas.

### Validación pendiente con personas y equipos

Hacer tres arranques fríos y tres calientes por combinación prioritaria de Android medio y bajo en navegador y APK, iPhone con Safari y escritorio. Documentar modelo, sistema, navegador, calidad, red, memoria, tiempo al primer control, FPS, pausas y errores. Probar giro, turbo, freno, acera, descenso, retorno, cámara nocturna, pérdida de red, cobro, recarga y continuación. Verificar contraste, tamaño táctil y controles recortados en horizontal.

Observar de 5 a 10 jugadores nuevos con consentimiento. En la primera sesión dejarles elegir qué hacer sin explicárselo. Registrar primera decisión, pantalla de duda, ayuda requerida, primera acción, entrega, percepción del premio y siguiente elección. Después preguntar qué creían que podían hacer, qué cambió tras su acción y qué les daría motivo para regresar. Separar observación de interpretación. No se contactó a jugadores durante esta auditoría.

## 5. Resultados técnicos

| Verificación | Resultado y alcance |
|---|---|
| Compilación del cliente | Vite 6.4.3 completó la compilación. En main procesó 2 242 módulos. El fragmento principal local ocupa 6 683,70 kB y 2 109,92 kB comprimido con gzip. El de Three ocupa 576,67 kB y 145,20 kB respectivamente. Hay avisos por tamaño y mezcla de importaciones estáticas y dinámicas. Medir transferencia y ejecución antes de dividir. |
| Integridad del mundo | Los 1 001 archivos de la referencia resultaron idénticos byte por byte tanto en main como en la propuesta. Al regenerar el inventario de main solo cambió la marca temporal y se conservó la original. |
| Pruebas de Python del cliente | **718 de 720** en ambas versiones. Coinciden los dos fallos detallados abajo. Se proporcionó el editor local para ejecutar las pruebas que lo requieren. |
| Pruebas de Node de main | **19 de 19 archivos** en los grupos de cuenta, billetera, progreso, isla, feria 3D y Faro. Incluyen la verificación del catálogo. |
| Backend | Tres pruebas de villa pasaron. Las seis de regalos omitidas inicialmente por falta de PostgreSQL se ejecutaron aparte y pasaron en PostgreSQL 17 temporal. En la integración se aprobaron 13 de 13, incluidas las mismas seis más siete de jugador. La prueba de integración cubre SQL, sin una sesión real de Cognito. |
| Conducción en compilación local | En main pasaron el inicio normal y 2D. En la propuesta pasó 2D. En el arranque normal de la propuesta la prueba original marcó una advertencia externa de política de marcos de Google en modo de informe. Repitiendo con tráfico externo bloqueado, la conducción avanzó 293 px sin errores. |
| Composición del mapa | En ambas versiones la prueba enfocada detectó las tres capas en calidad media, y el lienzo visible y activo al denegar WebGL2. Se comprobaron cuadros sucesivos en 760 × 360. La prueba completa `smoke-render-zones.mjs` en main agotó 20 s esperando las capas. La secuencia de noche, descenso y regreso queda pendiente. |
| Palanca | La prueba original requiere el servidor de desarrollo porque importa módulos fuente. Allí registró errores de acceso a almacenamiento desde marcos secundarios. Restringiendo la inicialización de la prueba al documento principal pasaron ocho vehículos, giro, freno, turbo, pausa, marcha a pie y kart. Se conservó intacta la prueba original. |

**Dos fallos previos que conviene resolver primero**

1. `tests/test_materials.py:190`, `test_renderer_contains_no_authored_colour_literals`. La primera infracción reportada está en `src/render/c2d/stairLifts.js`. Al ampliar el mismo patrón se contaron ocho apariciones allí y siete en `isleLifts.js`. Mover los colores a `src/assets/materials.json`, conservar cada valor y comparar la iluminación de día y noche.
2. `tests/test_content.py:253`, `test_every_table_matches_the_literals_it_replaced`. El patrón histórico espera otro texto de la etapa s4 y la atracción anterior. Contrastar los cambios deliberados en `fc62e864` y `7b4552c6` y el [changelog del 23 de diciembre](../changelog/2026-12-23.md). Acordar excepciones acotadas o actualizar la referencia histórica con su prueba específica. Evitar restaurar contenido obsoleto solo para que pase la comparación.

## 6. Orden de trabajo y compatibilidad

La siguiente tabla propone el orden de ejecución. Mantiene los identificadores del documento de diseño. No modifica el tablero de proyecto.

| Prioridad | Trabajo | Criterio de aceptación |
|---|---|---|
| P0 · VP-01 | Fijar la línea base y reparar las dos regresiones de pruebas y la fragilidad del navegador. | Pruebas repetibles desde instalación limpia. Recorrido real hasta cobrar y volver. Evidencia con y sin WebGL2 y en teléfonos. |
| P0 · Renderizado | Revisar por separado la [propuesta de piscinas](auditoria-renderizado.md#3-limpieza-aislada-que-se-pudo-probar), commit local `4d6444bf`. | Cero operaciones medidas en el lienzo descartado, mismos píxeles en el hito, fondo visible solo en perspectiva y mundo inalterado. Verificar Faro y Parque Marino durante cambios de cámara. |
| P0 · VP-19 | Reconciliar backend y Tsuru antes de activar cuentas. | Entorno de desarrollo con acceso, avatar, importación única, compra, conflicto entre dos equipos, reconexión, revocación y borrado. Documentar propietario de cada dato. |
| P0 · VP-02 | Instrumentar el embudo tras acordar privacidad y observar jugadores nuevos. | Con y sin consentimiento, eventos deduplicados, sesiones interrumpidas, definición de cohortes y primera muestra válida. |
| P0 · VP-16 | Completar inventario privado de descubrimientos y condiciones terminales de atracciones. | Repetir, abandonar, volver a entrar y migrar sin duplicar premios ni filtrar soluciones. |
| P1 · Limpieza | Unificar contornos, revisar las exportaciones omitidas y aislar rutas antiguas del editor y Pixi. | Comparaciones visuales y pruebas del visor, recetas, formatos antiguos y editor. Una decisión reversible por cambio. |
| Tras la línea base · VP-03 a VP-07 | Probar una entrega aceptada, completada y cobrada una sola vez, con progreso consultable al regresar. | Comparar invitados y cuentas sin interferir con Recorrer. Reutilizar la misma transición para la montaña rusa cuando se distinga una vuelta completa. |

**Compatibilidad y reversión**

1. Integrar cada cambio desde una rama de trabajo a desarrollo. Conservar las claves de guardado antiguas y añadir datos opcionales con valores por defecto y esquema versionado. Mantener los identificadores de artículo, actividad, regalo, atracción y mundo.
2. Enlazar con consentimiento. Importar la partida invitada una sola vez mediante su identificador. Fusionar marcas por sus reglas actuales y confirmar operaciones de saldo en el servicio acordado. Usar una clave única por propietario, intento y premio, con transición y registro de recompensa dentro de la misma transacción.
3. Separar los interruptores de cuentas, tutorial, economía, actividades y comercio. Probar recarga a mitad de actividad, desconexión durante un cobro, dos sesiones y un cliente anterior. Mantener la cola por propietario al cerrar sesión. Ningún error de sincronización debe borrar la partida local.
4. Si aparecen huecos, congelaciones, pérdida de progreso o premios duplicados, desactivar la función afectada y volver al cliente conocido. Conservar registros, identificadores y migraciones aditivas para reconciliar. Publicar en main solo después de la validación y aprobación correspondientes.

## 7. Cómo repetir el diagnóstico

Se usaron Node 24.22.3, pnpm mediante Corepack, Vite 6.4.3, Playwright 1.62.1 y Chromium 156.0.8078.79. Preparar las dependencias del proyecto y su entorno Python. Para la suite completa el editor debe estar accesible en `world-editor`. Las herramientas de navegador aceptan `PLAYWRIGHT_CHROMIUM` como ruta al ejecutable. Usar un cliente local sin configuración de cuentas para reproducir el recorrido de invitado.

```sh
pnpm build
python3 tools/world_snapshot.py verify
pnpm test
pnpm test:account
pnpm test:wallet
pnpm test:progress
pnpm test:isle
pnpm test:feria3d
pnpm test:faro
node tools/audit-render-modules.mjs > render-modules.json
```

Iniciar en terminales separadas `pnpm dev --host 127.0.0.1 --port 8734 --strictPort` y `pnpm preview --host 127.0.0.1 --port 8799 --strictPort`. El primer servidor permite importar los pintores sin alterar el código. El segundo sirve el producto compilado.

```sh
node tools/audit-pools.mjs http://127.0.0.1:8734/ > pools-base.json
node tools/audit-mixed.mjs http://127.0.0.1:8799/
node tools/audit-first-session.mjs 'http://127.0.0.1:8799/?render=2d'
node tools/smoke.mjs http://127.0.0.1:8799/
node tools/smoke.mjs 'http://127.0.0.1:8799/?render=2d'
```

Para repetir la comparación, usar otra copia del cliente con las herramientas de auditoría y la propuesta aplicada. Reconstruir y usar sus propios puertos. En esa copia añadir `--strict` a `audit-pools.mjs` para exigir cero llamadas descartadas y cero grupos visibles en el primer cuadro mixto. Comparar `rows[].rgba` entre ambas salidas con la misma versión de navegador, fuentes y escala. El directorio de evidencias incluye los resultados originales, los de la propuesta y el resumen de pruebas. Los identificadores de los archivos compilados pueden cambiar entre entornos.
