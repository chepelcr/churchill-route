# La Ruta del Churchill — Vida Porteña

> El puerto no solo se visita, se vive

**Documento de diseño de juego y roadmap técnico | Versión 1.2 | 28 de diciembre de 2026**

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

### 2.2. Isla y Tsuru: activos estratégicos existentes

El propietario confirma que existe una isla con la montaña rusa de la feria y al menos algunos easter eggs, y que los avatares de Churchill provienen de Tsuru. Las ferias virtuales de Tsuru están en desarrollo y se prevé integrar las cuentas de ambos proyectos. Auditar implementación, persistencia, secretos y contratos antes de asumir que están listos. La isla permite probar actividades sin ampliar el mapa; Tsuru permite conectar descubrimiento virtual con comercios reales. Ninguno sustituye la necesidad de validar el enganche inicial.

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

### 6.2. Isla de las aventuras

Nombre de trabajo para la isla existente de la montaña rusa; no implica renombrarla oficialmente. Convertirla en laboratorio de jugabilidad y destino recurrente.

| Actividad | MVP | Evolución |
|---|---|---|
| Montaña rusa | Completar recorrido y obtener XP según política de repetición | Retos especiales y récords cuando corresponda |
| Easter eggs | Registrar descubrimientos existentes y otorgar logro único | Secretos por hora, condiciones ambientales y temporada |
| Búsqueda del tesoro | Pistas y objetos distribuidos por la isla | Misterios encadenados y recompensas cosméticas |
| Exploración | Miradores, rincones y sellos | Colecciones y rutas alternativas |
| Fotografía | Capturas en puntos y condiciones definidos | Álbumes y exposiciones |
| Feria | Juegos de habilidad y puntuación personal | Premios y eventos comunitarios |
| NPCs | Encargos y diálogos | Historias que continúan en varias sesiones |

**Los secretos del puerto:** sección de perfil con progreso, descubrimientos obtenidos y pistas opcionales. No revelar coordenadas ni nombres de secretos pendientes; no exponer soluciones en catálogos públicos. Inventariar los easter eggs existentes sin sustituirlos ni publicar sus ubicaciones. El registro debe funcionar en todo el mapa, no solo en la isla. Cada secreto tendrá identificador estable, condición de descubrimiento, pista, recompensa, versión y política de disponibilidad; persistir descubrimiento único por jugador, con reconciliación de invitados. Evitar recompensas explotables por recarga. Los secretos temporales no deben bloquear progreso esencial ni exigir conexión a horas reales incómodas.

**El misterio de la isla:** ejemplo de misión encadenada: NPC cuenta una historia, jugador encuentra pista cerca de la montaña rusa, recupera objeto, vuelve en condiciones nocturnas del juego y resuelve el misterio para obtener un accesorio. Permitir pausar, retomar y consultar pistas sin revelar soluciones. Validar referencias culturales antes de publicar.

Criterios: recorrido y descubrimiento funcionan con controles móviles, recompensas idempotentes, progreso persistente, pistas accesibles, modo libre intacto y sin degradación relevante de FPS. Medir visitas, repetición de atracciones, descubrimientos y finalización de cadenas sin registrar coordenadas secretas en analítica general.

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

### 9.1. Integración estratégica y técnica con Tsuru

Churchill y Tsuru son proyectos hermanos de Pacific Code Labs. Tsuru aporta la base de avatares y desarrolla ferias virtuales; Churchill aporta el mundo inmersivo, la exploración y la jugabilidad. La visión es que un jugador pueda descubrir un comercio real, consultar su catálogo y realizar un encargo real desde el videojuego, con gestión comercial en Tsuru.

| Dominio | Autoridad propuesta |
|---|---|
| Identidad, autenticación y perfil base | Identidad compartida, diseño a validar con ambos repositorios |
| Avatar base | Tsuru / librería compartida versionada |
| Accesorios | Compartidos cuando sean compatibles; específicos por aplicación cuando corresponda |
| Organizaciones, comercios, ferias, catálogo, precios y disponibilidad | Tsuru |
| Pedidos, pagos reales, cumplimiento y soporte comercial | Tsuru |
| Representación 3D, posición y navegación de stands | Churchill |
| XP, misiones, secretos, vehículos, propiedades y churchilmonedas | Churchill |

