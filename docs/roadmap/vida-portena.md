# La Ruta del Churchill — Vida Porteña

> El puerto no solo se visita. Se vive.

**Documento de diseño de juego y roadmap técnico | Versión 1.0 | 27 de diciembre de 2026**

## 1. Resumen ejecutivo

Transformar La Ruta del Churchill de una experiencia de exploración turística en un mundo abierto de simulación de vida, conducción arcade y descubrimiento cultural. El objetivo es que el jugador comprenda qué puede hacer, disfrute una actividad rápidamente, consiga recompensas significativas y encuentre motivos voluntarios para regresar.

La prioridad no es ampliar el mapa ni aumentar la calidad gráfica indiscriminadamente: es convertir el mundo existente en un espacio jugable. Conservar el modo libre, la identidad porteña y la accesibilidad móvil.

## 2. Diagnóstico del estado actual

Este diagnóstico se basa en el historial de desarrollo conocido, no en una auditoría del código desplegado ni en datos reales de sesiones. Los repositorios identificados son `chepelcr/churchill-route` y `chepelcr/churchill-route-backend`. El estado exacto de cada funcionalidad debe verificarse en main y development antes de implementar. La percepción de abandono comunicada por el propietario es una señal, no una medición de retención.

| Sistema trabajado hasta ahora | Valor actual | Riesgo o oportunidad |
|---|---|---|
| Recreación 3D de Puntarenas: faro, estadio Lito Pérez, parque Mora y Cañas, Paseo de los Turistas, ACON, matadero | Identidad, nostalgia y descubrimiento | Una visita puede agotar la novedad si no hay actividades asociadas |
| Vehículos, conducción y garaje | Libertad y personalización | Si las mejoras no cambian objetivos o desempeño, su valor puede ser principalmente cosmético |
| Avatar, accesorios, tienda y churchilmonedas | Identidad y economía inicial | Sin fuentes recurrentes de ingresos y metas claras, la economía pierde relevancia |
| Feria y villa navideña: carrusel, faroles, campana, buzón, pesebre | Interacciones y contenido estacional | Las interacciones aisladas pueden carecer de continuidad |
| NPCs, tráfico, música y ciclos día/noche | Ambientación y sensación de vida | Convertir personajes y horarios en oportunidades de juego |
| Modo fotográfico y biblioteca (trabajados previamente) | Expresión y recuerdos | Incorporar retos y colecciones; verificar persistencia actual |
| Publicaciones y reels | Adquisición de jugadores | La promesa del anuncio debe coincidir con la primera sesión |

### 2.1. Por qué podrían entrar una vez y marcharse

| Hipótesis | Señal a buscar | Respuesta |
|---|---|---|
| No saben qué hacer | Salida antes de iniciar actividad; muchos cambios de menú | Primera misión guiada y sugerencia contextual |
| La novedad visual se agota | Exploran varios lugares pero no vuelven | Pasaporte, trabajos, historias y retos |
| No existe una meta personal clara | Pocas compras o mejoras; monedas sin uso | Progresión visible y objetivos elegibles |
| Hay demasiada fricción inicial | Abandono durante carga, registro, personalización o controles | Invitado, carga optimizada y tutorial opcional |
| Falta respuesta a las acciones | Interacciones sin repetición | Feedback audiovisual, resultados y recompensas |
| No cambia lo que pueden hacer al volver | D1 y D7 bajos tras completar primera sesión | Actividades rotativas y progreso persistente |
| Rendimiento móvil insuficiente | FPS bajos, errores, abandono por navegador | Presupuestos de rendimiento y pruebas reales |

No asumir que todas las hipótesis son ciertas. Medir primero, observar sesiones y entrevistar jugadores. No confundir problemas de adquisición con problemas de retención.

## 3. Visión y principios

- Libertad: explorar sin obligación de aceptar misiones.
- Identidad local: personajes, historia, gastronomía, lugares y eventos de Puntarenas.
- Accesibilidad: controles táctiles claros, navegación contextual, opciones de cámara y calidad gráfica.
- Progreso significativo: cada actividad ofrece una meta, feedback y una recompensa comprensible.
- Retención saludable: sin castigos por ausencias, recompensas aleatorias de pago ni presión artificial.
- Reutilización: cada lugar nuevo puede registrar actividades en un motor común.

Referencias conceptuales: Forza Horizon (eventos y conducción), Animal Crossing (pertenencia y rutinas), GTA (libertad y trabajos), Pokémon GO (descubrimiento y colecciones). Adaptar mecánicas, no copiar marcas, interfaces ni recursos.

## 4. Ciclo central de juego

```mermaid
flowchart LR
 A[Explorar] --> B[Elegir actividad]
 B --> C[Completar reto]
 C --> D[Ganar monedas y XP]
 D --> E[Personalizar o mejorar]
 E --> F[Desbloquear experiencias]
 F --> A
```

Ciclo corto: 1–5 minutos por actividad. Ciclo medio: completar una colección, ahorrar para una mejora o subir de nivel. Ciclo largo: construir una identidad, dominar profesiones, adquirir propiedades y participar en temporadas.

## 5. Experiencia inicial y UX

### Tu primer día en el puerto

| Tiempo orientativo | Experiencia | Aprendizaje |
|---|---|---|
| 0:00–0:30 | Bienvenida breve de un NPC | Qué es el juego y qué puedo hacer |
| 0:30–1:30 | Elegir avatar y vehículo inicial; permitir omitir | Personalización y movimiento |
| 1:30–3:00 | Recorrido guiado por el Paseo | Conducción, cámara y navegación |
| 3:00–4:00 | Visitar el faro y recibir primer sello | Interacción, recompensa y progreso |
| 4:00–5:00 | Elegir trabajo, reto o exploración libre | Autonomía y siguiente objetivo |

Permitir iniciar como invitado, conservar progreso local y ofrecer vincular cuenta después. Resolver conflictos de sincronización sin duplicar recompensas. El tutorial se puede omitir, repetir o abandonar sin bloquear el mundo.

HUD: objetivo activo, distancia, minimapa/ruta, interacción contextual, monedas y nivel cuando aporten valor. Ocultar controles irrelevantes según vehículo, modo a pie o cámara. Mapa con filtros de trabajos, carreras, sitios históricos, comercios y eventos. Mostrar estado de actividad, recompensa y requisitos antes de aceptarla. Evitar múltiples ventanas simultáneas. Validar legibilidad en móviles y navegadores internos de redes sociales; mantener alternativa de navegador externo cuando corresponda.

## 6. Catálogo de mecánicas

| Mecánica | Experiencia mínima | Evolución |
|---|---|---|
| Pasaporte porteño | Visitar faro, parque, estadio y otros puntos; sello único, reseña y premio | Colecciones por barrio, historia y fotografía |
| Tuk-tuk | Recoger NPC, llevarlo a destino y cobrar | Turismo, satisfacción y rutas especiales |
| Moto | Entregar pedidos | Prioridades y rutas alternativas |
| Bicicleta | Entregas cortas | Circuitos y retos de habilidad |
| Pick-up | Transportar mercancías | Capacidad y contratos |
| Shuttle | Recorrido turístico con paradas | Rutas temáticas y pasajeros múltiples |
| Conducción | Contrarreloj con checkpoints | Récords personales, circuitos, estacionamiento |
| Fotografía | Capturar un lugar o condición de luz | Álbumes, exposiciones y colecciones |
| NPCs | Diálogo y misión contextual | Rutinas, historias y reputación |
| Feria y villa | Actividades existentes con objetivos y recompensas | Eventos y colecciones de temporada |
| Propiedades | Espacio personal decorable | Trofeos, muebles y negocios |

### 6.1. El Churchill como actividad emblemática

Crear un puesto de churchills que conecte la gastronomía porteña con la economía. Aunque el nombre del juego hace referencia al Churchill, no debe ser solo un objeto decorativo.

MVP: recibir pedido de NPC, seleccionar vaso e ingredientes, preparar hielo y sirope, agregar leche en polvo, leche condensada y helado según receta definida, entregar y recibir evaluación. Validar recetas y variantes con referencias locales antes de publicarlas. Controles táctiles sencillos, sin depender de precisión extrema. Evaluar orden, ingredientes y tiempo de manera comprensible; ofrecer modo relajado sin cronómetro.

Progresión: recetas, ingredientes, decoración del puesto, clientes habituales y encargos de eventos. Integrar entregas en moto o bicicleta como actividades posteriores. Evitar introducir inventario complejo, simulación de proveedores o administración empresarial en el MVP.