**Flujo de usuario:** acercarse a un stand identificado como comercio real → consultar catálogo y disponibilidad de Tsuru → elegir productos → revisar precio en colones, entrega/retiro, condiciones y comercio responsable → confirmar explícitamente → crear pedido en Tsuru → seguir estado y obtener soporte. Permitir explorar sin comprar; solicitar autenticación cuando sea necesaria. No confundir pedidos simulados de NPCs con encargos reales. SINPE es una opción prevista, no una integración verificada; confirmar mecanismo de conciliación y estado de pago antes de marcarlo pagado.

**Identidad y avatares:** auditar proveedores y cuentas existentes; diseñar identificador estable compartido, SSO, vinculación consentida, recuperación, migración y resolución de conflictos. No fusionar cuentas solo por coincidencia de correo. Versionar esquema de avatar y assets; preservar personalizaciones y separar permisos de accesorios. Probar cierre de sesión, revocación y compatibilidad de clientes antiguos.

**Contratos y resiliencia:** APIs versionadas para ferias, stands, comercios, catálogos y pedidos. Mapear identificadores de Tsuru a ubicaciones y modelos 3D en Churchill; cachear información pública con caducidad y revalidar precios/stock antes de confirmar. Usar idempotencia para crear pedidos, autorización por usuario y comercio, auditoría y validación de estados en servidor. Eventos conceptuales: `fair_published`, `stand_updated`, `catalog_updated`, `order_status_changed`; evaluar SNS/EventBridge solo si encajan con la arquitectura existente. Reintentos, deduplicación y recuperación de eventos. Si Tsuru falla, mantener el juego disponible y deshabilitar temporalmente operaciones comerciales; nunca simular éxito de compra.

**Economías separadas:** churchilmonedas para bienes virtuales; colones para productos y servicios reales. Sin conversión implícita, ni compra real obligatoria para ganar XP o progresar. Identificar contenido patrocinado, condiciones de cupones y precios reales. Verificar comercios, protección de menores, consentimiento, minimización de datos, condiciones de entrega, cancelaciones, devoluciones y obligaciones aplicables antes del piloto. No almacenar credenciales de pago en Churchill.

**Ferias híbridas:** feria del agricultor, emprendedores, artesanos, gastronomía y temporadas; permitir que organizaciones gestionen eventos desde Tsuru y soliciten representación mediante plantillas de stands. La isla puede albergar ferias especiales sin desplazar sus atracciones. Misiones: Sabores del puerto, Apoyá lo local, Ruta del artesano, El mejor Churchill, Fotógrafo de la feria y Pasaporte comercial. Premiar descubrimiento e interacción, no gasto real. Eventos patrocinados y cupones son opcionales y transparentes.

**Principios económicos vinculantes del diseño:** Tsuru es una iniciativa de economía social solidaria. Participar en ferias virtuales y disponer de puestos comerciales será gratuito; ninguna de las dos plataformas cobrará comisiones sobre ventas ni condicionará la visibilidad básica a pagos. Los negocios conservan sus ingresos sin deducciones de la plataforma; informar por separado cualquier costo externo de pago o entrega. La sostenibilidad se buscará mediante financiación independiente de las ventas y de la participación comercial, según la sección 16. El acceso básico gratuito al videojuego se mantiene como propuesta.

**Piloto:** una feria, pocos comercios verificados, catálogo de solo lectura primero, luego pedidos reales bajo feature flag. Aceptación: identidad vinculada sin duplicar progreso, avatar compatible, catálogo consistente, pedido confirmado una sola vez, estado verificable en Tsuru, separación clara de monedas, soporte y cancelación definidos, y juego funcional ante caída comercial. Medir descubrimiento de stands, consultas, conversión voluntaria y errores, separando analítica comercial de juego.

## 10. Roadmap y orden de implementación

Estimaciones orientativas para un desarrollador con apoyo de agentes, no compromisos de entrega. Cada fase debe pasar sus criterios de aceptación antes de ampliar alcance.

### Estado al 1 de enero de 2027