## 7. Progresión y economía

Nivel global independiente del nivel de vehículo. Reputación opcional por turismo, conducción, comercio y fotografía. No bloquear la visita a lugares emblemáticos por nivel.

| Nivel | Rango propuesto | Desbloqueo |
|---|---|---|
| 1 | Visitante | Vehículo inicial |
| 5 | Explorador | Accesorios |
| 10 | Porteño | Trabajos adicionales |
| 15 | Porteño de corazón | Propiedades cuando estén disponibles |
| 25 | Experto del puerto | Vehículos especiales |
| 50 | Leyenda del puerto | Trofeos y cosméticos |

Valores iniciales de prueba, no balance definitivo: viaje tuk-tuk 150 CM, reto 250 CM, descubrimiento 100 CM, primer sello tutorial 250 CM (premio total especial, no acumulado automáticamente con el premio normal), accesorio 300 CM, motor 1.500 CM, vehículo 5.000 CM, propiedad 15.000 CM. Tres viajes, dos retos y dos descubrimientos normales producen 1.150 CM. Definir recompensas según tiempo, dificultad y posibilidad de repetición; controlar inflación sin penalizar el juego casual.

Mejoras por vehículo: motor (aceleración), tracción (agarre), frenos (distancia de frenado), manejo (respuesta). Límites por categoría y nivel; evitar que una mejora vuelva trivial una actividad. Mantener color y equipamiento independientes por vehículo.

## 8. Mundo vivo y calendario

Horarios del mundo: 06:00 pescadores y entregas; 12:00 turismo y comercios; 17:30 fotografía y paseos; 20:00 feria y actividades nocturnas. Son horarios de diseño, no horarios reales de establecimientos. Usar rutinas simplificadas y activación por proximidad para preservar rendimiento. Permitir acceder a actividades esenciales sin esperar horas reales.

Contenido diario: pedidos y retos fotográficos. Semanal: carreras y búsquedas. Mensual: colecciones y accesorios. Estacional: carnavales, Semana Santa, Navidad y fiestas locales, con calendario validado. Permanente: barrios, historias y nuevos puntos de interés. Sin pérdida de rachas ni castigos por ausencias.

## 9. Arquitectura propuesta

Auditar primero el stack, persistencia, economía, inventario, mapas, NPCs y contratos FE/BE existentes. Reutilizar módulos y no imponer una migración tecnológica. Separar reglas de actividad, presentación y persistencia.

### Motor de actividades

- Definiciones versionadas: `activityId`, `type`, `title`, `location`, `requirements`, `objectives`, `reward`, `repeatPolicy`, `availability`, `version`.
- Instancia por jugador: `instanceId`, `playerId`, `definitionVersion`, `status`, `progress`, `startedAt`, `completedAt`.
- Estados: disponible → aceptada → en progreso → completada → recompensa entregada. Cancelada y fallida como salidas explícitas; permitir reintento según política.
- Objetivos reutilizables: visitar zona, interactuar con NPC, recoger/entregar, pasar checkpoints, tomar foto, preparar receta.
- Eventos de dominio: `location_entered`, `npc_interacted`, `passenger_picked_up`, `delivery_completed`, `checkpoint_passed`, `photo_captured`, `recipe_completed`.
- Registrar actividades desde lugares y NPCs; evitar lógica duplicada entre vistas 2D/3D si ambas siguen disponibles.

### Persistencia y seguridad

Backend como autoridad para saldo, XP, desbloqueos y premios cuando exista cuenta conectada. Usar identificadores idempotentes por instancia y recompensa; validar requisitos y transiciones; impedir doble cobro al reconectar o refrescar. Persistir actividad y premio de forma atómica o con mecanismo transaccional equivalente. Validar límites de velocidad, secuencia de checkpoints y plausibilidad de resultados según el riesgo; no confiar únicamente en el cliente. Para invitado, distinguir progreso local de recompensas verificadas; definir reconciliación al vincular cuenta.

Contratos conceptuales, sujetos al backend actual: consultar actividades, aceptar actividad, reportar progreso, completar, consultar perfil y pasaporte. Versionar esquemas, añadir migraciones compatibles y pruebas de contrato. No introducir nuevos servicios sin necesidad demostrada.

## 10. Roadmap y orden de implementación

Estimaciones orientativas para un desarrollador con apoyo de agentes, no compromisos de entrega. Cada fase debe pasar sus criterios de aceptación antes de ampliar alcance.

### Fase 0 — Auditoría y línea base (3–5 días)

1. Revisar main y development de frontend y backend, documentación y despliegues.
2. Inventariar sistemas existentes, funcionalidades parciales, deuda y persistencia.
3. Recorrer primera sesión en Android, iOS y escritorio; medir carga, FPS, errores y controles.
4. Instrumentar eventos mínimos y definir cohortes; entrevistar/observar entre 5 y 10 jugadores nuevos como prueba cualitativa.
5. Documentar embudo actual y fijar objetivos de mejora tras obtener línea base.

Salida: diagnóstico verificable, backlog priorizado, métricas disponibles y plan de compatibilidad. No declarar causas de abandono sin evidencia.

### Fase 1 — Enganche inicial (1–2 semanas)

1. Motor de actividades y estados; persistencia y recompensas idempotentes.
2. XP y nivel mínimo, integración con churchilmonedas existentes.
3. HUD contextual y navegación a objetivos.
4. Tutorial opcional y primera visita al faro.
5. Pasaporte con 3–5 lugares iniciales y premios únicos.
6. Instrumentación y pruebas de flujo completo.

Aceptación: un jugador nuevo puede comenzar, completar primera actividad y entender su recompensa sin ayuda externa; puede omitir tutorial; progreso persiste; no hay doble premio; modo libre sigue disponible. Probar desconexión, recarga, cancelación y controles móviles.

### Fase 2 — Jugabilidad repetible (2–4 semanas)

1. Trabajo de tuk-tuk como primera actividad repetible, reutilizando NPCs y rutas.
2. Entregas en moto/bicicleta a partir del mismo motor.
3. Contrarreloj con checkpoints y récord personal.
4. Mejoras funcionales de garaje y balance inicial.
5. Minijuego de preparar churchills, con un puesto y pocas recetas.
6. Expandir a pick-up y shuttle solo después de validar las actividades iniciales.

Aceptación: al menos tres tipos de actividad repetible, recompensas coherentes, mejoras perceptibles, rutas sin bloqueos y minijuego accesible. Medir repetición voluntaria y economía por minuto.

### Fase 3 — Retención y mundo vivo (2–3 semanas)

1. Configuración de rotaciones diarias y semanales con zona horaria definida.
2. Retos fotográficos y colecciones.
3. NPCs recurrentes con diálogos y rutinas ligeras.
4. Integrar feria, villa y eventos culturales al motor.
5. Reputación por actividad y ajuste de recompensas con datos.

Aceptación: contenido cambia sin requerir un nuevo build cuando la arquitectura lo permita; no se pierde progreso por ausencia; actividades vencidas se manejan correctamente; rendimiento no se degrada significativamente respecto a la línea base.

### Fase 4 — Pertenencia y expansión (4+ semanas, condicionada a resultados)

1. Propiedad personal decorable y exhibición de trofeos/fotos.
2. Negocio de churchills y progresión comercial ampliada.
3. Clasificaciones opcionales y compartir logros, con controles de privacidad.
4. Evaluar multijugador asincrónico antes de tiempo real.
5. Nuevos barrios con actividades desde su lanzamiento.

Aceptación: persistencia segura, personalización significativa y evidencia de demanda. No comenzar multijugador en tiempo real sin validar retención, presupuesto y arquitectura.

## 11. Backlog prioritario

| ID | Entregable | Prioridad | Dependencia |
|---|---|---|---|
| VP-01 | Auditoría FE/BE y primera sesión | P0 | Ninguna |
| VP-02 | Telemetría base | P0 | VP-01 |
| VP-03 | Motor de actividades | P0 | VP-01 |
| VP-04 | Recompensas, XP y persistencia | P0 | VP-03 |
| VP-05 | HUD y navegación contextual | P0 | VP-03 |
| VP-06 | Tutorial opcional | P0 | VP-04, VP-05 |
| VP-07 | Pasaporte porteño | P0 | VP-04, VP-05 |
| VP-08 | Trabajo tuk-tuk | P1 | VP-03–05 |
| VP-09 | Entregas | P1 | VP-08 |
| VP-10 | Contrarreloj | P1 | VP-03–05 |
| VP-11 | Mejoras de vehículos | P1 | VP-04, VP-10 |
| VP-12 | Minijuego Churchill | P1 | VP-03–04 |
| VP-13 | Rotaciones y calendario | P2 | VP-08–12 |
| VP-14 | NPCs y fotografía | P2 | VP-03, VP-13 |
| VP-15 | Propiedades y social | P3 | Validación de fases anteriores |