| Fase | Punto | Estado |
|---|---|---|
| 0 | Auditoría, limpieza y medición local | Hecho. Faltan las pruebas en teléfonos reales y observar de 5 a 10 jugadores nuevos |
| 1.1 | Actividades con estados y premios que no se repiten | Hecho (`src/domain/port.js`) |
| 1.2 | XP y nivel con las churchilmonedas de siempre | Hecho |
| 1.3 | Objetivo a la vista y navegación | Hecho en `development`: en Historia se ve la misión que sigue, el ancla lleva a su puesto y se completa ahí mismo (`src/game/missions.js`) |
| 1.4 | Tutorial dentro de la misión 1 y primera visita al Faro | Hecho |
| 1.5 | Pasaporte con 3 a 5 lugares | Hecho: Faro, Balneario, Iglesia del Carmen, Catedral y El Churchill Perdido (éste en `development`) |
| 1.6 | Medición del recorrido completo | A medias: se mide en el aparato con `?fase0=1`; no se envía nada |
| 1.7 | Registro de secretos y logros | Hecho (en `development`): once secretos, cinco de la isla y seis de la ciudad, con su página de pistas |

**Lo que cierra la fase 1:** el recorrido completo medido en teléfonos de verdad (1.6). La página «Secretos del puerto» y el pasaporte de quien entra con su cuenta ya están en `development`; el segundo se verá cuando se enciendan las cuentas.

**La que sigue es la fase 2, jugabilidad repetible.** Empieza por el trabajo de tuk-tuk: recoger a alguien del puerto, llevarlo y cobrar, sobre el mismo motor de actividades.

### Fase 0 — Auditoría y línea base (3–5 días)

1. Revisar main y development de frontend y backend, documentación y despliegues.
2. Inventariar sistemas existentes, funcionalidades parciales, deuda y persistencia; incluir isla, montaña rusa y easter eggs sin revelar sus ubicaciones.
   - Auditar también Tsuru, identidad, avatares, ferias y contratos comerciales; definir responsables y dependencias compartidas.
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
7. Registro global de secretos y logros, integrar los descubrimientos existentes con premios únicos.

Aceptación: un jugador nuevo puede comenzar, completar primera actividad y entender su recompensa sin ayuda externa; puede omitir tutorial; progreso persiste; no hay doble premio; modo libre sigue disponible. Probar desconexión, recarga, cancelación y controles móviles.

### Fase 2 — Jugabilidad repetible (2–4 semanas)

1. Trabajo de tuk-tuk como primera actividad repetible, reutilizando NPCs y rutas.
2. Entregas en moto/bicicleta a partir del mismo motor.
3. Contrarreloj con checkpoints y récord personal.
4. Mejoras funcionales de garaje y balance inicial.
5. Minijuego de preparar churchills, con un puesto y pocas recetas.
6. Expandir a pick-up y shuttle solo después de validar las actividades iniciales.
7. Primer corte vertical de isla: montaña rusa, búsqueda de pistas, exploración y un juego de feria; reutilizar el motor común.

Aceptación: al menos tres tipos de actividad repetible, recompensas coherentes, mejoras perceptibles, rutas sin bloqueos y minijuego accesible. Medir repetición voluntaria y economía por minuto.

### Fase 3 — Integración comercial con Tsuru (estimación pendiente de auditoría)

1. Implementar identidad compartida y compatibilidad de avatares según el diseño iniciado en fase 0.
2. Definir contratos de ferias, stands y catálogos; representar un comercio real de prueba.
3. Piloto de catálogo de solo lectura y navegación contextual.
4. Habilitar pedidos reales únicamente tras validar pagos, privacidad, soporte, comercios y condiciones de entrega.
5. Probar idempotencia, resiliencia y separación de economías; medir resultados del piloto.

Aceptación: criterios del piloto de sección 9.1. Esta fase no bloquea la publicación de mejoras de jugabilidad; si Tsuru no está listo, continuar con contenido virtual sin simular operaciones reales.

### Fase 4 — Retención y mundo vivo (2–3 semanas para alcance base; ampliación por estimar)