## 12. Analítica y validación

Eventos: `session_started`, `world_ready`, `tutorial_started`, `tutorial_step_completed`, `tutorial_skipped`, `activity_viewed`, `activity_started`, `activity_completed`, `activity_cancelled`, `reward_granted`, `purchase_completed`, `vehicle_upgraded`, `session_ended`, `performance_sample`, `client_error`. Incluir versión de juego, tipo de dispositivo, navegador, actividad y sesión seudónima; evitar datos personales innecesarios. Usar heartbeat para estimar sesiones cuando el navegador cierre sin evento final. Definir consentimiento y retención de datos según corresponda.

| Métrica | Definición |
|---|---|
| Activación | Jugadores nuevos que completan primera actividad / jugadores nuevos que cargan el mundo |
| Tiempo a primera actividad | Mediana desde world_ready hasta activity_started/completed, por separado |
| Conversión de carga | world_ready / session_started |
| Retención D1/D7/D30 | Proporción de cohorte nueva que vuelve en el día correspondiente, con zona horaria consistente |
| Duración | Mediana de tiempo activo, excluyendo inactividad según regla documentada |
| Repetición | Jugadores que repiten voluntariamente una actividad / quienes la completaron |
| Economía | Monedas emitidas y gastadas por jugador activo y por actividad |
| Rendimiento | FPS, tiempos de carga y errores segmentados por dispositivo |

Objetivos iniciales de experimento: primera actividad iniciada en menos de 2 minutos de mediana y completada en menos de 5; mejorar activación y D1/D7 frente a línea base sin empeorar carga ni errores. Son metas propuestas, no resultados. Definir tamaño de muestra y ventana antes de comparar; si hay poco tráfico, complementar con observación cualitativa. Comparar cohortes por versión y canal de adquisición. No atribuir causalidad a una comparación antes/después sin considerar campañas y estacionalidad.

## 13. QA, despliegue y riesgos

Trabajar en rama de feature, integrar en development, probar Amplify preview si sigue siendo el entorno vigente, y promover a main con aprobación. Revisar sincronización de ramas y compatibilidad backend/frontend. Usar feature flags para tutorial, economía y actividades nuevas; plan de rollback que preserve progreso. No ejecutar cambios destructivos en producción.

Pruebas: unitarias de estados y recompensas, integración de persistencia, E2E de tutorial y actividades, pruebas de navegación/colisiones, dispositivos táctiles, recarga, pérdida de red, cambio de cámara, ciclo día/noche y regresión de tienda/garaje/villa. Probar FPS y memoria en dispositivos de gama media y baja. Verificar accesibilidad de controles y contraste.

Riesgos: alcance excesivo (limitar MVP), economía explotable (validación e idempotencia), saturación de HUD (divulgación progresiva), pérdida de identidad (contenido local), rendimiento (LOD y activación por proximidad), datos insuficientes (pruebas cualitativas), desalineación de ramas (integración frecuente).

## 14. Definición del primer lanzamiento

Vida Porteña 1.0 debería entregar un recorrido inicial claro, pasaporte, XP, economía conectada, al menos un trabajo repetible, un reto de conducción y el puesto de churchills si su prototipo demuestra ser divertido. Publicar por incrementos; no esperar propiedades ni multijugador. La primera iteración técnica debe comenzar por VP-01 a VP-07, con un corte vertical completo desde objetivo hasta recompensa persistida.

Decisiones pendientes: stack y estado real de módulos, valores de economía, vehículos iniciales, receta local, duración del ciclo día/noche, proveedor de analítica y alcance exacto del lanzamiento. Validar con el propietario antes de comprometer cambios de producto o despliegues.

**Principio final:** cada nuevo espacio del puerto debe ofrecer algo que descubrir, algo que hacer o algo que recordar. La belleza del mundo atrae; la experiencia de jugar es lo que debe sostener el regreso.