1. Configuración de rotaciones diarias y semanales con zona horaria definida.
2. Retos fotográficos y colecciones.
3. NPCs recurrentes con diálogos y rutinas ligeras.
4. Integrar feria, villa y eventos culturales al motor.
5. Reputación por actividad y ajuste de recompensas con datos.
6. Misterios encadenados, secretos nocturnos y eventos de la isla.
7. Ferias híbridas y misiones comerciales opcionales cuando el piloto Tsuru esté validado.

Aceptación: contenido cambia sin requerir un nuevo build cuando la arquitectura lo permita; no se pierde progreso por ausencia; actividades vencidas se manejan correctamente; rendimiento no se degrada significativamente respecto a la línea base.

### Fase 5 — Pertenencia y expansión (4+ semanas, condicionada a resultados)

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
| VP-16 | Inventario de isla y secretos existentes | P0 | VP-01 |
| VP-17 | Registro global de secretos y logros | P0 | VP-03–04, VP-16 |
| VP-18 | Actividades de isla y montaña rusa | P1 | VP-17, VP-05 |
| VP-19 | Auditoría Tsuru, identidad y avatares | P0 | VP-01 |
| VP-20 | Identidad compartida y migración | P1 | VP-19 |
| VP-21 | Contratos de ferias, stands y catálogo | P1 | VP-19 |
| VP-22 | Piloto de pedidos reales y seguridad comercial | P2 | VP-20–21 |
| VP-23 | Misterios encadenados y secretos dinámicos | P2 | VP-17–18, VP-13 |
| VP-24 | Ferias híbridas y misiones comerciales | P2 | VP-22, VP-13 |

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

Añadir eventos de descubrimiento, visitas a isla, atracciones completadas, pistas consultadas, stands visitados, catálogo consultado y errores de integración. Medir embudo comercial por separado, sin enviar datos personales de pedidos ni ubicaciones secretas a telemetría de juego.

## 13. QA, despliegue y riesgos

Trabajar en rama de feature, integrar en development, probar Amplify preview si sigue siendo el entorno vigente, y promover a main con aprobación. Revisar sincronización de ramas y compatibilidad backend/frontend. Usar feature flags para tutorial, economía y actividades nuevas; plan de rollback que preserve progreso. No ejecutar cambios destructivos en producción.

Pruebas: unitarias de estados y recompensas, integración de persistencia, E2E de tutorial y actividades, pruebas de navegación/colisiones, dispositivos táctiles, recarga, pérdida de red, cambio de cámara, ciclo día/noche y regresión de tienda/garaje/villa. Probar FPS y memoria en dispositivos de gama media y baja. Verificar accesibilidad de controles y contraste.

Riesgos: alcance excesivo (limitar MVP), economía explotable (validación e idempotencia), saturación de HUD (divulgación progresiva), pérdida de identidad (contenido local), rendimiento (LOD y activación por proximidad), datos insuficientes (pruebas cualitativas), desalineación de ramas (integración frecuente).

## 14. Definición del primer lanzamiento

Vida Porteña 1.0 debería entregar un recorrido inicial claro, pasaporte, XP, economía conectada, al menos un trabajo repetible, un reto de conducción y el puesto de churchills si su prototipo demuestra ser divertido. Publicar por incrementos; no esperar propiedades ni multijugador. La primera iteración técnica debe comenzar por VP-01 a VP-07, VP-16 y VP-19, con un corte vertical completo desde objetivo hasta recompensa persistida.

Decisiones pendientes: stack y estado real de módulos, valores de economía, vehículos iniciales, receta local, duración del ciclo día/noche, proveedor de analítica y alcance exacto del lanzamiento. Validar con el propietario antes de comprometer cambios de producto o despliegues.

**Principio final:** cada nuevo espacio del puerto debe ofrecer algo que descubrir, algo que hacer o algo que recordar. La belleza del mundo atrae; la experiencia de jugar es lo que debe sostener el regreso.

## 15. Control de cambios

- v1.0: diseño base y roadmap de enganche, progresión y jugabilidad.
- v1.1: isla de las aventuras, easter eggs globales, integración estratégica y técnica con Tsuru, ferias híbridas, economía real separada, roadmap y backlog ampliados. Se mantiene el eslogan oficial: **El puerto no solo se visita, se vive**.

Pendiente: auditoría real de ambos proyectos, inventario de secretos, contratos de identidad y comercio, y estimación de las fases ampliadas. Las propuestas no constituyen funcionalidades ya implementadas.


- v1.2: principios de economía social solidaria, sostenibilidad sin comisiones ni cobro de participación, colaboración creativa, formación de equipo y estrategia de financiación.

## 16. Sostenibilidad, impacto social y colaboración comunitaria

### 16.1. Situación de partida y propósito

La Ruta del Churchill es actualmente una iniciativa independiente desarrollada por José Pablo Campos Solano, sin equipo de desarrollo ni financiación externa. Pacific Code Labs enmarca la visión de proyectos hermanos Churchill y Tsuru. El propósito es dar a conocer Puntarenas, preservar y compartir su identidad cultural, ofrecer entretenimiento y ampliar oportunidades digitales para su comunidad. La sostenibilidad económica del desarrollador y de un futuro equipo es legítima y necesaria, pero no debe comprometer los ingresos de los negocios participantes.

### 16.2. Compromisos de economía social solidaria

- Comisión de plataforma sobre ventas reales: 0%, tanto en Tsuru como en Churchill.
- Participación en ferias virtuales: gratuita; no cobrar inscripción, alquiler de puesto ni acceso comercial básico.
- No introducir cargos equivalentes bajo otros nombres, ni exigir patrocinios, membresías o compras para acceder a las ferias o a la visibilidad básica.
- Mantener las economías virtual y real separadas. No condicionar el progreso del jugador a compras reales.
- Informar claramente costos externos de procesamiento o entrega si existen; no prometer que terceros son gratuitos.
- Diseñar reglas transparentes de acceso, moderación y representación comercial; evitar favorecer a negocios por su capacidad de pago.
- Revisar cualquier futura propuesta de ingresos contra estos principios antes de aprobarla.

### 16.3. Fuentes de financiación compatibles

| Alternativa | Alcance y condiciones |
|---|---|
| Patrocinios | Financiar zonas, eventos culturales o desarrollo; identificación transparente, sin exigir pago a feriantes ni alterar su acceso básico. |
| Fondos concursables y cooperación | Investigar convocatorias de innovación, cultura, turismo y economía social solidaria; verificar elegibilidad y fechas. |
| Alianzas institucionales | Explorar universidades, municipalidad, ICT, Ministerio de Cultura y Juventud e INFOCOOP; no presentar como alianzas existentes. |
| Crowdfunding y aportes voluntarios | Metas públicas, uso de fondos transparente, sin prometer retornos financieros. |
| Membresías de apoyo y cosméticos | Beneficios virtuales opcionales, sin ventajas injustas ni restricciones al comercio gratuito. |
| Servicios tecnológicos y licenciamiento | Proyectos a medida para terceros y adaptación de tecnología a otros territorios; no convertir la participación básica de comercios en servicio de pago. |

Priorizar un presupuesto realista de infraestructura, herramientas, producción audiovisual, desarrollo, remuneraciones y contingencia. No asumir ingresos hasta contar con acuerdos o fondos confirmados. Definir hitos financiables, costos recurrentes y meses de operación cubiertos; evitar contratar compromisos sin respaldo. Mantener un registro de potenciales financiadores, requisitos, estado y responsables. No comprometer porcentajes de ingresos, propiedad intelectual ni participaciones societarias sin negociación explícita y asesoría pertinente.

### 16.4. Propuesta de colaboración con Daylín Núñez

Daylín Núñez (@daylin_con_tilde) se presenta como creativa puntarenense. La captura de perfil compartida el 28 de diciembre de 2026 muestra contenido visual relacionado con el puerto, sus tradiciones y personas; no constituye una auditoría de audiencia ni de rendimiento. La propuesta es una colaboración creativa y cultural, no una contratación publicitaria. Actualmente no existe presupuesto para contratarla. No asumir aceptación, trabajo gratuito, exclusividad, cesión de imagen ni obligaciones de publicación.

José aporta desarrollo, recreación virtual, diseño de experiencias e infraestructura. Daylín podría aportar, si le interesa, narrativa audiovisual, documentación del puerto, dirección creativa y comunicación comunitaria. Definir conjuntamente objetivos, alcance, tiempos, créditos, permisos de uso de imagen y material, propiedad intelectual, gastos y condiciones de salida. Si se consigue financiación, negociar remuneración y condiciones antes de ampliar responsabilidades. Cualquier avatar inspirado en ella requiere autorización expresa.

### 16.5. Campaña piloto: Puntarenas, del mundo real al virtual

Propuesta inicial, sujeta a acuerdo:
1. El faro: historia, recuerdos y comparación entre el lugar real y su recreación.
2. El sabor del puerto: tradición del Churchill y visión del futuro minijuego gastronómico.
3. Historias del puerto: Parque Mora y Cañas y testimonios de habitantes, con consentimiento.
4. La gente que mueve el puerto: emprendimientos y futura integración solidaria con Tsuru.

Comenzar con una pieza piloto de alcance pequeño acordado entre ambos, sin obligaciones recurrentes. Evaluar recepción, visitas al juego, participación comunitaria y viabilidad antes de producir una serie. Explorar retos, secretos, recorridos y propuestas de nuevos lugares sin revelar easter eggs. Mantener créditos y permisos claros; distinguir contenido actual de conceptos futuros.

### 16.6. Equipo aspiracional y gobernanza

El fundador mantiene actualmente el desarrollo. A futuro, explorar colaboradores de programación, arte 3D, diseño de videojuegos, música, investigación cultural, comunicación y comunidad. Daylín es una posible colaboradora, no integrante confirmada del equipo. Incorporar personas por hitos y capacidad financiera, con acuerdos claros y remuneración cuando exista presupuesto. Documentar decisiones, responsabilidades y permisos; evitar depender de trabajo voluntario indefinido.

### 16.7. Presentación y banco de capturas

Preparar una presentación visual de colaboración, reutilizable para futuros aliados y financiadores, con el eslogan oficial exacto: **El puerto no solo se visita, se vive**. Mostrar la iniciativa independiente, el juego actual, Vida Porteña, Tsuru, impacto social, colaboración propuesta, campaña piloto y sostenibilidad. Usar capturas auténticas de la versión actual, preferiblemente 1920 × 1080 o superior, con algunas tomas cinematográficas y otras con HUD visible. Inventario: Paseo de los Turistas, faro, Lito Pérez, Parque Mora y Cañas, villa navideña, isla y montaña rusa, catedral, ACON, matadero, vehículos, avatares, garaje, tienda, modo fotográfico y ciclos de luz. Verificar disponibilidad real de cada modalidad antes de capturar. Etiquetar fecha, versión y zona; no usar imágenes generadas como evidencia del juego. Las capturas y presentación todavía están pendientes.

### 16.8. Incorporación al roadmap y criterios de aceptación

| ID | Entregable | Prioridad | Dependencia |
|---|---|---|---|
| VP-25 | Principios solidarios y revisión de modelos de ingresos | P0 | Ninguna |
| VP-26 | Presupuesto operativo y estrategia de financiación | P0 | VP-25 |
| VP-27 | Banco de capturas auténticas y presentación de colaboración | P0 | VP-01 (verificación de modalidades) |
| VP-28 | Conversación y acuerdo de alcance con Daylín | P1 | VP-27 |
| VP-29 | Campaña audiovisual piloto y evaluación | P1 | VP-28 |
| VP-30 | Prospección de fondos, patrocinadores y aliados | P1 | VP-26–27 |
| VP-31 | Plan de incorporación de equipo por hitos financiados | P2 | VP-26, financiación confirmada |

Estas tareas avanzan en paralelo al roadmap de jugabilidad; no bloquean la fase 1. La fase 3 debe verificar explícitamente ausencia de comisiones y cobros de participación, y la fase 4 debe preservar acceso equitativo a ferias. Medir impacto mediante comercios participantes, descubrimiento de negocios, participación comunitaria, satisfacción de comerciantes y sostenibilidad operativa, sin convertir volumen de ventas en incentivo para cobrar comisiones. Las alianzas, financiación y colaboración aquí descritas son propuestas, no compromisos confirmados.
