# Pacific Railway · rama de trabajo

En `feature/pacific-railway`, empezar por `docs/PACIFIC_RAILWAY_HANDOFF.md`. El juego incluye el MVP y la investigación; `railway-builder/` es un repositorio independiente ignorado, como `world-editor/`. El modo se integra en el menú principal, con nivel y tren, y se publica con Churchill.

# CLAUDE.md

Guidance for Claude Code when working in this repo.

## What this is

**La Ruta del Churchill** — a top-down arcade delivery game set on a faithful,
true-scale 2-D recreation of the Puntarenas peninsula, Costa Rica. You drive a
vehicle, pick up a *churchill* (shaved-ice drink) at a kiosk, and deliver it to a
customer before it melts. Three modes: **Historia** (7 stages), **Arcade** (3-min
free roam), **Recorrer** (open world with unlockable districts).

Design doc: `docs/GAME_DESIGN.md`. Planning history lives in
`docs/ROADMAP-ARCHIVE.md`. Dated release notes live in
`docs/changelog/YYYY-MM-DD.md`.

## Roadmap

The canonical roadmap is [La Ruta del Churchill in Pacific Code Labs Admin](https://admin.jcampos.dev/projects/churchill-route/roadmap),
project `churchill-route`, issue prefix `LRC`. Before working on an issue, read
it through the `pcl-admin` MCP with `roadmap_get` or `roadmap_get_task`.
Save status, owner, branch, evidence, environment, and next action with the
current `base_version`. Preserve issue IDs, prior evidence, and activity.
On a version conflict, reread and reconcile before retrying. Verify the
issue against the tree and record any remaining scope before closing it.

`ROADMAP.md` is the migration snapshot for reference. Record backlog changes
in Admin and keep release notes and design evidence in the repository.

## ANTES DE TOCAR CONTENIDO: ¿esto ya es data?

**This is the first question for any change to what the game CONTAINS** — a
place, a colour, a crowd, a price, a piece of copy, a vehicle, a light. The
answer decides the whole shape of the work, and getting it wrong is how this
codebase accumulated ~420 colour literals and a civic centre nobody could edit.

The procedure is three steps and it is not optional:

1. **LOOK IT UP IN THE INDEX BELOW.** If a registry already owns it, edit the
   registry. Do not add a second copy anywhere — `materials.street.majorDash`
   already held the road's dash colour while `paintRoads` re-typed the same hex
   two lines down, so moving the knob changed every dash in the game except the
   ones on the road.
2. **IF IT IS STILL HARDCODED, MIGRATE IT FIRST, THEN MAKE THE CHANGE.** Two
   commits or one, but the migration is proved SEPARATELY — see the gates
   below. Editing a literal in place is how the next person finds three copies.
3. **IF IT SHOULD NOT BE DATA, SAY SO IN THE FILE.** Some things are algorithms
   and stay code (below). Writing down which, and why, is what stops the next
   sweep from converting them.

### Where a thing lives

| what you are changing | file |
|---|---|
| a place: landmark, customer, stage, district, feria ride, beach access | `content/world/{landmarks,customers,stages,geography,attractions}.json` |
| **a hand-made manzana** — the civic block, El Carmen, a stadium/plaza, the Marino's partition, the Balneario | `content/world/blocks.json` (each names its `BlockLayout`) |
| **where the disused railway runs relative to named streets** | `content/world/railway.json` — names and metres only; never world px or geo anchors |
| **el modo Tren al Puerto: una máquina, un rizo, un paisaje, una época** | `src/assets/railway-art.json` (lo que se ve) · `src/assets/railway-sim.json` (lo que la física hace) |
| **las máquinas, sus cuatro mejoras y su economía** | `src/content/railway/catalog.json` |
| **un tramo del corredor Pacífico–Puntarenas** | `src/content/railway/levels/*.json` — el perfil lo escribe `tools/gen_railway_profile.py` |
| **el Parque Mora y Cañas y la manzana de la Catedral** — su piso, sus bocas, el tanque, el Palacio, la Catedral, una banca; **las lomas de sus islas** (`relief`), **su acera en el adoquín de adentro** (`sidewalk`), **un busto o el monumento de 1918** (`sculpt`, `stones`), **unas gradas con peldaños** (`steps[].riseM` + `from`: el emisor las arma como cuerpo, una losa por peldaño), **las alas del Palacio piso por piso** (`arms`: cada piso `widenM` más ancho y `stepM` más largo que el de abajo, la panza en chaflán `skirtM` sólo en 3D —`only3d`—, la receta de cada cara: `front` con franjas y `fins`, `side` con ventanas cuadradas, `ground` con las oficinas cerradas; la celosía vuela `truss.tipM` sobre la punta; en el lienzo los pisos de un ala se ordenan como uno, `near`), **la cerca de un lugar** (`fences`: murete, postes, tubo y malla —un velo en el lienzo, alambre en 3D—, sus portones y sus `matas`, y pared en el ráster), **una bahía de parqueo como la del Faro** (`bays`: asfalto pegado a su calle, los cajones en batería, la acera por detrás con su caño y los carros estacionados, `parked`), **un cuerpo de piezas que se abrazan** (`sortNear`: en el lienzo sus bloques se pintan por cercanía de su huella al punto bajo la cámara, no por la altura de su tapa — los cilindros en las esquinas del Palacio) | `content/world/centro.json` (METROS, en el marco de cada cuadra) → `pnpm world:centro`; tintas en `materials.json` → `centro`; pintor `c2d/centro.js`; las lomas `render/centroRelief.js`; las esculturas en 3D `three/sculpture.js` |
| **un edificio histórico que OSM no tiene, o que tiene sin parcela** — la Bomba y Repuestos ACON, el Antiguo Matadero (su salón y su recinto), la Municipalidad, la Clínica San Rafael con el CEN-CINAI: su lote, lo manejable, sus bocas, **un portón que se abre solo** (`gates` → `world-props.json → gates.<tipo>`, `src/game/gates.js`), un camino interno de OSM que sale de la calzada (`dropRoads`), la parcela de OSM que reemplaza | `content/world/historic.json` (METROS desde el borde de adentro de las dos aceras de su esquina, o de una sola calle con `side: null` + `cornerLL`; `dropParcels`) → `pnpm world:historic` (`tools/emit_historic.py`; preview `pnpm preview:historic`); su cuerpo lo escribe `tools/gen_<id>_body.py` desde `tools/<id>_trace.json` → `world-props.json → bodies.<id>`; **apoyado en OSM** (huellas por id, aérea registrada, cámara de Street View): `tools/historic_osm.py` |
| **lo de ADENTRO de un edificio que se vuelve traslúcido** — la oficina de la Municipalidad que se ve cuando el carro pasa por su túnel: el Concejo, los escritorios, la Alcaldía, el archivo y su gente | `src/assets/world-props.json` → `interiors.<cuerpo>` (METROS del marco del cuerpo sobre su losa `floorM`; `kits` de bloques, `furniture`, `staff`); qué sabe hacer la gente es el vocabulario `InteriorPose` (`churchill/world/enums/game.py` → `pnpm vocabulary`); tintas `materials.json → centro.inks.of*`; pintor `c2d/interior.js` sobre `people3d.js → paintPerson3d` (`baseM`, `seat`, `phone`, `carry`) |
| **el velo de la Municipalidad** — cuánto se deja ver el edificio con el carro debajo, desde cuándo y qué tan rápido | `src/assets/materials.json` → `tunnelVeil` (`alpha`, `rampM`, `fadeS`, `standM`, `floor`); lo mide `src/render/tunnelVeil.js`, lo pintan `c2d/bodies.js → flushOverBodies`, `c2d/municipalTunnel.js → drawTunnelUnderside` y `three/` |
| **algo que se levanta «como los edificios nuevos» sin venir del mundo** — la Capitanía, un quiosco, los cañones, **la UTN** | `src/assets/world-props.json` → `bodies` (bloques en METROS; tintas `$x` las pone el hito en `landmarks[*].inks`; `faces` cambia pared/bandas/ventanas por arista); una PARCELA que es ella misma lo nombra por su id en `parcels.byId` (la UTN: `tools/gen_utn_body.py` escribe su receta); pintor `c2d/bodies.js`, geometría `c2d/bodyGeometry.js` (la misma que emite el centro cívico) |
| **cómo vuela la cámara 3D y cómo entra y sale de la vista del juego** — el dron (velocidad, aceleración, giro, gimbal, piso, cuánto corrige el plan, cuánto se achica el vehículo), la cámara detrás del vehículo, la apertura máxima de la pose del juego, lo que dura el paso entre cámaras | `src/assets/effects.json` → `view3d` (`cameras.game/follow/drone`, `transition`); modelo `src/game/drone.js`, director `src/render/cameras/index.js` |
| **el fútbol** — los equipos de Costa Rica y sus uniformes, el partido (tiempos, extra, penales, monedas del gol), quién llena las graderías (`stands`), **los penales del Lito Pérez** (`penalties`: el jalón `pull` y su flecha en pixel art pintada en el césped, `game/pullArrowCells.js` + `three/pullArrow.js`, las dos cámaras, dónde se estaciona el vehículo) | `src/content/football.json` → la simulación pura `src/game/football.js`, las canchas vivas `matches.js`, el tiro `penalties.js`, y **la tanda dentro del estadio** `shootout.js` (el vehículo se estaciona, te bajás, corrés y ahí baja la cámara: `cameras/index.js → shootoutPose`; NADIE aparece ni desaparece, son los mismos del partido). La gente de la gradería: asientos en `c2d/stadium3d.js → seatsOf`, sus gestos sentada y de pie en `src/game/fans.js` (`stands.clips`), en 3D con cuerpo —una malla instanciada por aspecto y los gestos en una textura de huesos, `three/crowdBodies.js`— y de lámina horneada los del fondo (`three/crowd.js`, `avatars.json → crowd3d`; cuántos con cuerpo, `quality.<nivel>.standBodies`), cuánta por calidad `effects.json → quality.<nivel>.stands`. Los uniformes de la tienda: `src/avatar/art.js` (se ponen con `wearKit`). `node --test tools/test-football.mjs`, `pnpm smoke:penalties` (contra `vite preview`) |
| **las rayas de tiza y el césped de una cancha de cerca** | `materials.json` → `streets.field.chalk` / `textures.{chalk,chalkDust,chalkWear,turf}` (`c2d/streets.js → chalk`); la nitidez, `effects.json → quality.<nivel>.pitchPxM` (`three/ground.js → updatePitch`) |
| **la tarima de la feria y su show** — la mesa del DJ con la controladora, los bajos y los arreglos colgados, el puente, la pantalla de LED; **los láseres y las cabezas móviles**, que alumbran de verdad en las dos vistas y en 3D se ven en el aire | `src/render/c2d/feriaAssets.json` → `dj.view3d` (`booth`, `speakers`, `truss`, `screen`, `show`) → `c2d/djStage.js`, la cuenta del show `render/djShow.js`, los haces `three/beams.js` —cada haz sale de la LENTE de su aparato: `lasers`/`wash` `.bodyM`, y `outM`, la barra que los saca de debajo del dosel—; cómo se conectan a la luz, `c2d/attractions.js → lightShow`. Cuando sube la orquesta, lo que cambia (pista, focos, letreros, pantalla) es `dj.view3d.band.stage`, puesto encima de lo demás por `djShow.js → stageView` |
| **quién toca en la tarima**: la Orquesta del Puerto o DJ Urtech; qué canciones pone ella y cuánto descansa entre una y otra | `audio.json → voices.dj` (`act`: `orchestra` o `dj`, del vocabulario `StageAct`; `orchestra.playlist`, `restS`) → `src/game/stageAct.js`, uno solo para lo que se ve, lo que suena y cómo se baila. Él sigue saliendo con su enlace (`progression.json → launch.links.urtech.act`), con una transmisión en vivo, con `?tarima=dj` y con `Game.setStageAct("dj")`. «El Año Viejo» no va en esa lista: es del Faro |
| **la Orquesta del Puerto** — sus músicos, qué instrumento toca cada uno, dónde se para, qué papeles lee; las gradas, los letreros y los monitores; cuántos salen por calidad | quiénes y dónde: `feriaAssets.json → dj.view3d.band` (`players`: `plays`, `atM`, `reads`, `pieces` los de la batería; `risers`, `stage`, `inks`), cuántos `effects.json → quality.<nivel>.band`; **cómo toca cada uno**, `src/domain/band.js` (puro: de la nota a dónde va la mano, la boquilla, la vara, el fuelle o el bolillo, sin reloj propio), los instrumentos `c2d/bandInstruments.js`, todo junto `c2d/bandStage.js`. **Las notas son las de la grabación**: `public/audio/orquesta/<id>.json`, los papeles, que salen con ella de `tools/orquesta/orquesta.py` (solos, sin volver a grabar: `--papeles`) y los abre `src/game/bandParts.js` al compás del parlante (`djSet.js → beatOf`); de una canción a la otra se empalman con `band.js → between`. Hoja: `node tools/shot-avatars.mjs <png> <url> --band=<ids|todos> [--near] --song=<id> --at=<golpes>`. `pnpm test:band` mide que la baqueta caiga en su nota, que ninguna muñeca se quiebre, que nadie atraviese su instrumento (`tools/lib/bandClash.mjs`) y que nadie brinque |
| **un letrero de bombillos** (el nombre de la orquesta y el de la canción que suena, el del martillo) | `c2d/bulbFont.js` → `bulbSign` (la caja manda: en una línea o en dos, lo que salga más grande), `spells` dice si hay dibujo para todas sus letras |
| **el estero, su nivel y las lanchas, guardados mientras se pulen** | `src/content/progression.json` → `water.open` → `src/content/water.js` (`waterOpen`): filtra la Travesía de los niveles, el estero de Recorrer y las lanchas de la tienda; `?estero` lo abre para probar (los smokes del agua lo usan) |
| **DJ Urtech** — su avatar (audífonos, camiseta sin mangas, cadena), su logo y su foco | la persona: `avatars.json → performers.urtech` (`performerLook`; se pide con `person.performer`), y mezcla con `gait.js → DANCES.mix` y las manos en `djHands`; el logo, trazado como data en `feriaAssets.json → dj.view3d.logo` (`c2d/logo.js`), sale en la pantalla (`screen.logo`), en el piso de LED (`floor`, el que se lee desde arriba), en el dosel (`doselLogo`) y en la mesa; el foco del frente hacia atrás, `show.key`; su cuerpo, que detiene los láseres, `show.solid`; su grada, `djRiser` |
| **cómo se oye la tarima** — desde qué distancia, qué tan fuerte, y **de dónde sale la música** (`source`: el set procedural, o `stream` con su `streamUrl` para transmitir en vivo) | `src/assets/audio.json` → `voices.dj` (`nearM`/`reachM`, las columnas de la tarima; `corner` y `hung`, los parlantes de la feria; `panK`, cuánto se carga a un oído) → `src/game/djSound.js → stageSound` (qué tan fuerte, qué tan claro y por qué lado, según hacia dónde mira la cámara, al volante y a pie) y `audio.js → dj/djLive`; en caliente, `Game.setDjStream(url)` |
| **la orquesta de cerca: cada instrumento suena desde su músico** — hasta dónde, cuánto se abre, cuánto manda el que está al lado; en qué calidades | `audio.json → voices.dj.live` (`zoneM`, `fullM`, `fadeM`, `power`…) → `djSound.js → liveAt/bandEars`, encendido por `effects.json → quality.<nivel>.liveBand`. No se bajan pistas sueltas: al lado de cada grabación de su lista viaja la FICHA (`<recording>.mesa.bin`: qué parte de lo que suena es de quién, por banda y por instante), que sale con ella de `tools/orquesta/orquesta.py` y de `tools/fin-de-ano/musica.py` (`--fichas`: sólo ellas), y con eso `src/audio/unmix.js` reparte la misma grabación en el hilo del sonido (`liveDesk.js`, `liveDesk.worklet.js`). Sin ficha o sin `AudioWorklet`, los parlantes de siempre. `pnpm test:music`; en el navegador, `tools/smoke-ride-mix.mjs` contra un servidor FRESCO |
| **los parlantes de la feria** — la torre de cada esquina del tablado, con su arreglo colgado de un mástil, y las cajas de los postes: dónde va cada uno, hacia dónde suena. Tocan lo que haya en la tarima, la orquesta o DJ Urtech, su transmisión en vivo incluida | `src/assets/materials.json → feria.speakers` (`corners`, `hung`: [x, y, grados] en METROS desde el centro del campo) → `src/domain/feriaPosts.js → speakersOf`, dibujo `c2d/feriaSpeakers.js` con las cajas de la tarima (`djStage.js → cabinet`) y la caja colgada `c2d/hungSpeaker.js`, la misma del tanque del parque |
| **lo que está parado en el tablado de la feria y choca** — los postes de las guirnaldas, las patas del rótulo, las torres de parlantes, las patas de la montaña rusa que caen fuera de su cerca (`coaster.deckFeet`) | una sola lista, `src/domain/feriaPosts.js → standing`: de ella salen el dibujo y el choque a pie (`parkWalk.js → feriaFooting`), al volante (`physics.js`) y de la gente, que le da la vuelta (`stepAround`, `feriaLife.js`). Un puesto sin cerca choca con la planta que se dibuja, `attractionContact.js → BOOTH`. `node --test tools/test-feria-posts.mjs`: nada tapa una puerta ni una fila y se llega a todos los juegos |
| **los lugares que se recorren a pie** — el Parque Mora y Cañas y la feria: dónde se ofrece bajarse, qué se pisa | `src/game/parkWalk.js` (`feriaFooting`, `placeCopy`), perillas `simulation.json → onFoot`; un juego choca igual con el carro y con quien camina, `game/attractionContact.js`. `pnpm smoke:feriawalk` contra `vite preview`; entrar de una vez desde Recorrer, `game/index.js → enterOnFoot` (`villaEntrance`, `feriaEntrance`) |
| **la torre de luz de un estadio** — su palo, su cruceta que gira y se inclina, sus focos, a dónde apunta; y los bombillos bajo el techo de sombra | cómo es: `src/assets/lights.json → types.tower`; hacia dónde mira cada una: `world-props.json → stadiums3d.<id>.towers` (`tiltDeg`, `spreadDeg`) y `sides.<lado>.bulbs`; la geometría y su pozo de luz, `src/render/lightTower.js` |
| **el rave de la feria** — cuántos bailan, qué tan cerca de la tarima, sus pasos y su ropa | `simulation.json` → `crowds.feriaAudience` → `src/game/rave.js`; quién baila y cuándo se va, `src/game/feriaLife.js`; en el descanso entre una canción y la otra se vuelven a la tarima y aplauden (`rave.js → applaud`, y vos también); los pasos, del paquete, `avatar3d/gait.js → DANCES`; la ropa `avatars.json → wardrobes.feria` |
| **cuántas opciones van por fila en un menú** (Recorrer) | `src/ui/menuRows.js`: a lo sumo tres, repartidas parejo; agregar una opción no pide tocar la disposición. **Todas las filas miden lo mismo**: `src/ui/MenuGrid.jsx` las reparte en seis columnas iguales, y las filas de botones (`.btn-row`) hacen lo mismo en `styles.css`. `pnpm test:progress` |
| **el selector de niveles** (Historia y el tren) | `src/ui/LevelCarousel.jsx`, la foto con su título `src/ui/StageShot.jsx` |
| **las pinturas premium de cada vehículo** — sus diseños, tintas y precio | `src/content/economy.json` → `colors.premium.<vehículo>`; cómo se pinta cada `pattern`, `src/render/vehicleModels.js` |
| **el alumbrado de la cuadra de un estadio** — sólo sus torres: el build y `tools/emit_streetlights.py` sacan los postes de la acera de los estadios con `towers` | `churchill/world/service/streetlights.py → off_stadium_blocks` |
| **las graderías de un estadio en 3D** — qué es cada lado (gradería que vuela sobre la calle, tribuna techada), sus pilotes, sus torres de luz | `src/assets/world-props.json` → `stadiums3d.<id del hito>`; pintor `c2d/stadium3d.js`, sobre las gradas que el mundo estampa (`lm.stands.quads`) |
| **the ground of one manzana or one parcel** | `content/world/blocks.json` → `manzanas` (BY GEO) / `parcels` (by id) |
| **who stands on a pitch** | `content/world/blocks.json` → `crowd`; what a type IS → `src/game/npcTypes.json` |
| a muelle's size, width, style | `content/world/piers.json` |
| how an OSM site fits its cuadra (`trace`/`cuadra`/`rect`/`kiosco`) | `content/world/site-decor.json` |
| **una canción de la orquesta** (la radio, la tarima y el Faro): su melodía, sus acordes, su arreglo; qué instrumentos la tocan | la partitura, `src/assets/audio.json → voices.dj.party.songs` y `radio.songs` (con `recording`; `ends`: termina en su golpe y no se mezcla); qué emisora la pone, `stations.<id>.playlist`; los instrumentos, su lugar y la orquestación por ritmo, `tools/orquesta/orquesta.py` (`BAND`, `STYLES`); **las de la cimarrona, nota por nota**, `tools/orquesta/cimarrona.py` (la canción lleva `score`, `bpm` y `bars` en vez de pistas); **las que alternan los parlantes del Faro**, `villa.faro.playlist`; a qué golpe se baila y se toca, `djSet.js → songAt` y `game/stageMusic.js`. **Cambiar la partitura pide volver a grabar**: `pnpm audio:orchestra [id,id]` (fluidsynth, los soundfonts FluidR3, MuseScore General y TimGM6mb, numpy, scipy, mido), ~40 s por canción. La toca `src/audio/recorded.js`. La orquesta de la tarima la lee de ahí mismo, así que una canción nueva se graba CON sus papeles. `pnpm test:music`, `pnpm smoke:music` contra `vite preview` |
| **una emisora de la radio, el mezclador, un sonido** | `src/assets/audio.json` → `stations` / `radio` / `mixer` (verbos: `src/audio/radio.js`) |
| a surface class's colour and speed | `src/assets/surfaces.json` |
| **el GRANO de una superficie** — la arena, el árido, la brizna, el desgaste del zinc | `src/assets/materials.json` → `textures` (verbos: `c2d/materials.js`) |
| a length two runtimes must agree about, IN METRES | `src/assets/world-units.json` |
| **un largo que UN registro autora** (un `dx`, un ancho, el radio de un juego) | en METROS y en su propio registro, con sufijo `M` — `content.py` → `METRE_KEYS` lo pasa a px al cargar. **Nunca en píxeles**: sólo son verdad a la escala en que se afinaron, y este mundo lleva cuatro reescalados |
| the player's vehicles (parts, stats, cargo) | `src/assets/vehicles.json` — **en 3D**: `body3d` (cajas, como el tráfico; en 3D cada uno tiene su receta detallada en `src/render/vehicleModels.js`, en sus proporciones `realM`, con `$light`/`$shade` de su pintura), `driver` (el chofer: `driver3d` + `c2d/people3d.js → paintRider`; `feet` dónde apoya los pies), `heightM`, `cargoM`, `cargo3d` (dónde va la carga con volumen; el recipiente mide `effects.json → cargo.<estilo>.size3dM`, el producto `cargo3d.productK`). Hoja: `node tools/shot-rider3d.mjs` (el chofer en 3D, de costado o a tres cuartos) |
| **the traffic, the crowd, boats, coins, the carried cargo** — y **la carreta de granizados con su sombrilla** (`actors.vendor.view3d` → `furniture3d.js → drawCart3d`) | `src/assets/actors.json` — **en 3D**: la gente es `person3d` (`c2d/people3d.js`), el tráfico es `traffic.kinds.<tipo>.body3d` + `vehicle3d` (cajas sobre `c2d/rig3d.js`; lo pegado a una cara lleva `face`; una RUEDA lleva `wheel`: en el lienzo es su caja, en 3D un cilindro con su masa, `vehicle3d.hub`; un TUBO es `tube`, de punta a punta —el cuadro de la bici—), la gente tiene CARA en 3D (`person3d.face`) y el chofer sentado de un vehículo abierto, piernas (`vehicles.json → driver.legs`), y el casco de cualquier barco toma costado con `vehicle3d.hullSide` (`c2d/vesselRigs.js`). El jugador se levanta a `heightM` de `vehicles.json`; el ferry es `materials.json → structure.ferry.model`. Hoja: `node tools/shot-traffic3d.mjs`; el juego vivo: `node tools/shot-live.mjs` |
| **la gente y tu personaje: el avatar de Tsuru** — el dibujo (pixel art, cuatro vistas, de pie y sentado, silla de ruedas), qué pieza sale al azar, cuánto puede medir tu nombre, cuándo se vuelve a ver la bienvenida | el dibujo, el cuerpo en 3D, el paso y sus medidas (`TUNING`) son del paquete `@chepelcr/tsuru-design-system`, **el mismo de Tsuru Account**, que viaja en `vendor/`: un cambio de la persona se hace ALLÁ y se trae una versión nueva (`src/avatar/ORIGEN.md`), nunca aquí. Lo que el juego le SUMA va en `src/assets/avatars.json` (`random`: pesos con semilla, nunca `Math.random`; `player`: el nombre) y su ropa propia se registra en `src/avatar/art.js`, también dentro del worker. Todo se importa por `src/avatar/index.js`, nunca del paquete directo. El canal de partes (`composeAvatar(p, { parts: true })`) dice qué parte del cuerpo pintó cada celda. Tu perfil: `src/game/profile.js` (`churchill_player_v1`, sólo en el aparato); la versión de la bienvenida: `progression.json → onboarding`. **En 3D** cada persona se TALLA en vóxeles de sus tres vistas, con la cabeza corrida sobre el cuello (`voxel.headBackCells`) y sus orejas (`voxel.ears`) (del paquete: `src/avatar3d/voxel.js`; lo que las vistas no deciden —la planta redondeada, quién pinta encima de quién, el fondo de los bolsos— es su `tuning.json → voxel`), en un Worker y con caché por aspecto (`modelFor`), y se arma como `SkinnedMesh` de 37 huesos (ver la fila siguiente) (`avatar3d/layer.js`, verbo `avatar` del sumidero); **el paso** —caminar, trotar, correr, sentado— es `avatar3d/gait.js` con su tabla en `TUNING.gait`: la fase avanza con la DISTANCIA y los pies apoyan con IK, así que no resbalan. **La gente del puerto** se viste de su guardarropa (`avatars.json → wardrobes`, nombrado por su tipo en `npcTypes.json`; `avatar/people.js → lookFor`). **En 2D** es la MISMA persona: su modelo horneado en la CPU desde arriba en ángulo (`avatar/bake2d.js`, `c2d/avatar2d.js`, `avatars.json → sprite2d`), con el sprite plano de Tsuru mientras se talla. **La vara de tamaño** es la coronilla de una persona media (`voxel.js → crownRows`) por `statureOf` (`TUNING.stature`): escalar a cada quien por su propio tope cancela su estatura. Tu chofer (`people3d.js → paintRider`, las manos al manubrio con `reachArms`) y la gente de la feria (`attractions.js → crewOf`, `feriaAssets.json → view3d.person`) también. **El pesebre**: sus figuras son personas de Tsuru con traje (`costumePieces`, del paquete: piezas colgadas de los huesos, las mismas en las dos capas; medidas en `TUNING.costumes`; el reparto, `avatars.json → nativity` y `avatar/nativityCast.js`), puestas cada cuadro junto al armado fijo (`nativity.js → placeNativityPeople`). Hoja: `pnpm shot:avatars` (`-- --people`: la gente del puerto) |
| **el cuerpo, las manos, los pies, el pelo y los anteojos de una persona en 3D** | del paquete (`tuning.json → voxel`): el **cuerpo** se modela (`body` → `avatar3d/body.js`: contextura, codos, manos de cinco dedos `body.hand`) y después se arma en **cuadritos** (`avatar3d/pixel.js → pixelate`), con los huesos en las esquinas de cada cubo; el **cuello**, `neckCells`; los **zapatos** son bloques con el talón a plomo, `body.shoe`, y los dedos del pie rayitas pintadas, `pixels.toes`; la **cabeza y el pelo** se tallan del dibujo, y el que cuelga se mece, `hair` → `avatar3d/hair.js → hangHair` y `gait.hair`; los **anteojos** con sus patillas, `eyewear`. De qué color salen los anteojos de la gente, `avatars.json → random.eyewear`. Los huesos nuevos van AL FINAL de `voxel.js → BONES`. **Medio cuadrito de menos se ve como un hueco entero**: ninguna curva del cuerpo se mete y vuelve a salir. Hojas: `node tools/shot-avatars.mjs <png> --heads`, `--close`, `--body`, `--bones` (la radiografía). Las **piernas** son dos cajas de lado parejo (`body.leg`) que cierran en ángulo en la rodilla según lo doblada que va (`gait.js → legBox`, `pose.offset`/`fit`: estiran sólo la piel de ese hueso); la cadera lleva el ancho de la camisa. Hoja: `--seat` |
| **cómo cae una falda o un vestido, y el ruedo de la pantaloneta** — andando, corriendo, sentada en un asiento | del paquete: `tuning.json → voxel.body.skirt` → `avatar3d/skeleton.js → drapeSkirt`. La tela son dos paños, adelante y atrás, que se corren en horizontal sin girar (así el ruedo no se levanta): `push` los aparta del zapato y la canilla, `knee` de la rodilla; de qué ancho es la tela en cada fila lo mide `voxel.js → clothOf`. Hoja: `node tools/shot-avatars.mjs <png> <url> --lower` |
| **el ancho del brazo y los dedos de la mano** | del paquete: la palma manda (`voxel.body.hand`: `thickCells`, `wideCells`, `fatK` según la contextura) y el brazo toma su medida (`body.js → slimArms`; la manga larga, `arm.sleeveCells` más); los cuatro dedos son bloques iguales que nacen del borde de la palma (`fingersOf`: `fingerCells`, `fingerGapCells`, `tipK`) |
| **los sombreros y lo que se lleva puesto** — gorra, quepis, gorro de Navidad; audífonos, cadena, collar, bufanda, bolsos, mochila, tambor, charreteras | del paquete: `tuning.json → voxel.hats` → `avatar3d/hats.js`, `voxel.gear` → `avatar3d/gear.js`. El cuerpo se talla SIN ellos (`withoutGear`) y cada pieza pregunta a la malla dónde está la piel o la tela, así que le queda a cualquier contextura. El sombrero toma la medida de la cabeza ya con cachetes y del pelo bajo su orilla (`hats.fit` → `voxel.js → fitted`). Hojas: `--gear=0`, `--gear=8`, `--gear=16` (cada accesorio, tres contexturas, cuatro lados) y `--dress` (los trajes del pesebre) |
| **los trajes del pesebre** (la toga hasta los pies, `costumes.toga` → `gear.js → sculptToga`; manto, velo, corona, alas) y **cómo agarra una mano** el bastón, el farol o un palillo | del paquete: `tuning.json → costumes` (`cape`, `veil`, `crown`) → `costumes.js`, `gear.js → sculptCape/sculptVeil`; el agarre, `voxel.body.hand.grip` y `reach.hold = { R: { along, r } }` (hacia dónde va el palo y su radio; el punto de `reach` es el centro del palo; para un instrumento, además, `palm` a dónde mira la palma, `fold` cuánto doblan los dedos, `tips` si el punto es la yema, `press` qué dedos bajan, `thumb`, `slant`, `roll` y `elbow`) → `skeleton.js → reachArms` |
| **la silla de ruedas** — los dos modelos de Tsuru (Clásica y Deportiva), sus ruedas huecas, cómo se sienta la persona y cómo empuja los aros | del paquete: `TUNING.chair3d` (celdas del avatar) → `avatar3d/wheelchair.js`: UNA silla para las dos capas, medida sobre el cuerpo sentado (`chairFit`), con la pose de la silla y las manos al aro (`seatInChair`); la 3D la arma `avatar3d/layer.js → chairOf` y el 2D la hornea `c2d/avatar2d.js` sólo si la persona va en ella (`o.chair`) |
| **la gente que pasea por un lugar hecho a mano** — el Parque Mora y Cañas, la manzana de la Catedral: cuántos, cuántos en pareja, a qué paso | `src/content/simulation.json` → `strollers` → `src/game/strollers.js` (A* por lo pavimentado y los senderos, sin estructuras, sin el pesebre ni el árbol de la temporada; se rearma cuando cambia la temporada) |
| **la gente de las aceras: a dónde va, por dónde dobla, cómo cruza** — sólo en las esquinas, mirando, con el semáforo | `src/game/npcTypes.json → walker.stroll` (`tripM`, `keepRightK`, `cross`) → `src/game/sidewalks.js` (puro: la esquina como brazos y cuadros de acera) y `spawns.js → advancePed`; la del malecón y la playa va a lo largo de la costa, `spawns.js → advancePromenade`. Los carros le paran a quien cruza y a quien espera en la orilla: `simulation.json → yieldToPeople` (`lateS`) → `physics.js → yieldFor`. `pnpm test:sidewalks`; en el puerto de verdad, `node tools/check-people.mjs` contra un servidor FRESCO |
| **los semáforos: cuánto dura cada luz** y a quién paran | `simulation.json → signals` → `src/game/signals.js` (puro); lo leen los carros, la gente y el dibujo (un solo lente encendido, `lensOf`); su alto y su cabeza, `world-props.json → signs.semaforo*.gantry3d` |
| **las señales de placa con la cámara abajo** — derechas, su alto y su tamaño | `world-props.json → signFoot` → `furniture3d.js → drawPlateSign3d`; desde arriba siguen echadas `tiltDeg` y grandes para leerse. Hoja: `node tools/shot-signs-foot.mjs <png> <url> alto,semaforo` |
| **las islas de arena y de palmas del Faro**: levantadas, con bordillo, pegadas a la acera y sin paso | `materials.json → punta.faro.grounds.isle` → `src/domain/faro.js` (`faroBeds`, `bedHit`), `c2d/faroBeds.js`; quién no las pisa, `faroPlay.js → onFaroIsle` |
| **la casita cónica de la isla**, hueca y con puerta; en el medio sale la escalera de la caverna | `feriaAssets.json → iriria.view3d.isle.house` y `trails → cascada.well` → `src/domain/isleHouse.js` (`wellGap`: lo abierto del piso), dibujo `c2d/iriria.js` |
| **las bocas de los túneles de la isla, sin borde** — el corte limpio en el cerro, su umbral derecho, los cuadros de adentro; y **la ladera planchada** que hace que el arco salga redondo | `src/domain/isleMouths.js` (la geometría: `face`, `back`, `carve`), dibujo `c2d/iriria.js → sill/collar/asCrag`; los cuadros del forro, todos de `TILE` metros, `c2d/isleTrails.js → tiled/cuff/lipTile`; la ladera, `iriria.view3d.isle.brows` (`at` y `f` de la boca, desde `d0`, `k` metros por metro) → `isle.js → knot`. De qué peña es un túnel lo dice el salón más cercano (`hallInk`). La peña que se recorta para no pisar gradas, `crag.trim`; el pie de la pared junto a la gruta, `crag.foot`/`bandM` |
| **los cuadros del cerro y cómo se funden los colores entre zonas** | una sola retícula para toda la isla, `isle.blockM`/`wallAt` → `c2d/isleBlocks.js`; el degradado, `isle.patch.fadeM` → `c2d/isleGround.js → zone` (la arena no se funde) |
| **las lianas de la boca escondida y de la gruta**, que se apartan cuando alguien pasa | `iriria.view3d.isle.vines` → `src/domain/isleVines.js` (puro), dibujo `c2d/isleTrails.js → vines` |
| **los árboles de una ladera y los de junto a los pilotes de la montaña rusa**: el tronco sale en ángulo, hacia afuera, y dobla hacia arriba | `isle.forest` → `leanM`/`liftM`, `postM` (aire entre la copa y un pilote), `bendAt`/`bendM` (desde qué cuesta dobla y cuánto), `slim`/`slimM`/`slimAt` (qué pino cambia por el de tronco corto) → `src/domain/isle.js → rise/trunkAt`, dibujo `isleFlora.js → leaning` |
| **la gruta de detrás de la cascada y el sendero que sube por adentro a la casa** — su salón abierto al agua, la escalera de caracol, las piedras del chorro, la peña del pie | `iriria.view3d.isle` → `grotto` (`window`), `trails → cascada`, `fall.rocks`, `crag` → `isle.js`, `c2d/isleTrails.js → grotto/wellRun`, el marco de peña de las bocas `c2d/iriria.js → stoneRim`. `pnpm test:isle` la camina entera |
| **los cuadros del suelo**: que playas, zonas verdes y cerros se vean del mismo estilo | en la isla, `isle.blockM` y `wallAt` (el bloque) y `materials.json → voxelSkin.isla` (el cuadrito); en el puerto, `effects.json → view3d.look.blocks` y `blocks` en cada clase → `three/look.js` |
| **la orilla**: la lámina de agua y la espuma sobre la arena, y dónde se funde la playa con el dibujo del suelo | `water.json → coast` (`shore`, `fadeM`), `look.kinds.*.shore` → `three/water.js → SHORE`; el fondo del mar en la isla es el terreno de la isla (`isleWalk.js → isleBed`) |
| **los cuadros por segundo a pie**: cada cuántos cuadros se rehacen las sombras y el reflejo, y la resolución que cede cuando el aparato no llega | `effects.json → view3d.shadowTurns`, `view3d.pace`, `quality.<nivel>` → `three/index.js → takeTurns`, `three/pace.js`; las personas de lejos, del paquete: `tuning.json → lod`. `pnpm bench:frame` cuenta triángulos y milisegundos por lugar; `pnpm shot:gates` saca los portones |
| **cuánto espacio deja cada quien a los demás** — que dos personas no se encimen cuando hay muchas en un lugar, y que dos que vienen de frente se pasen | `src/content/simulation.json` → `personalSpace` → `src/game/crowd.js` (`physics.js → advanceEntities` dice quién se corre, quién estorba fijo y qué suelo vale para cada uno); prueba `node --test tools/test-crowd.mjs` |
| **que la gente no te encierre** — cómo te rodean y te abren paso cuando andás a pie (bailando, en una fila, en la villa, en la fiesta del Faro), y qué tan pegado pasás si empujás | `src/content/simulation.json` → `personalSpace.you` → `src/game/makeWay.js` (puro: el corrido de cada quien va ENCIMA de su camino o de su baile y se devuelve solo; una pareja se corre junta) → `physics.js → advanceEntities`, `villa.js → advanceParade`, `newYear.js → beachCrowd`; tu cuerpo, `bodyRoom` en `parkWalk.js → clearOfOthers`. Nadie se queda esperando a que vos te movás. `node --test tools/test-make-way.mjs`, y rodeado en la pista de verdad, `pnpm smoke:dance` |
| **el casco de un barco en 3D** — bancadas, consola, motor, cabina; y **la toalla de quien toma el sol en 3D** | `src/assets/actors.json` → `hull.view3d` → `vesselRigs.js → hull3d` (por el aparejo; en 2D sigue `paintHullSides`) · del paquete de avatares: `TUNING.swim.towel` → `avatar3d/layer.js → towelOf` |
| **a light: street lamp, stadium tower, la del muelle** — y **cómo alumbra** (su color, fuerza, caída, el foco 3D con sombra) | `src/assets/lights.json` (+ `LightType`); la luz del cielo y de cada lámpara, para el lienzo y el 3D a la vez → `light` (`render/lightModel.js`); cuántos focos 3D y con sombra → `effects.json → quality.<nivel>.lampLights/lampShadows`. DÓNDE se para la del muelle y de qué tipo es → `materials.json` → `pier.<style>.lamp` · **cómo se para en 2.5D** (alto, brazo a la calzada, cabeza vista desde arriba) → `stand25` en cada tipo y `stand` |
| **de qué color es un edificio de OSM, y cómo se levanta** | `src/assets/building-styles.json`, por `cat`; su cuerpo (pisos, ventanas, techo según la forma, huellas que se pisan) en `body3d` → `structures.js → paintBuildingsInView`. Hoja: `pnpm shot:roofs` |
| **la lluvia, sus salpicaduras y la calle encharcada** | `src/assets/hud.json` → `weather.{rain,splash,roadSplash,flood}` |
| **el cielo: el sol por la fecha, la luna y su fase, las estrellas, las nubes de vóxeles** (desde el suelo y desde arriba) | `src/assets/effects.json` → `sky` (verbos: `game/sky.js`, `game/astro.js`, `three/sky3d.js`, `c2d/clouds.js`, `render/cloudShapes.js`); la sombra de las nubes sigue en `skyCover` y comparte su retícula |
| **cómo se ve la escena a pie y en el dron**: el tono de película, el resplandor, la sombra de contacto, la neblina baja | `effects.json → view3d.post` → `src/render/three/post.js`; sólo con la cámara abajo (`haze`), y según `quality.<nivel>.post/ao/msaa`. Al comparar capturas de otra hora hay que dejar pasar unos segundos: el suelo se repinta de a pocos y la primera sale oscura |
| **cómo responde un material a la luz** — grano, rugosidad, brillo, mojado con lluvia, canto de luz, luz que atraviesa piel y hojas; qué tan difusa es la sombra del sol | `effects.json → view3d.look` (`kinds`, `shadowSoft`) → `src/render/three/look.js`; un material lo pide con `applyLook(material, clase)` DESPUÉS de `applyLamps` |
| **el reflejo del mar** | `effects.json → view3d.mirror` → `src/render/three/mirror.js`, leído por `water.js`; `quality.<nivel>.reflect`. Se pinta DESPUÉS del cuadro: antes, una lámpara recién prendida no tiene mapa de sombra y la tarjeta rechaza el dibujo |
| **qué enciende cada calidad gráfica (alta, media, baja)** | `src/assets/effects.json` → `quality` (el nivel es el de `resolution`, en `tuning.js`) |
| **qué va en 3D en el mundo mixto** | por tipo en `three/index.js → MIXED_KINDS` (tráfico, jugador, gente, animales); por lugar, todo (`effects.json → quality.<nivel>.claim3d: "all"`) o sólo `src/content/render-zones.json` (`"zones"`) |
| **los gatos y los perros de la calle** — su cuerpo de vóxeles, pelajes, tamaño; **cuántos y dónde** (muchos gatos en el Paseo) | `src/assets/actors.json` → `animal.view3d` (pintor `c2d/pets.js`) · `src/content/simulation.json` → `population.animals`, `pets` |
| **una escena con altura en 3D** (escuela, gasolinera, Catedral): cómo se levanta su dibujo | `src/assets/world-props.json` → `sceneVolume` (`landmarks.js → liftScene`, gancho `shapes.js → frame.volume`) |
| **el tamaño de juego de los vehículos** (el tuyo y el tráfico) **y las presas** | `src/assets/vehicles.json` → `sizeK` · `src/assets/actors.json` → `traffic.kinds.<tipo>.gameM` (metros) · `src/content/simulation.json` → `trafficQueue` |
| **el tamaño de UN vehículo contra su gente** (la bici más grande, el Jeep más chico) | `src/assets/vehicles.json` → `bodyK`: escala el vehículo entero —arte, huella, cargo, manubrio— y no a la persona. Uno que no cabe girando en una calle angosta gira igual (`physics.js`, `p.tight`): `pnpm smoke:tightturns` contra un servidor FRESCO |
| **cómo suena cada vehículo** — su motor o que no tenga, sus marchas, su sonido propio (el chirrido de la banana, la campanita de la chopper, la trompeta del Jeep) y la cajita del carrito | `src/assets/vehicles.json` → `voice` (`motor`, `gears`, `roll`, `call`) sobre recetas `veh_*` de `src/assets/audio.json`; las frases del carrito, `voices.icecream`; lo toca `src/game/audio.js → engine/vehicleSounds/iceCream`. `pnpm smoke:vehiclesounds` contra un servidor FRESCO |
| **qué agarran las manos de quien maneja** — el manubrio de una bici o una moto, el volante de un carro (y el de carreras del Turbo) | `driver.bar` (el puño, de afuera a adentro) o `driver.wheel` (`at`, `rM`, `tubeM`, `tiltDeg`, `race`) en `vehicles.json` y `actors.json → traffic.kinds`; el del carrito chocón, `feriaAssets.json → chocones.view3d.car.wheel`; el del go-kart, `c2d/faroPlay.js → WHEEL` → `src/domain/steering.js` (puro: el aro que se dibuja y las manos salen de la misma cuenta), dibujo `vehicleModels.js → raceWheel`; cuánto gira, `driver3d.wheelDeg`. Hoja: `node tools/shot-avatars.mjs <png> <url> --drive[=turbo,bici]`; `pnpm test:steering` |
| **cómo pedalea quien va en bici** | el eje, `vehicles.json → driver.feet.crank`; las piernas son las de la gradería medidas sobre ese eje: `avatar3d/gait.js → seatPose` del paquete (`hub`) |
| **una calle de barro o lastre tapada por lo que se estampó después del build** | `python3 tools/emit_streets.py` la mide; `pnpm world:streets` la repara (y `world_snapshot.py save`); `tests/test_streets_clear.py` |
| **cómo se ve un puesto según lo que vende** | `src/assets/world-props.json` → `landmarks["kiosk:<product>"]` |
| **la tinta y la fuerza de TODA sombra de sol** (una sola: ningún registro trae la suya) — cómo se pinta una nueva | `effects.json → sunShadow` (`color`, `alphaAtNoon`, `alphaAtDusk`) → `c2d/shadows.js`: `castShadow` (la tinta y la fuerza; en la vista a pie no pinta, la tira la escena), `poleShadow`, `sweptShadow`, `sweptDisc` (pegadas al pie de lo que las tira), `keptShadow` (lo quieto la guarda) y `rig3d.js → fillRigShadow` para lo armado con el aparejo. **Dos que se juntan son una**: `openShadows`/`closeShadows` las reúnen en una hoja y la componen una vez (en 2D, por `shadowGroup`), y se saltan lo que ya tapa una nube (`skycover.js → skyMask`); la forma se pinta en el lienzo que `castShadow` entrega, y lo plano que tapa su propia sombra lo dice con `coverShadow`. Quien entrega un avatar por su cuenta (`SK.avatar`) pide `people3d.js → personShadow`. `tests/test_effects.py` falla si alguien pinta una por su cuenta |
| **how a shadow answers the sun; how tall a building is** — y **cuánto sol hay para tirarla** (de noche, ninguna) | `src/assets/effects.json` → `sunShadow` (`phaseLight`) / `buildingHeight` |
| **el relieve del terreno y la sombra de las nubes** | `src/assets/effects.json` → `terrainShadow` / `skyCover` (verbos: `c2d/relief.js`, `c2d/skycover.js`) |
| what a vehicle DOES: wake, shadow, turn wind, **headlights**, **la inclinación de una moto en la curva** (`bank`: se acuesta y gira el manubrio — las cajas con `steer` de `body3d`) | `src/assets/effects.json` → `vehicle` (el cálculo, `systemShapes.js → vehicleBank`; el aparejo lo aplica con `makeRig → roll`) |
| landmarks, signs, parcel props, scenes | `src/assets/world-props.json` — una señal de poste con placa (ALTO, CEDA, VELOCIDAD, UNA VÍA, NO HAY PASO, PARADA, NO ESTACIONAR) es `signs.<tipo>.stand3d.plate` (`face` = su dibujo); la zebra, `signs.crossing.zebra`; DÓNDE va cada una lo decide el builder (`service/signs.py`, `finish.settle_altos`) |
| the world's palettes: estero, malecón, structures, streets, weather, piers | `src/assets/materials.json` |
| **un nivel de Historia**: su orden, lo que pide, el de **penales en el Lito Pérez** (`penaltyStages`: `start` y `venue` son la cancha; se aparece en la esquina que dice `football.json → penalties.corner`, por donde se entra entre dos graderías; sin reloj ni entregas, `src/game/penaltyStage.js`) | `content/world/stages.json` → `pnpm world:stages` lo lleva al mundo sin reconstruir (después `world_snapshot.py save`); el puntaje, `football.json → penalties.stageScore`; el candado, `progress.js → isStageLocked` (cada nivel pide el anterior); `pnpm smoke:penaltystage` contra `vite preview` |
| **el ancla que guía** (el compás): la azul de El Cocal, apunta con la cruz y su borde dice el estado | `src/assets/hud.json` → `compass.anchor` / `compass.needle` (`systemShapes.js → paintCompassDial`) |
| the HUD, the minimap, the crossing card, the tide bar | `src/assets/hud.json` |
| trees and wood mixes | `src/assets/flora.json` |
| **cómo se ve un árbol desde ARRIBA** — lóbulos, palma en estrella, ramas peladas; **en 3D**: tronco, a qué altura va cada capa de la copa, raíces del mangle, inclinación de la palmera, su sombra desde el pie; **la sombrilla del guanacaste en la vista 3D** (`byForm.guanacaste_umbrella.umbrella3d`) | `src/assets/effects.json` → `flora25.topdown` (`kinds.*.trunkFrac/trunkWM/layerH/layerMaxR`, `byForm.*.roots`; trazos: `c2d/floraTop.js`, pinhole y sol: `c2d/flora.js → paintFlora`); los árboles de acera se apagan en `flora.json` → `roadside`. Hoja: `pnpm shot:trees3d` |
| **los postes de la calle y su modelo por sector** | `src/assets/lights.json → street` (modelos y qué sector usa cada uno); el mismo modelo se pinta en las dos vistas |
| **dónde se para cada poste de la calle y hacia dónde mira** | dónde: `churchill/world/service/streetlights.py` (`settle_at_kerb`: el de una esquina, en la acera de las dos calles) → `python3 tools/emit_streetlights.py --emit` (y `world_snapshot.py save`), los puestos a mano `content/world/blocks.json → lamps`; hacia dónde, `render/streetLamp.js → streetOf` (la calle misma, nunca el suelo a tantos metros). `pnpm test:lamps` |
| **el tablado de la feria, su baranda, sus pilotes y el rótulo** | `src/assets/materials.json → feria.deck` → `src/domain/feriaDeck.js` |
| **la luz de luna con la cámara abajo** — cuánta sombra tira según su fase (nueva, ninguna); **cuántas lámparas tiran sombra** | `effects.json → view3d.moonlight` → `three/index.js → moonNight` · `quality.<nivel>.lampShadows` → `three/lights3d.js` |
| **las luces de la feria** — guirnaldas, baranda, puestos y juegos; ningún poste de alumbrado | `materials.json → feria.lighting` (`aisles`: las guirnaldas de los pasillos, en METROS desde el centro del campo; `lantern`, las lamparitas separadas que alumbran el tablado y tiran sombra; `ridesK`, cuánto ponen los juegos; `floor` la pista del DJ a oscuras), los letreros de las puertas (`feriaAssets.json → $rides.gate.lamp`) y, por juego, `feriaAssets.json → <juego>.view3d.lamps` (`n`/`rK` en ronda, `grid`, `at` puntos en metros, `upright` un anillo parado: la rueda) → `c2d/feriaLights.js` |
| **cómo se mueve y cómo se monta un juego de la feria** — la física del martillo (`pendulum`: contrapeso, motor, vueltas, fricción, freno), la vía de la montaña rusa (`coaster.points`), el precio, lo que dura la vuelta, las cámaras | `feriaAssets.json` → `<juego>.view3d` (`ride`, `pendulum`, `coaster`) y `$rides` → `src/game/feriaMotion.js` y `coasterTrack.js` (puros, sin mundo), `feriaRides.js`, y la visita `feriaVisit.js`. Lo que se repite y se mueve se pinta con `c2d/rigPiece.js → piece(nombre, marco)`: en 3D se arma UNA vez por nombre (`three/parts.js`), así que lo que cambia el dibujo va en el nombre. `node --test tools/test-feria-motion.mjs`, `pnpm smoke:feriarides` contra un servidor FRESCO |
| **las puertas de entrada y salida de un juego, su portón, su cerca, y la plataforma metálica con escalera** | dónde: `feriaAssets.json → <juego>.view3d.gates` (`ringM` + `inDeg`/`outDeg`, o `rectM` con `in`/`out` [u, v, rumbo] y `fence`) y `landing` (`hM`, `edgeM`, `depthM`, `wM`; `own` si el juego ya trae su piso; en un juego REDONDO es un gajo que sigue su contorno, `roundDeck`, o le da toda la vuelta con `ring` (`arc`: de una escalera a la otra); `twin`, una por cabina del martillo: `edgeM` es donde pega con él); cómo son: `$rides.gate` (`openS`, `stairs`, `metal`) → `game/feriaGates.js` (también el choque y el camino) y `c2d/feriaGates.js`. Las puertas de cada carro las abre `feriaMotion.js → openGate/doorK` |
| **que la gente QUEPA en un juego de la feria** — asientos, cabinas, techos, cadenas | las medidas de cada `<juego>.view3d` (`$rides._body` dice cuánto ocupa la persona más grande, con afro); `tools/lib/seatedBody.mjs` la mide sobre el modelo tallado y `node --test tools/test-feria-motion.mjs` falla si alguien se sale, topa el techo o se junta con el vecino. El **martillo** está calcado del Sky Master del Parque Diversiones: cabinas dobladas (`bendDeg`, `rowsM`, `sideM`, `seatHM`, `panelM` → `feriaMotion.js → hammerHalf`), y su rótulo curvo (`sign.text`) se escribe con `c2d/bulbFont.js`; si cambia `armK`, se reafina `pendulum`. Se aborda sólo por la ENTRADA (`$rides.gateReachM`) |
| **los tablones de la feria** — su grano, sus nudos y sus clavos | `materials.json → feria.deck.structure.boards` → `c2d/feriaDeck.js → paintBoardTile`, un mosaico que se repite en 3D |
| **las tandas y la fila de los juegos de la feria, y cómo se sube y se sienta alguien** | `feriaAssets.json → $rides.queue` → `src/game/feriaGuests.js`: el juego para, se bajan todos, subís vos y después la fila hasta llenarlo (`batch`); la rueda y el pulpo, carro por carro (`wheel`); el teleférico, góndola por góndola en sus dos estaciones (`cable`); la montaña rusa se apura para llegar. Cuánto dura cada cosa: `runS`, `fillS`, `leadS`, `waitS`, `youK`. Las puertas y portones los mueve `feriaMotion.js → setGate/setDoor`. Escoger carro o carreta: `SEATS[form].sides` y `feriaVisit.js → sideChoice/chooseSide`. El camino por gradas es `SEATS[form].way`, y los pasos de subir, girarse y sentarse son los mismos para vos y para la fila: `src/game/feriaTrip.js`. Nadie cambia de alto de un cuadro a otro: lo mide `pnpm smoke:feriarides` |
| **el Faro**: su torre por fuera y por dentro, la base de piedritas, la explanada, las mantarrayas, las bancas, los arriates, sus luces | `materials.json → punta.faro` / `punta.fan` / `malecon.esplanade` → geometría pura `src/domain/faro.js`, dibujo `c2d/faroTower.js`, `c2d/faroGarden.js`, `c2d/punta.js` |
| **el trampolín y los go-karts de la explanada**: la física del brinco (presionar, soltar, correrse, voltereta), la gente que brinca, cómo se maneja un kart | `materials.json → punta.faro.play` → `src/game/bounce.js` y `drive3d.js` (puros), `src/game/faroPlay.js`, dibujo `c2d/faroPlay.js`, cámara `effects.json → view3d.cameras.jump`. `pnpm test:faro` |
| **el frente de mar, de la explanada a la calle de tierra**: las franjas, el parqueo, el parque del Muellero con sus islitas rojas, el talud de piedras, la acera gris con su guía amarilla (`tactile`) y su bordillo (`curb`), la línea del mar (`shoreline`) | `content/world/punta.json` → `tools/emit_explanada.py`, `emit_paseo_thin.py` y `emit_malecon_end.py`, en ese orden y sobre un mundo que NO los traiga ya (después `world_snapshot.py save`). **La acera de franjas mide `walkM` de punta a punta, también frente a la feria**, con el verde detrás y su muro abierto en la rampa (`escollera` / `escollera_feria`); en un mundo que ya la trae, `emit_paseo_thin.py` sólo empareja ese frente. `tests/test_paseo_walk.py` |
| **las islas verdes con murito** — las palmas de la explanada, el separador del Paseo, los árboles de las franjas en la zona verde | dónde: `content/world/punta.json → palmIsles` → `tools/emit_palm_isles.py`, el último del frente de mar (después `world_snapshot.py save`; con `--only x0 x1`, sólo los árboles que eran de ese tramo); cómo son (alto, grueso, tintas, matitas): `materials.json → median.raised` y `punta.palmIsle` → `c2d/islets.js`; no se pisan, `faroPlay.js → onPalmIsle` |
| **las bancas del Paseo y de la explanada** — a cuánto de la orilla, cuánto se apartan de postes y árboles, dónde no va ninguna | `content/world/punta.json → benches` → `tools/emit_benches.py`, después de las palmas y de la feria (y `world_snapshot.py save`); `tests/test_benches.py`. La fila de go-karts: `materials.json → punta.faro.play.karts` (`at`, `rowDeg`, `gapM`) |
| **los pisos del frente de mar, el murito de piedritas de las franjas, las piedras del talud, la baranda** | `materials.json → malecon` (`band`, `esplanade`, `retro`, `tactile`, `curb`) y `punta.riprap` / `punta.rail` → `c2d/malecon.js`, `c2d/punta.js`, `three/coastRocks.js` |
| **cómo baja la playa hasta el mar** y dónde la arena llega al ras de la acera | `water.json → coast` / `level` → `src/domain/coast.js` (puro), `src/render/coast.js` (`punta.flush`) |
| **el tema de un carrusel** — techo, espejos, luces, qué monturas lleva | `materials.json → carousels` (`villa` navideño, `feria` con cuatro carretas y sus bueyes; `rides` dice cuál usa cada uno) → `c2d/christmasCarousel.js → carouselKit`, monturas en `c2d/holidaySeats.js` |
| **las carretas del carrusel** — sus diseños, medidas, ruedas, la compuerta que hace de rampa | `materials.json → carousels.feria` → `src/domain/carreta.js` (geometría pura) y `c2d/carretas.js`; los paneles pintados, `public/sprites/carretas.webp`, los arma `tools/gen_carretas.py`; el brillo, `three/gloss.js`. `node --test tools/test-carousel.mjs` |
| **el cuerpo de un animal de vóxeles** (el pesebre, los bueyes, los venados de la villa) | `src/render/c2d/voxelAnimal.js` → `animalCells`: uno solo para los tres; cada quien le suma lo suyo (yugo, cobija, cuernos) |
| **la montaña rusa «Viaje a Iriria»** — vía, isla, casa, cascadas, río, fogata | `feriaAssets.json → iriria.view3d` (`coaster`: `points`, `loops`; `isle`: `hills`, `river`, `holo` el túnel de luz y su portal (hoja: `node tools/shot-cave.mjs <png> <url> --light "u,v,z,u,v,z"`), `coaster.calm` el tramo despacio que lo deja ver, `spring`, `campfire`, `house`) → vía `game/coasterTrack.js`, terreno, cuevas y salones `src/domain/isle.js`, dibujo `c2d/iriria.js`, agua `c2d/isleWater.js` + `three/flow.js`. Todo en METROS, en el marco (u, v) de la estación, +v el mar. **Antes de tocarle un motivo, leer `docs/design/viaje-a-iriria.md`**: de dónde sale cada cosa y qué no se representa |
| **los senderos de la isla** — por dónde van, sus uniones (`joints`: un descanso plano con esquinas de UN solo ángulo, se arma solo donde un sendero nace o muere en otro), sus túneles, puentes, gradas, barandas y rótulos; el puente colgante | `iriria.view3d.isle` → `trails` (cada uno con sus puntos), `walk` (`fence`, `hanging`), `signs`, `trailLamps` → `src/domain/isleTrails.js` (puro), `isle.js → rails/railAt`, dibujo `c2d/isleTrails.js`; quién pisa qué y la cámara, `src/game/isleWalk.js`. `pnpm test:isle`, `pnpm smoke:isle` contra un servidor FRESCO. **Los rótulos** (`signs`): cada uno nombra su sendero (`trail`, `m`, `side`) y se para solo a lo largo de él, con una o dos líneas que siempre caben (`isle.js → signsOf`) |
| **la madera de los senderos, una por ambiente** — tablas, postes, bejuco y vetas | `iriria.view3d.isle.timber` (los nombres de `biomes`, más `base` y `caverna`) → `c2d/isleTrails.js → timber/slab`: una sola tabla (`slab`) para senderos, puentes y balcones; los postes terminan en el canto del piso (`DECK`) y lo que sostiene son las patas (`legs`), metidas bajo el tablado. El suelo pasa por debajo de las tablas: `src/domain/isle.js → BELOW/SHOULDER`, y `pnpm test:isle` lo mide |
| **que nadie atraviese la puerta ni el portón de un juego**, y cómo se reparte la gente al bajar | `feriaAssets.json → <juego>.view3d` (`landing.laneM`, `cabin.aroundM`, `rowBackM`) → `game/feriaMotion.js`; vos salís de PRIMERO y los demás en fila detrás, esperando si te parás (`feriaGuests.js → staysPut/behindSomeone/exitPace`, `$rides.queue.behindM/stepGapM`; por el sendero, `isleLife.js → waitsBehind`, `feriaLife.isle.exits`); los grupos esperan repartidos, `simulation.json → feriaLife.meetOutM/meetWideM`. `node --test tools/test-ride-doors.mjs tools/test-ride-rails.mjs` (las barandas) |
| **las planicies de la isla y sus barandas** — qué se camina suelto, la baranda que bordea cada plano | `iriria.view3d.isle.walk.yards` → `src/domain/isleYards.js` (puro: sale del terreno, no se dibuja a mano), `isle.js → railAt`; sólo se abren los campos grandes (`leastM2`, `openM`), y ahí el sendero es de tierra pisada (`walk.dirt`, `isleTrails.js → dirtRun`); en lo chiquito la baranda va pegada al sendero. `pnpm test:isle`. Adentro de una planicie no va ninguna baranda: una esquina o un montículo encerrado entre senderos se le suma (`cornerM2`). Toda punta remata en otra baranda, una unión o un puente (`walk.fence.joinM`, `pinM`, `tieM`; `isle.js → meet`, `out.yards`). Dos uniones casi pegadas se hacen una: el mismo punto en los dos senderos. Lo que va en el aire lleva las tablas hasta debajo de los postes (`fence.overM`). Hoja de cerca, sin levantar el juego: `node tools/shot-cave.mjs <png> <url> <sendero>:<k>:<giro>:<inclinación>:<atrás>:<alto>…` |
| **las luces de noche de la isla y el islote** — las bolitas de luna sobre las barandas, los faroles de jícara | `iriria.view3d.isle.moon` / `jicara` / `trailLamps`; `canopy`, la luz suave de las copas → `isle.js → moons`, su luz en `c2d/feriaLights.js` |
| **los ecosistemas de la isla** — bosque nuboso, seco, sabana, páramo, manglar, playa: sus suelos, árboles y neblina | `isle.biomes`, `forest`, `trees`, `cloud` (dónde hay nube y cuánto se ve), `mist` → `c2d/isleFlora.js`, la neblina `isleWalk.js → cloudAt` y `three/index.js`. Ninguna mata pisa ni tapa el tablado (`forest.deck`), y el tronco y las raíces llegan siempre al suelo (`isleFlora.js → planted`) |
| **los cerros huecos** — la caverna de oro precolombino (sus piezas, discos y vetas: `isle.gold`; las del piso, `hollow.pieces`) con su jardín y sus balcones, el bosque nuboso de adentro, el Churchill Perdido | `isle.hollow`, `isle.woods`, `isle.gold` → `isle.js → hallAt/floorAt`, dibujo `c2d/isleCave.js`; el premio, `economy.claimGift("isle-relic")`, una sola vez. Bajo tierra la madera refleja menos el oro (`isle.gold.wood`), o sale roja |
| **la lagunita de arriba, de donde sale la cascada** — su orilla, hondura, piedras, juncos y lirios; **el cerro de la cascada, todo de zacate** | `isle.spring` (`shape`: filas [v, medio, cuánto a cada lado]) → `src/domain/islePond.js` (puro: de una sola orilla salen el hoyo, el agua y las piedras), dibujo `c2d/iriria.js → shoreBank`, agua `isleWater.js → source`; las cajas del zacate, `isle.crag` (`face`, `side`, `turf`) → `iriria.js → asCrag`; el canto verde que la tapa por el lado de la gruta, `isle.brink` → `isle.js → knot` |
| **los animales de la isla** — cómo son, si salen de día o de noche, por dónde andan, qué suenan; hormigas y luciérnagas | `isle.creatures` (`boxes` o `snake`; `life`: `when`, velocidad, ronda, `voice`), `isle.placed`, `ants`, `fireflies` → `src/domain/isleFauna.js` (puro) y `c2d/iriria.js → animals` |
| **los cuadritos del agua** — mar, ríos, cascadas, lagunas y piscinas, del mismo lado y los mismos tonos que la montaña | `materials.json → voxelSkin.isla` → `three/water.js` (`waterSize`, `waterCell`, `waterTone`; `weave` promedia el tejido en el cuadrito); la arena mojada los usa también (`look.js`); sin WebGL, `c2d/water.js → drawWaterPixels` |
| **los cuadritos del juego** — la tierra de la isla, los árboles, las gaviotas, las mascotas y los animales hechos de cubitos en gradas | `src/assets/materials.json → voxelSkin` (`isla`, `flora`, `fauna`: `cellM`, `farM`, `minPx`, tonos) → el shader `src/render/three/pixelSkin.js`, que talla los cubos sobre cualquier malla sin sumar triángulos; se pide con `materials.pixels(nombre)` o `piece(…, { pixel: "fauna" })`. Va pegado al marco de la pieza: lo que se mueve tiene que ser una `piece`, o los cuadritos se le corren |
| **la forma de los cerros de la isla** — aspereza, falda, piedra, tonos amarillos, pinos | `iriria.view3d.isle` → `cellM`, `rough`, `skirt`, `rockAt`, `warmAt`, `pines`, `stepM`, `climbK` → `src/domain/isle.js` (`height` es la malla misma: lo que se ve es lo que se pisa) |
| **la tormenta desde arriba** — cuánto tapan las nubes y el claro alrededor de quien maneja | `effects.json → sky.clouds.top` (`stormAlpha`, `clearing`) → `c2d/clouds.js` |
| **la espera antes de bajar a la feria o a la villa** | `effects.json → view3d.cameras.arrival` → `game/index.js → settleArrival`, `ui/ArrivalScreen.jsx`; la pantalla se pinta ANTES de armar (`App.jsx → arrive`) y la isla se adelanta en `isleWalk.js → warmIsle`. Lo que se pregunta por cada punto del suelo va por casillas, nunca recorriendo la lista |
| **el Año Nuevo en el Faro** — fechas, cámara, pólvora, el 2027, los parlantes, la gente de la playa, la pólvora de fondo del Faro y la feria | `simulation.json → newYearShow` → `src/content/newYear.js` (cuándo es y lo que pone), `src/game/newYear.js` (parlantes, gente, fondo; dónde se para la gente, `party.zones`, y `tideTop`, hasta dónde sube la marea esos días para no mojarla), la función en `src/game/nativityShow.js → PLANS.ano` (el mismo motor del nacimiento), **las tomas** de su cámara en `acts.faro.shots` → `src/render/cameras/shots.js` (puro: un movimiento a paso parejo por toma, el corte en el compás; `node --test tools/test-show-camera.mjs`), cuánto alumbra y tiñe la pólvora en `fireworks.look` → `src/game/fireworks.js`, los dígitos `src/domain/yearDigits.js`; mientras corre se retira la Sagrada Familia (`newYearStage`). La música, `python3 tools/fin-de-ano/musica.py <carpeta> corta\|larga` y `audio.json → villa.songs.{ano,anoLarga}`, `villa.faro`. `?ano` lo ensaya fuera de `main`; cuadros sueltos, `ANO=1 CADA=60 node tools/nacimiento/grabar.mjs <carpeta> 1 38 540` (`VISTA=844x390`, acostada); el reel, `TRAMOS=… FPS=60 LIMPIO=1` y `tools/fin-de-ano/montar.mjs`; las dos imágenes de la publicación, `tools/fin-de-ano/imagenes.mjs` |
| **la cumbia de la fiesta** — los pasos, las parejas y sus vueltas, quién baila qué | los pasos son del paquete (`avatar3d/cumbia.js`: frase de 16 tiempos, con los pies apoyados por IK; los otros ritmos son tablas del mismo motor, `avatar3d/ticos.js`); cuántas parejas, a qué distancia, sus manos y sus figuras, `simulation.json → newYearShow.party.couples` → `src/game/couples.js` (puro); el baile suelto, `party.cumbia` → `rave.js`; tu personaje en el mirador, `newYearShow.hero` (`dance`, `waves`: cuándo saluda). Ningún brazo se mete en la cabeza ni en el pelo: `node --test tools/test-clear-head.mjs tools/test-couples.mjs`. Hoja: `node tools/shot-avatars.mjs <png> <url> --dance[=swing,calipso,tambito]` |
| **los ritmos de la tarima** (con la orquesta, los de cada canción todo el año; con DJ Urtech, del 31 a Reyes, `newYearShow.from … to`: cumbia, swing criollo, calipso limonense, tambito; la punta, con «Sopa de Caracol») y cómo los baila la feria; **qué se ofrece al terminar la función** | `audio.json → voices.dj.party` (canciones, cada una con su `rhythm`, y `steps: 12` si va en 6/8; instrumentos en `src/audio/radio.js`) y `simulation.json → newYearShow.djParty.rhythms` (los pasos de cada ritmo: suelto, con falda, el tuyo y la pareja) → `feriaLife.js`, `parkWalk.js`; los botones, `ui/NativityShow.jsx` (`newyear.next/feria/stay/drive`) → `App.jsx → visitFeria`. `node tools/smoke-newyear-next.mjs` contra un build de ensayo |
| **que haya gente de todas las estaturas y contexturas** | las tablas `avatars.json → random.height/weight`, repartidas por guardarropa en `src/avatar/random.js → spread`; quien tiene nombre conserva su cuerpo en `avatars.json → builds` |
| **las misiones dentro de Historia** — cuál sigue, dónde se ofrece, desde cuántos metros, cuánto se queda el aviso de cuál sigue (`tipS`) | cuáles son y su orden: `content/world/stages.json`; cuándo se ofrece: `progression.json → missions` → `src/game/missions.js` (también a dónde apunta el ancla y qué puesto guarda la misión). **El rótulo de la misión sale sólo mientras se hace** (`HUD.jsx`), y en el turno de la de penales el estadio ofrece sólo «Empezar misión»: la tanda suelta vuelve cuando está ganada; arranca donde uno está y vuelve ahí, `modes.js → startStage(…, { story, from })` y `App.jsx → startMission/keepDriving`. `pnpm test:missions`, `pnpm smoke:storymissions` contra `vite preview` |
| **el tutorial, que es la misión 1** — qué misión enseña, los pasos de Piri y sus umbrales | `src/content/progression.json → tutorial` (`stage`, `steps`) → `src/game/tutorial.js` (`teaches`: la primera vez; `initTutorial` detiene el reloj y el final lo devuelve); arranca en `modes.js → startStage(…, { lesson })`, que además la repite. La entrega de la lección cuenta para la misión. `pnpm test:missions`, `tools/smoke-guide.mjs` contra `vite preview` |
| **los sellos del pasaporte** y el de El Churchill Perdido, que se gana al encontrarlo | `src/domain/port.js → stamps`; el que no es un hito del mapa lo da quien lo encuentra, `game/port.js → findStamp`; su foto, `iriria.view3d.isle.hollow.relic.photo` → `isleWalk.js → relicPortrait`; el dibujo del sello, `ui/Port.jsx → Seal`. `pnpm test:port` |
| **los secretos del puerto** — cuáles hay, su XP, su nombre y su pista; la página del pasaporte | `src/domain/port.js → achievements` (ids opacos), textos `port.<id>` y `secret.<id>`; los de fuera de la isla, cuándo pasan, `src/game/secrets.js`; la página, `ui/Port.jsx → Secrets`: uno pendiente no dice nombre ni lugar. `pnpm test:secrets` |
| **el pasaporte de quien entró con su cuenta** | `account/levels.js` lo junta (`port`: id → cuándo; sólo suma, la fecha propia manda porque de ella cuelga la foto); las monedas de un sello, `game/port.js → award` por `economy.claimGift("port-<id>")`, y `tools/export-shop.mjs → finds`. `pnpm test:account` |
| **el tanque del parque por dentro** — la verja que se corre, el caracol, la plataforma de silla, el depósito, el mirador, los parlantes de las gradas | `materials.json → centro.tank` → `src/domain/tank.js`, dibujo `c2d/tankTower.js`; qué reja se abre y qué bloques arma el pintor, `content/world/centro.json → tanque` (`openOn`, `openTop`, `only2d`). `pnpm test:tank` |
| **subir una torre** (el Faro y el tanque): pisos, dónde cabe un cuerpo, la cámara del caracol, la plataforma | `src/domain/spiralTower.js` (puro), `src/game/towerWalk.js` (`stairPose`: el techo se pregunta desde el peldaño que el ojo tiene debajo), `c2d/spiralStairs.js`, `domain/stairLifts.js` |
| **las secciones de la portada** — Historia (la ciudad, a pie desde el Faro), Misiones (los niveles), Arcade, Recorrer (los lugares) | `src/ui/screens/TitleScreen.jsx → MODE_IDS` (cada tarjeta lleva `data-mode`: las herramientas entran por ahí, no por su puesto); por dentro los niveles siguen siendo `GAME_MODE.STORY`. Historia: `App.jsx → story` → `game/index.js → enterStory`, y el vehículo parqueado, `parkWalk.js → parkNearFaro` |
| **la cara y el saludo de una persona** — quién sonríe (`happy`), quién se ríe (`joy`), cómo saluda | cuántos, por guardarropa: `avatars.json → moods` → `avatar/people.js → lookFor`; ponérsela a alguien, `inMood(look, cara)`; el dibujo es del paquete (`compose.ts → drawMouth/drawFace`). El saludo, `src/avatar/gestures.js → wave/greet` (`arms: "greet"`). Hoja: `node tools/shot-avatars.mjs <png> <url> --greet` |
| **del sello del Faro al Año Nuevo** — el anochecer, la invitación de Piri y hasta cuándo la hace; tu personaje en el mirador | `simulation.json → newYearShow` (`dusk`, `hero`, `opensUntil`) → `nativityShow.js → nightfall/duskPose/showGuest`; lo que dice Piri, `ui/Port.jsx → Greeting` (`port.dusk.*`, `port.newyear.*`) |
| **cuándo sale la bienvenida** | `App.jsx → pastEntry`: hasta tener el sello del Faro en el pasaporte (`domain/port.js → earned`) |
| **el nacimiento** — el evento de Nochebuena: el repique, la cinemática (cámara, tiempos, textos), la familia en el Faro, el aviso en vivo | `simulation.json → nativityShow` → `src/game/nativityShow.js`, lo de encima `ui/NativityShow.jsx`; la hora en que nace es `infantRevealsAt` del catálogo de temporadas (backend y `tests/fixtures/villa-mora-v4.json`, el que va en el build: se cambian juntos, subiendo `revision`); la canción, `audio.json → villa.songs.burra`. Al terminar, o con «Saltar» (`skipTo`), se QUEDA en el Faro (`stay`) hasta «Volver a la villa»; la foto con tu personaje, `photo` (`spot`, `view`). `?nacimiento` lo ensaya fuera de `main`; `node tools/shot-nativity.mjs`, `node tools/smoke-nativity-premiere.mjs <url>` |
| **la pólvora del nacimiento** — qué bomba revienta, cuándo, dónde, de qué color, y la que sigue saliendo mientras uno se queda (`encore`); cómo alumbra y cómo suena | `simulation.json → nativityShow.fireworks` → `src/game/fireworks.js` (puro: `KINDS`, luz y sonidos) y `src/render/three/fireworks.js` (cada tipo, `FORMS`; la luz `flash` tiñe la escena y `sky3d.js`); recetas `polvora_*` de `audio.json`. `node --test tools/test-fireworks.mjs` |
| **una canción grabada de la villa** (los parlantes y la función tocan un `.ogg`; si no llega, la banda sintética) | `audio.json → villa.songs.<id>.recording`; los de «Hacia Belén va una burra» los hace `python3 tools/nacimiento/belen.py <sf2> public/audio` |
| **las luces de colores de la villa** | `materials.json → seasons.festive` → `content/seasons.js → festiveInks` |
| **el tambor de la villa** — el del tamborilero y el que se lleva puesto (el mismo), y cómo se toca | el tambor y sus correas, del paquete: `tuning.json → voxel.gear.drum` → `avatar3d/gear.js` (fase `drum`: liso, no se arma en cuadritos); el golpe, los palillos y las manos, `src/domain/drum.js` (puro: las manos a los lados del tambor y el bolillo cruzado bajo los dedos, así la muñeca no se quiebra), dibujo `c2d/villa.js → playDrum`. **Lo que otro necesita este cuadro se calcula FUERA de `R.at`**: lo de adentro corre al vaciar el aparejo, con la persona ya dibujada, y los brazos quedaban caídos. `pnpm test:drum`; hoja `node tools/shot-avatars.mjs <png> <url> --drum` |
| **la música de la villa** — canciones, orden, hasta dónde se oye al volante | `audio.json → voices.villa` (`playlist`, `reach`) → `src/game/villa.js → musicLevel` |
| **el Teleférico de Iriria** — góndolas, paso, estaciones, torres, la terminal de la isla; cada viaje se paga | `feriaAssets.json → teleferico.view3d` (`line`, `cabin`, `station`, `top`); por dónde va, `iriria.view3d.isle.cable` (`points` el tronco, `out` la ida, `back` la vuelta, `terminal`) → `src/game/cableway.js` (puro), dibujo `c2d/teleferico.js`, la visita `feriaVisit.js` (`topOf`), cámara `follow.from: "cable"`. `tools/test-cableway.mjs` mide que nada se le meta al paso; `pnpm smoke:cableway` contra un servidor FRESCO |
| **la Tuca Loca, el tobogán de troncos** — por dónde va el canal, la caída, la laguna, el tronco, la ceiba, el salpicón | `feriaAssets.json → tuca.view3d` (`coaster.points`: el canal; `coaster.water`: corriente y frenos del agua; `log`, `trough`, `pool`, `splash`, `ceiba`; `dock`: las gradas y el muelle) → la misma vía de la montaña rusa (`game/coasterTrack.js`), el tronco rígido `feriaMotion.js → tucaLog`, dibujo `c2d/tuca.js`; dónde está, `attractions.json → tuca` (el origen va SOBRE el tablado, que es de donde salen los altos). **Su terreno es de la isla**: `iriria.view3d.isle → cove` (la cala, su laguna, el islote), `creek` (el río que le llega) y `flume` (dónde está el canal y cómo le hace campo la ladera) → `src/domain/isle.js → flumeOf/flumePosts`. `tools/test-tuca.mjs` mide que quepa en su canal y que nada le pegue a quien va montado; el techo de palma de las estaciones, `c2d/thatch.js` |
| **bailar frente a la tarima** — hasta dónde se ofrece, qué pasos | `simulation.json → crowds.feriaAudience` (`floor`, `dances`) → `src/game/parkWalk.js → danceOffer/dance`; `pnpm smoke:dance` contra `vite preview` |
| **la pantalla del teléfono encendida mientras pasa algo** | `src/content/progression.json → screenAwake` → `src/ui/screenAwake.js` (en el APK, `ScreenAwakePlugin.java`) |
| **que un mueble quieto no se rearme cada cuadro** en 3D | se envuelve con `SK.rest(clave, dibujar)` → `three/collector.js` (`REST`, cada cuántos cuadros se revisa); lo que cambia de forma o de luz va afuera o en la clave |
| **que lo que no se ve no cueste** en 3D — lo grande en trozos, la gente y los juegos fuera de cuadro, el suelo plano en la pasada de recolección | `three/geometry.js → mesh3d` (`CHUNK_TRIS`), `three/collector.js → lookFrom/away`, `three/parts.js → around`, `c2d/gfx.js → flatUnseen`. Un pintor nuevo que sea pura tinta sobre el suelo pregunta `flatUnseen()`. `pnpm smoke:cull` contra un servidor FRESCO: mismo cuadro con y sin recortes, 0 píxeles distintos |
| **con qué choca quien camina la isla** — su cuerpo, las copas bajas, los pilotes | `iriria.view3d.isle.walk.body` → `src/domain/isle.js → inTree/postHits` (las copas, como las dibuja `c2d/isleFlora.js → SPECIES`) |
| **que llegar a la feria no detenga el juego** — la isla, la Tuca Loca y el teleférico se arman en un HILO APARTE; desde cuántos metros, cuántos trozos entran por cuadro | `effects.json → view3d.stills` → `three/stills.js`, `three/still.worker.js`, `attractions.js → warmStills`. Lo que ese hilo importa **no puede traer `world2d`, `state` ni `gfx`** (lo vivo va por `c2d/world3dLive.js`): el build falla si lo hace. La pantalla de carga espera a que esté (`cameras.arrival.buildMaxS`). En la villa, lo que no cambia de un adorno se arma una vez (`seasons.js → QUIET`) y sólo sus focos van cada cuadro |
| **lo que se adelanta en el arranque y detrás de los menús** para que la feria y la villa no hagan esperar — qué mosaicos se guardan, cuánto espera de más la barra | `effects.json → view3d.preload` → `src/game/preload.js` (`preloadPlaces`, `preloadProgress`; suelta todo al empezar una partida en otro lado), `W.hold/release`, `stills.js → keepStills`. `pnpm bench:arrival` mide del clic a poder entrar; `pnpm smoke:preload`, los dos contra `vite preview` |
| **el mar de la pantalla de carga** — las olas que suben con la carga, cubren la pantalla y bajan mostrando el menú | sus tramos, `src/ui/screens/BootScreen.jsx → LEGS`; las franjas, `src/ui/BootSea.jsx` y `.boot-wave` en `src/styles.css` (`--sea-min` deja sitio al texto fijo de abajo) |
| **el contorno del tablado de la feria** y sus aberturas a la isla | `content/world/attractions.json → feria` (`outlineLL`, `isletLL`, `mouths`) → `pnpm world:feria` (y `world_snapshot.py save`) |
| **el islote del Teleférico y de la Tuca Loca** — su contorno, sus pasos al tablado, por dónde se sale al puente colgante, sus matas | `iriria.view3d.isle.islet` (`ring` es el mismo contorno que `attractions.json → feria.isletLL`: se mueven juntos y `test:isle` los compara) y los senderos `paso`, `muelle` e `islote` → `src/domain/isle.js → isletAt`, `isleWalk.js → isletFooting`, dibujo `c2d/iriria.js → islet`. El puente es el ÚNICO paso a la isla. Los huecos del terreno bajo las gradas de la Tuca, `cove.pits`. `pnpm smoke:islet` contra un servidor FRESCO: empuja a quien camina por cada paso y mira que cruce y no caiga |
| **por dónde se sigue caminando al bajarse de un juego que da a un sendero** (la montaña rusa hasta el final de su puente, la Tuca Loca hasta la entrada del puente colgante) | `feriaAssets.json → <juego>.view3d` (`gates.trail`, `landing.bridge.isle.trail`) y `$rides.trail` → `src/game/trailWalk.js`: se camina solo hasta el final del pasillo, y ahí está el portón de SALIDA (`$rides.trail.gates`: a cuántos metros de la punta de cada sendero) → `src/domain/isleExits.js` (se abre a quien viene saliendo; de la isla para acá no se entra). `pnpm smoke:feriarides` mide que se llegue y que nadie lo atraviese a uno |
| **la cerca de un juego que no es un rectángulo** (la estación del Teleférico: se alarga por donde salen las góndolas bajitas; la de la montaña rusa: del lado derecho sale en diagonal desde el medio hasta la baranda del tablado, y atrás no lleva) | `feriaAssets.json → <juego>.view3d.gates.yardM` (sus esquinas) y `backAt` ([desde, hasta]: los lados que no llevan baranda) → se dibuja (`game/feriaGates.js → yardRuns`) y se choca (`attractionContact.js → yardContact`) con la misma línea; `node --test tools/test-cableway.mjs tools/test-ride-rails.mjs` |
| **los portones de la isla** (madera y palma) | `c2d/isleGate.js`; los llevan los juegos con `gates.isle`, y `gates.outZ` si la salida queda a otro alto. **Al bajar de la montaña rusa se escoge** la rampa o el puente a la isla: `landing.bridge.isle` → `game/feriaGates.js → forkOf`, `feriaVisit.js → chooseExit` |
| **los pilotes de la montaña rusa** — dónde se paran, cuánto se inclinan, el dado donde se apoya cada pata; chocan con quien camina | `coaster.postEveryM`, `leanM` → `src/domain/isle.js → trackPosts/postAt`; el dado, `BASE_M`: el pie es el centro de su TAPA y la pata no va más echada que `flatK`, así nunca sale por un costado (`pnpm test:isle` mide lo que pinta `c2d/iriria.js → trackWork`). La que sale del tablado no lleva dado: baja en un poste de su baranda (`coaster.railPosts`), y ninguna atraviesa los mecates (`tools/test-feria-posts.mjs`) |
| **cómo suena la isla** — un ambiente por lugar, de día y de noche; sus parlantes de tronco; ahí el DJ se apaga | `audio.json → voices.isle` y recetas `isle_*`; dónde van, `isle.speakers` → `src/game/isleSound.js` (puro) y `feriaSound.js → isleSounds` |
| **la vida de la feria** — quién se monta, compra, baila, juega, mira o conversa, y cada cuánto; cuántos andan sueltos | `simulation.json → feriaLife`; cuántos, `effects.json → quality.<nivel>.feriaWalkers` → `src/game/feriaLife.js`, por caminos de `src/game/walkGrid.js` (el mismo del parque). A la fila que está corta se le llama gente (`callS`, `callFrom`), así las tandas salen llenas. `pnpm test:walkgrid` |
| **qué tan parada es una cuesta de la isla, y quién anda en silla de ruedas** | `iriria.view3d.isle.walk.rampK` (metros que sube por metro) → `src/domain/isleTrails.js → ramp`: todo sendero menos el de `well` es una rampa pareja de descanso a descanso; si no alcanza el largo se le da más vuelta a sus `points`, no se sube `rampK`. Cuántas sillas y qué senderos llevan escalera: `simulation.json → feriaLife.isle` (`chairs`, `stairs`). `pnpm test:isle` mide la cuesta y las cruza de frente |
| **la gente que camina la isla** — cuántos, por dónde, cuándo bajan en el teleférico | `simulation.json → feriaLife.isle`; cuántos, `effects.json → quality.<nivel>.isleWalkers` → `src/game/isleLife.js`: una red hecha de los senderos, al azar en cada unión, y al final el camino más corto a la terminal. Llegan en el teleférico, por el puente de la montaña rusa (`$rides.queue.isleK`) o de la Tuca Loca |
| **el Tren al Puerto, guardado mientras se pule** | `src/content/progression.json` → `railway.open` → `src/content/railway.js` (`railwayOpen`); `?tren` lo abre para probar |
| **las tazas locas** y su chorreador que humea | `feriaAssets.json → tazas.view3d` (`steam`: el humito) → `c2d/tazas.js`; el vapor es el verbo `R.puff` del aparejo (`rig3d.js`, `three/steam.js`) |
| **cómo suena cada juego de la feria** — motor, aire, rodada, cadena, compuerta, golpes; desde qué distancia | `audio.json → voices.rides` (por `form`) y recetas `ride_*` → `src/game/rideSounds.js` (puro: del movimiento al sonido) y `feriaSound.js` (quién se oye). `node --test tools/test-ride-sounds.mjs` |
| **las gaviotas** — su cuerpo, cómo vuelan, las bandadas que se posan, **las que se tiran por el churchill** y cuántas según las entregas | cómo son: `actors.json → actors.gull.view3d` (`scaleK`: desde arriba / a pie; `mark`, el blanco en el suelo) → `c2d/gulls.js`; cómo vuelan y atacan: `simulation.json → gulls` → `src/game/gulls.js` (puro; `visits` es Recorrer y Arcade, al azar); en un nivel, `stages.json → hazards.gullRaid`, por entregas HECHAS (`pnpm world:stages`). `pnpm test:gulls` |
| **la foto del garaje en Recorrer y Arcade** (la de la temporada, o una al azar) | `src/content/stage-shots.json → modes` y `places` → `StageShot.jsx → modeShot`; la de la villa se saca con Vite en `GITHUB_REF=refs/heads/development` |
| **dónde se empieza** en Recorrer (el fondo del Muelle de Cruceros) y en Arcade (un puesto al azar) | `src/content/progression.json → modes.explore` (`startPier`, `startInM`) / `modes.arcade.startNear` → `src/game/modes.js` |
| **los enlaces de un código QR** — a dónde llevan, qué regalan (`/?qr=urtech`: la feria con una vuelta gratis por atracción) | `src/content/progression.json → launch` → `src/app/launch.js`, la pantalla `ui/screens/LaunchScreen.jsx`; los pases, `game/economy.js → payRide/claimGift`. `pnpm smoke:launch` |
| **la página de la pausa y la del perfil** (misma forma), la tarjeta de la biblioteca, la biblioteca y el canje de un código a mano | los bloques y su orden, `src/ui/screens.json → paused / profile / library`; las piezas, `src/ui/avatar/PlayerStage.jsx`, `LibraryCard.jsx`, `RedeemCode.jsx`; qué códigos hay, `progression.json → launch.links`. Lo que se abre desde la pausa vuelve a ella con la partida detenida (`App.jsx → inPause`). `pnpm smoke:screens` |
| **el paso de hoja del pasaporte** (sellos, logros, ajustes y sus pestañas, biblioteca) | `src/ui/pageFlip.js → flipPage(dir, commit)`: toda página nueva del pasaporte cambia por ahí; cuánto dura, `TURN_MS`; cómo se ve, `.port-flip` en `src/ui/port.css`; el sonido, `audio.json → recipes.page_turn`. Lo que va en una hoja entera (`BookSheet`) no suma `safe-area`: el papel ya está adentro |
| **un código nuevo, de QR o escrito: qué da y a dónde lleva** | una fila en `progression.json → launch.links` (`to`: `feria`, `villa`, `shop`, `avatar` o nada; `gift`: `ridePasses`, `coins`, `accessories`) y sus textos `launch.<id>.*`; el aviso «Recibiste…» y su botón salen solos (`src/ui/RewardNotice.jsx`). Una clase nueva de regalo: `launch.js → GIFTS`, `economy.claimLaunch` y su renglón en el aviso. `pnpm test:passes` |
| **los pases gratis de quien entró con su cuenta** | los entrega la tienda de Tsuru, una vez por cuenta: `economy.js → claimLaunch` → `accountWallet.js → redeem`; al usarse, `wallet.use`. `pnpm test:passes` |
| **la llegada desde el cielo** a la feria y a la villa | `effects.json → view3d.cameras.entrance` |
| **la vista de afuera de quien va montado** | `feriaAssets.json → <juego>.view3d.ride.follow` → `src/render/cameras/rideFollow.js` (puro) |
| **la cámara que acompaña al subir y bajar de un juego** | `effects.json → view3d.cameras.mount` (`easeRate`, qué tan suave arranca; `aheadM`, a qué distancia mira al salir) → `src/render/cameras/rideCamera.js`. Saliendo va DETRÁS de uno y el dedo la gira (`feriaVisit.js → lookFromRide`, `trip.exit`); a los `$rides.trail.lookS` segundos de soltarla vuelve atrás |
| **que la cámara no se vea por dentro del personaje** | con el ojo adentro del cuerpo no se dibuja: `cameras/index.js → eyeInside`, medido con SU cuerpo (`parkWalk.js → walkerReachM`, `walkerTopM`); contra una pared, el ojo sube por encima de la cabeza (`walk.shoulderUpM`) |
| **que la persona más ancha quepa entre las barandas de un juego** | 0,8 m a cada lado del centro (alta, gruesa y con afro): `node --test tools/test-ride-rails.mjs` lo mide en los doce juegos, de subida y de bajada |
| **las canciones de DJ Urtech** | `audio.json → voices.dj.songs` → `src/audio/djSet.js`; a WAV, `tools/render-dj.mjs` |
| **los accesorios de la tienda** (audífonos, cadena, gorras) | precio y cuáles vienen gratis: `economy.json → accessories`; cómo son: `avatars.json → wear` → `src/avatar/art.js`; el estante, `src/ui/WearShelf.jsx` |
| **el reel de la feria** — tomas del dron y su música | `tools/feria-reel/plan.js` (tomas y canciones), `shots.js`, `record.mjs`; el del código QR, `entrada-qr.mjs` (graba el juego con su interfaz, cuadro por cuadro) y `montar-qr.mjs`; el afiche, `afiche.mjs`; el código, `qr.mjs`; los logos y la paleta del tráiler que llevan todas, `marca.mjs` |
| the feria's rides and its defaults | `src/render/c2d/feriaAssets.json` (verbs: `c2d/feriaShapes.js`); **su vista 2.5D**: `$view3d`, y por pieza `liftM`/`baseM`; lo que se MUEVE en 3D (rueda, martillo, barco, tómbola, casa del terror, escenario del DJ, carrito chocón) es una `view3d.form` con sus medidas y tintas, armada por `c2d/feriaRigs.js` sobre el aparejo `c2d/rig3d.js`; las guirnaldas cuelgan con `materials.json → feria.lighting` (`hangM`, `sagM`). **Todos los juegos y los puestos de comida se levantan**: la Tagada, el Pulpo, las sillas, la pista de los chocones, el tiro y lo que hay bajo el toldo de un chinamo están en `c2d/feriaRides.js`; las guirnaldas y la baranda también salen por el aparejo. `node --test tools/test-feria3d.mjs` |
| spawn rates, buses, tides, the day cycle | `src/content/simulation.json` |
| **por dónde pasa la valla de un barrio cerrado en Recorrer** (a media cuadra, a escuadra con la calle) y su rótulo | `src/content/progression.json` → `unlocks.closures` ([lat, lon] de norte a sur) → `src/domain/closures.js` (puro; lo leen el dibujo, `c2d/streets.js → drawBarriers`, y el choque, `physics.js`). `pnpm test:progress` |
| **los anuncios al abrir el juego** —la villa, el Faro en Año Nuevo— (apagados) | `simulation.json → nativityShow.invite` / `newYearShow.invite` |
| unlocks, the tutorial, **the MVP gate** | `src/content/progression.json` |
| prices, coins, IAP | `src/content/economy.json` |
| **la tienda con cuenta de Tsuru** — quien cobra es Tsuru; el catálogo sale de los precios de siempre | cambiar un precio o agregar un artículo: su registro (`economy.json`, `vehicles.json`, `football.json`; la temporada, `economy.json → villa`), después `pnpm export:shop` y copiar `src/content/shop-catalog.generated.json` al servicio de Tsuru. La lista la arma `src/domain/shopCatalog.js`; los topes de lo que se puede ganar, `economy.json → earn.limits` |
| **cómo se ve esto en la tienda de Tsuru Account** (la ropa y las láminas de los vehículos) | `node tools/export-shop-art.mjs <url de un dev FRESCO> <carpeta de tsuru-account>`, después de cambiar un vehículo, una pintura o una prenda; qué tapa qué al vestir es del paquete: `avatar3d/wear.js → dressInGear` |
| **la billetera de la cuenta y lo que se compra sin conexión** | `src/game/walletQueue.js` (la cola, pura), `walletState.js` (progreso ↔ inventario), `accountWallet.js` (guardar, mandar, reintentar) → `economy.linkWallet`. Toda compra o ganancia nueva pasa por `economy.js` y se anota en `wallet`; toda ganancia dice de dónde sale (`addCoins(n, motivo)`). `pnpm test:wallet` |
| **entrar, crear la cuenta, recuperarla, juntar la partida, cerrar sesión** — la entrada del juego y sus pasos | la pantalla `src/ui/screens/AccountScreen.jsx` (sus bloques, `screens.json → account`; textos `account.*`), quién está adentro `src/ui/useAccount.js`; la sesión de Cognito sin Amplify `src/account/cognito.js`, el nombre, el personaje y los niveles `account/player.js` y `levels.js`, Google `account/google.js` (en el APK `AccountPlugin.java`), el enlace del correo `account/links.js` + `public/auth/magic/`. Sin las direcciones del build (`services.json → accounts.env`, las pone `deploy.yml`) no hay cuentas y el juego es el de siempre. `pnpm test:account`, `pnpm smoke:account` (servidores de mentira) |
| **los avisos en vivo de la cuenta** (algo cambió en Tsuru Account) | `src/game/liveEvents.js`, un WebSocket por persona; no traen datos, sólo qué cambió. `pnpm test:wallet` |
| **quién puede abrir la app con el enlace del correo** | `public/.well-known/assetlinks.json` (la huella de la firma del APK) y el `intent-filter` de `AndroidManifest.xml` |
| ads, analytics, remote content, **el aviso de versión nueva** (cada cuánto se busca, el sitio de cada rama para el APK) | `src/content/services.json` (**nothing secret** — it ships in the bundle) → `updates`; la cadena: `vite.config.js → versionFile` publica `/version.json` con `__BUILD_ID__`, `src/app/updates.js` lo pide sin caché, `ui/UpdateBanner.jsx` muestra el botón, `public/sw.js` revalida las navegaciones; `tests/test_updates.py` |
| screens, their slots | `src/ui/screens.json`; copy → `src/i18n/<lang>.json` |
| **la foto de cada nivel en el modo Historia** (a qué mira, desde dónde, a qué hora) | `src/content/stage-shots.json` → `node tools/shot-stages.mjs` escribe `public/stages/<id>.jpg` con la cámara libre 3D; `tests/test_stage_shots.py` pide encuadre y foto para cada nivel |
| design tokens | `src/ui/themeTokens.json` |
| any closed vocabulary | `churchill/world/enums/` → `pnpm vocabulary`. **Never retype a generated list.** |

### What stays code, on purpose

The compositor (`canvas2d.js`), the shape interpreter (`shapes.js`), and any
DERIVED geometry: `paintRoads`' casing and dashes, the Marino's
footprint-proximity rule, a pier's ENDS (they grow from the resolved shoreline
or a boat's stern, which is what survives a rescale), a ped's per-instance
motion. The line is `docs/inventory.md` §12: **data composes engine verbs, it
never becomes a worse programming language.** A registry with `Math.` in it has
stopped being one.

### The gates a migration has to pass

* **art** → a synthetic sheet, diffed: `shot-vehicles` · `shot-actors` ·
  `shot-landmarks` · `shot-signs` · `shot-parcels` · `shot-scenes` ·
  `shot-effects` · `shot-stands` · `shot-kiosks` · `shot-lights` · `shot-feria` · `shot-rails` · `shot-roofs` · `shot-trees3d` · `shot-avatars`, vs
  `tools/png-diff.mjs`. **Never diff a world scene** — the noise floor is 2 % to
  86 %. The Vite process on `:8734` is persistent: client modules, JSON and new
  imports are handled by HMR, so **do not kill it or delete
  `node_modules/.vite` as part of the edit loop**. A restart is diagnostic only
  after a reproduced optimizer/config failure; cache deletion is the last step,
  never the first. The sheets' own blank-guards catch a genuinely stale graph —
  believe them before the diff, then diagnose the specific request that failed.
  **But a long-lived HMR server splits the module graph for a tool that imports
  a source module by plain path**, and that is not the same failure. Once a file
  has been invalidated, the page's own graph holds it as
  `/src/game/daynight.js?t=1787029979794` while `import("/src/game/daynight.js")`
  mints a SECOND instance with its own module state. So `smoke:sky` and
  `smoke:shadows` — the only two that reach in and move the clock — set the hour
  on one `cycle` and read `sunShadow`/`weatherColors` off the other: both report
  the sky and the shadows never moving, with the code correct and every art sheet
  clean. `sunPosition()` sweeps in the same breath, which is what makes it read as
  a real regression. **LAS SMOKES QUE IMPORTAN MÓDULOS FUENTE VAN CONTRA UN SERVIDOR FRESCO**, en
  otro puerto (`pnpm dev --port 8736 --strictPort`), nunca contra un `:8734` que
  lleve un ciclo de edición encima. Son **nueve** y se reconocen porque hacen
  `import("/src/…")`: `smoke:sky`, `smoke:shadows`, `smoke:sceneshadows`,
  `smoke:standshadow`, `smoke:feria`, `smoke:grade`, `smoke:relief`,
  `smoke:clouds` y `smoke:tunnelveil`. Las de producción
  (`smoke`, `boat`, `crossing`, `theme`, `sponsor`, `night`) toman
  `vite preview` y no les afecta.

  Esto mordió CUATRO veces en un solo día, y no siempre igual: dos smokes que
  reportan que el cielo y las sombras no se mueven; una hoja de parcelas que sale
  ENTERA en blanco; y las cuatro fallando a la vez después de reconstruir 240
  tiles. El síntoma no se parece a un servidor viejo — se parece a una regresión,
  y por eso cuesta. **La prueba barata es correrlo en un puerto nuevo antes de
  creerle al fallo.** `shot-parcels` esquiva la mitad del problema resolviendo la
  URL VIVA de `gfx.js` desde el fuente de `streets.js`, y `smoke-scene-shadows`
  hace lo mismo con `daynight.js`; es el patrón a copiar cuando una herramienta
  tiene que compartir instancia con el pintor.
* **no sheet?** compare the SET of colours against `git show HEAD:<file>`. A
  mistyped hex does not survive that.
* **anything the builder reads** → `PLANAR_BBOX=… pnpm world:build` (1 min,
  cannot write `src/world2d/`) FIRST, then the full 33-min run, then
  `world_snapshot.py verify` — **byte-identical** for a pure lift, or `save` in
  the same commit for an intended change.
* **the build log is a review surface**: diff two runs. It is character-stable,
  so a `:.0f` matters.
* `pnpm test` · `pnpm inventory` · the smokes · `cd world-editor && npm test`.

**A new registry needs four things or it is not done**: the file, a validator in
the editor (`vite.config.js` — an unvalidated source can corrupt the game's
JSON), a row in `gen-inventory.mjs`, and a test module named in `pnpm test`'s
list — that list is explicit, so a new test file passes by never running.

## Toolchain

Vite + pnpm project. Node 20+; get pnpm via `corepack` (or `~/.local/bin/pnpm`).

```
pnpm install
pnpm dev            # HMR dev server (falls back off :8734 if taken)
./reboot-server.sh  # …o esto: lo relevanta y DEJA EL LOG EN EL REPO
pnpm build          # -> dist/ (static deployment artifact)
pnpm preview        # serve the production build
pnpm inventory      # regenerate inventory.json
pnpm vocabulary     # regenerate src/domain|assets/vocabulary.generated.* from the enums
pnpm test           # python unit tests (vocabulary drift gate, surfaces, editor patch)
pnpm world:build    # rebuild src/world2d/ from docs/map.osm (deterministic)
python3 tools/world_snapshot.py verify   # emitted world unchanged?
```

**EL BUILDER PUEDE ESCRIBIR EN OTRO CHECKOUT.** `CHURCHILL_GAME_ROOT` (el
editor's own variable, not a second name for one concept) redirects every path
the builder aims at the game. The boundary is **eight paths in four files** —
`config.py` (the emitted world + three shared registries), `service/npc.py`
(npcTypes), `gen_vocabulary.py` (the two published artifacts) and
`world_snapshot.py` — and `tests/test_game_root.py` pins that list, so a ninth
crossing has to be a decision rather than an oversight. Unset, everything
behaves exactly as a single checkout. See ROADMAP §6b for the split it is for.

**`./reboot-server.sh` — EL SERVIDOR, Y SU LOG DONDE SE PUEDA LEER.**

```
./reboot-server.sh            # dev en :8734
./reboot-server.sh 8736       # un servidor FRESCO en otro puerto
./reboot-server.sh --clean    # …y además borra la caché de Vite
./reboot-server.sh --stop     # baja el de ese puerto y no levanta nada
```

Tres cosas que hace y que no son cosméticas:

* **El log va a `logs/dev-<puerto>.log`, dentro del repo** (ignorado por git).
  Antes cada quien lo escondía en su propio directorio temporal, así que la
  única forma de saber por qué no arrancó era preguntarle a quien lo hubiera
  levantado. Ahora es un `tail -f` y lo lee cualquiera.
* **Mata al DUEÑO DEL PUERTO, nunca a `node` entero.** En esta máquina puede
  haber a la vez un dev en :8734, un servidor fresco en :8736 y un `vite
  preview` en :8799; llevárselos por delante es peor que el problema.
* **`--clean` es opt-in**, y por lo que ya dice la sección de arte más abajo: el
  proceso de :8734 es PERSISTENTE y borrarle la caché como parte del ciclo de
  edición cuesta un arranque en frío cada vez sin arreglar nada. Reiniciar es
  diagnóstico; borrar la caché es el último paso, nunca el primero.

Y espera a que el puerto RESPONDA en vez de dormir un rato fijo: en frío Vite
tarda más, y un `sleep` a ojo declara éxito antes de tiempo.

### Deployment

**AWS Amplify Gen 3 is the primary hosting platform.** The app is
`churchill-route` in `us-east-1` and its build settings live in `amplify.jsonc`.
`.github/workflows/deploy.yml` builds with pnpm and publishes by branch:

- `main` deploys to Amplify production at [churchill.jcampos.dev](https://churchill.jcampos.dev/).
- `development` deploys to GitHub Pages at [dev.churchill.jcampos.dev](https://dev.churchill.jcampos.dev/).

GitHub Actions assumes the production deploy role via OIDC using the
`AMPLIFY_PRODUCTION_ROLE_ARN` repository variable.

**EL MISMO FLUJO ACTUALIZA EL APK**. Después del build hace
`npx cap sync android` + `./gradlew assembleRelease`, firmado con el keystore de
los secretos `ANDROID_KEYSTORE_B64`/`ANDROID_KEYSTORE_PASS`, con
`versionCode` = número de corrida, y lo publica con el sitio en
**`/churchill.apk`**. O sea que un push a esas ramas ES una versión nueva del APK:
no hace falta armarlo a mano para probar en el teléfono. (Sin esos secretos el
paso se salta con un warning.) Ojo con `concurrency: cancel-in-progress`: un
segundo push a la misma rama cancela el despliegue anterior.

## Android APK (Capacitor)

The `android/` Gradle project is committed (generated by `npx cap add android`,
then hand-edited: `sensorLandscape` in `AndroidManifest.xml`, sticky-immersive
in `MainActivity.java`). Icons/splash regenerate from `assets/icon.png` +
`assets/splash*.png` (sources: `assets/*.svg`) via
`npx capacitor-assets generate --android`.

One-time prerequisites (macOS):

```
brew install --cask temurin@21            # JDK
brew install --cask android-commandlinetools
yes | sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
export JAVA_HOME=$(/usr/libexec/java_home -v 21)   # add to ~/.zshrc
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
```

Build loop (local — **CI ya publica el APK firmado en `/churchill.apk`** con
cada push a `main` o `development`, ver «Deployment» arriba; esto es para depurar):

```
pnpm build && npx cap sync android
cd android && ./gradlew assembleDebug
# -> android/app/build/outputs/apk/debug/app-debug.apk (adb install / share)
```

Release builds need a signing keystore (keep out of git; `*.keystore` is
ignored). In the WebView the service worker is skipped (`isNative()`, `src/app/native.js`;
guard in `src/main.jsx`) and `enterImmersive()` no-ops — the native shell
already forces landscape + immersive.

## Architecture (`src/`)

The game is an MVC-ish split. Game logic (the "model") is renderer-agnostic; the
renderer (the "view") lives behind a seam so backends can be swapped.

- `src/main.jsx` — entry: mounts `<App/>`, registers the service worker.
- `src/game/` — simulation + state (renderer-agnostic):
  - `state.js` — the shared mutable `state` singleton + world-entity arrays
    (traffic, pedestrians, gulls, boats, parked, vendors, animals) + `pushFloat`.
  - `vehicles.js`, `surfaces.js`, `boat.js` — **pure data/functions,
    browser-free** (also imported by the inventory script and by Node checks;
    keep them free of `window`/DOM).
  - `input.js` (keyboard/gamepad/touch), `spawns.js`, `delivery.js` (pickup/
    deliver loop + scoring), `physics.js` (`update(dt)`: driving, collisions,
    entity advancement), `progress.js` (localStorage unlocks/barriers),
    `modes.js` (`startArcade`/`startStage`/`startExplore` + setters).
  - `index.js` — **Game facade** + main loop; exports `Game`, mirrors it to
    `window.Game` for the dev tweaks host + console debugging.
- `src/world2d/` — **generated**, do not hand-edit: `manifest.json` + streamed
  `tiles/*.json` from `tools/build_world.py`, plus `index.js` (the `WORLD2D`/`W`
  accessor: per-tile RLE decode + streaming, `surfaceAt`, road arclength
  samplers, building spatial hash, silhouettes).
- `src/render/` — `Renderer.js` is the seam and `camera.js` is the ONE camera
  authority shared by its backends. `canvas2d.js` paints the complete shipped
  world; the transparent `pixi/` layer above would carry migrated landmark
  structures, but none are owned there, so it is **OPT-IN** (`?pixi`) since
  2026-11-21 — on by default it was an empty full-screen WebGL layer composited
  over every frame, a quarter of the frame at 2× density.
  **`closePath` IS QUADRATIC IN CHROMIUM** on a path with many subpaths: each
  call costs in proportion to the whole path. A path that is only FILLED needs
  none (`fill()` closes every subpath itself, same pixels) — that alone was 60 %
  of the render in the centro (`bodies.js → paintShadow`;
  `node tools/bench-closepath.mjs`). And a shadow painted on its own canvas and
  composited with `drawImage` costs a fixed sync per call — so **anything built
  on the rig throws its shadow with `fillRigShadow`** (`rig3d.js`, mode `"sil"`):
  every piece joins ONE path with the SAME winding (a box as the hull of its 8
  sunward corners, a stroke as capsules) and a `nonzero` fill of that is their
  union, dark once, no offscreen canvas. That took the throttled render of the
  Paseo from ~54 to 35 ms. Nothing paints a shadow on
  an offscreen canvas any more (`withLayer` is only for the ferry's see-through canopy). **Measure a
  render change with CPU throttled** (`Emulation.setCPUThrottlingRate`, 4×) and
  interleaved A/B in ONE page (`__perfFlags`): headless rasterises in software,
  so a full-screen composite that is free on a phone GPU costs here — a half-res
  warm-light layer measured WORSE and was reverted for that reason.
  **A BIG AUTHORED SET IS CULLED PIECE BY PIECE, never by its outer box**:
  `W.PUNTA` is 10 000 x 1 400 px and `drawPunta` used to paint all of it the
  moment any corner touched the view (`punta.js → seenPts/seenDisc`, each piece
  caches its `_box`). `W.CENTRO` already did this per place and per structure. **THE 2.5D IS CANVAS'S OWN
  AND IT IS STILL THE DEFAULT** — the two earlier three.js views (tags `3d-attempt-2026-08-26`,
  `3d-attempt-2026-09-29`) were retired on 2026-11-17. **The 3D that came back (2026-12-05) does not repaint
  anything: it RE-USES these painters** through the 3D sink (see «EL MUNDO EN 3D» below), for the selected 3D
  zones and as the recording camera (`?capture3d`). What gives the world volume in 2D
  is the Canvas pinhole of `c2d/depth.js`, and everything that stands up is
  built on it:
  * **`c2d/rig3d.js` — el aparejo**: points `(u, v, h)` in METRES in a thing's
    own frame, projected with `parallaxOffset` (camera) or `sunShadow` (its
    shadow — the same drawing, another mapping); oriented boxes show only the
    faces that look at the camera and shade them by the sun.
  * **`c2d/bodies.js` — the queue**: whatever stands up is ENQUEUED and painted
    after people and traffic, far to near, all shadows first.
  * **`c2d/furniture3d.js`** holds the small bodies on that rig — parada,
    banca, pole signs, **the hung traffic light** (`signs.semaforo*.gantry3d`),
    **the barricade** (`streets.barrier.view3d`), **the terminal tents**
    (`punta.yard.view3d`), the bridge's towers — with its `rigged()` helper
    (shadow layer + queued body). Every measure is METRES in the registry that
    already owns the thing, exaggerated on purpose and saying so.
  * the rest: trees (`floraTop.js`), vehicles and trains (`body3d` box
    recipes), boats (`vesselRigs.js → paintHullSides`), buoys (`estero.js`),
    the rails (`paintTileRails`, each point with its own parallax) and the
    Mata de Limón bridge, which follows `W.BRIDGE.pts` and measures its
    hanging span from the ground (`structures.js → drawBridge`).
  `src/render/camera.js` and `src/render/sun.js` are the single camera and sun
  authorities for Canvas and Pixi.
  **`c2d/shapes.js` — the shape interpreter — IMPORTS NO PART OF THE GAME, and
  `tests/test_shape_interpreter.py` keeps it that way.** It is the engine's half
  of every art catalog, and the editor loads it to preview the record it is
  editing; `gfx.js` is the BOTTOM of the renderer and would drag the world
  accessor, `state`, the day cycle, `tuning` and `materials.json` along.
  **`c2d/feriaShapes.js` is the SECOND interpreter and stays second on purpose**:
  the feria measures in FRACTIONS OF A RIDE'S RADIUS (with a `Px` suffix for
  absolutes) — a third frame — and only `disc`/`ring` share a name with the 21
  above. The other 26 are not primitives but RECIPES for a fairground stall
  (`counter`, `awning`, `facade`, `prizes`, `goods`). Merging them would move the
  pixels of 71 hand-tuned parts for nothing a player sees. What WAS closed is the
  drift: both interpreters export their verb list, and the editor's validator
  asks instead of keeping the copy of 28 names it used to hold. So the
  four helpers it needed live in `c2d/primitives.js`, which imports **nothing**
  and takes its context as an argument (`label(g, …)`); `gfx.js` re-exports them
  bound to the shared `ctx`, so all ~30 drawers still call `label(x, y, …)` and
  the nine art sheets came out identical. `paintAt` has **no default surface** —
  `opts.g || sharedCtx` let a caller silently draw on the game's canvas instead
  of its own, which is a bug shaped like nothing happening. The editor drawing
  previews with its OWN code is not the alternative: that already shipped once,
  showing a `park` as `#5ba362` while the game painted `#4f9d5b`.
- `src/ui/` — React: `App.jsx` (screen state machine), `screens/*`
  (Title, StageSelect, HUD, Pause, Results, StageBrief), `TouchControls.jsx`,
  `GameTweaks.jsx`, `tweaks/TweaksPanel.jsx` (reusable dev panel + host bridge).

The UI polls `Game.state` on a rAF tick (state is a live mutable singleton, not
React state) — don't try to make the game state flow through React.

## World pipeline

`tools/build_world.py` reads `docs/map.osm` and emits `src/world2d/` — per-tile
RLE surface slabs + `manifest.json`, loaded by `src/world2d/index.js`
(`WORLD2D`/`W`). The projection is **PLANAR**: world px = (metres − origin) ·
`PLANAR_PX_PER_M`, true-scale, with a geo→world affine in `manifest.meta.geo`.
Deterministic (no RNG) — same input → identical output, which
`tools/world_snapshot.py` enforces (`save` / `verify` / `rebuild`): every
refactor must keep every emitted file (`manifest.json` + each `tiles/*.json`;
641 today, per `tools/world_digest.json`) byte-identical, and an INTENDED world
change re-runs `save` in the same commit.

Surface grid classes (see `src/game/surfaces.js`): `0 water, 1 land (solid cuadra
interior — blocked in physics), 2 beach, 3 road, 4 paseo, 5 bridge/pier, 6 acera,
7 boulevard (calle peatonal: stone paving, transitable but slow), 8 barro (packed
earth — the dirt calles, 0.82 of asphalt), 9 gravel (lastre, 0.9), 10 malecón
(the paved sea front of the Paseo de los Turistas: transitable, 0.55 — you crawl
among people)`. The VALUES
are the wire format: append, never renumber. A new drivable class has to join
`DRIVABLE`, `STREET` and usually `CALLE` in `churchill/world/enums/surface.py` —
leaving barro out of the acera seeds silently stripped the sidewalk from 8,204
cells of cuadra frontage, and out of `CALLE` would point every "nearest street"
search past it. `CARRIAGEWAY` includes the muelle decks; `CALLE` does not,
because a deck is something you drive on, not a street to link to.

**THE CLIENT'S COPY IS GENERATED — never hand-write a class list again.**
`pnpm vocabulary` (`tools/gen_vocabulary.py`) reads `churchill/world/enums/` and
writes `src/domain/vocabulary.generated.js` for the game plus
`src/assets/vocabulary.generated.json` for the tools and the editor: `SURFACE`,
`SURFACE_CLASSES`, `SURFACE_BY_NAME`, the five `SURFACE_ROLE` sets, `ROAD_RANK`,
two `ROAD_ROLE` sets, a `FIELD_SPORT_ROLE` set, and **29** token vocabularies
(`SIGN_KIND`, `PIER_STYLE`, `LANDMARK_TYPE`, `PARCEL_USE`, `UI_SCREEN`,
`GAME_MODE`, `COIN_TYPE`, `ESTERO_ENCOUNTER`, …). Generation is ONE-WAY and the artifacts are
committed, because the game builds with Vite and must not need Python. Add the
member to the Python enum, run `pnpm vocabulary`, and `pnpm test`
(`tests/test_vocabulary.py`) is the gate: it fails on a stale artifact, on a
manifest that disagrees with the enum class for class, on an emitted value with
no renderer implementation, and on any `surfaceAt(...) === <number>` anywhere in
`src/`. A surface's PROPERTIES are a
separate thing from its identity and live in **`src/assets/surfaces.json`**: one
versioned registry, keyed by class NAME, holding the speed multiplier and the
day/night material. Five modules used to keep their own copy of that palette and
two were wrong — the Python debug renderer drew the bulevar `#d8d4c8` against
every client's `#d9d6cd`, and `world2d/viewer.js` knew 7 of the 11 classes and
painted the rest magenta. Now `surfaces.js` (`SURFACE_MUL`), `pixi/tileTexture.js`,
`world2d/viewer.js`, `debug_render.py` and the editor (`/api/surfaces`) all read
the one file, and `tests/test_world_surfaces.py` rejects any new class→colour
table anywhere in `src/` or `churchill/`.

`surfaces.js` imports it with `with { type: "json" }` — required, because
`tools/gen-inventory.mjs` loads that module under plain Node, which refuses a bare
JSON import. Same reason it stays free of DOM and `window`.

Two numbers the client used to guess and now asks the accessor for: `W.ACERA_PX`
and `W.CUAD`. There were four fallbacks for the kerb and they disagreed (12 in
the sim and the editor, 8 in both renderers), so a stale manifest would have
moved every NPC one way and drawn the sidewalk the other.

### The `churchill/` package (Python)

The builder is being split out of `tools/build_world.py` into a layered package
at the repo root, shared with the future accounts/sync/management server:

```
churchill/world/
  config.py      every tuning knob + paths  (PLANAR_PX_PER_M, ARCADE_STREET_MUL
                 + ROAD_WIDTH_M, PLANAR_FULL_BBOX — a smaller PLANAR_BBOX gives
                 a fast smoke build — CUAD, ACERA_CELLS, BUILDING_SCALE)
  content.py     the hand-authored map: DISTRICT_DEFS, LANDMARK_DEFS,
                 CUSTOMER_DEFS, STAGES, RAILWAY_DEF, probes  (geo anchors —
                 the build FAILS listing unresolved POIs)
  logging.py     log(tag, msg) / warn / die — the build log is the review
                 surface, so keep a stage's lines factual and countable
  dto/           PYDANTIC v2 models = the emitted JSON's schema (Manifest, Tile,
                 Parcel, Landmark, Stage…). They VALIDATE the emit; they do not
                 serialize it (key order is historical and varies per producer).
                 The same models a FastAPI controller will return.
  enums/         the world's VOCABULARY and the lowest layer: Surface (IntEnum,
                 the bytes in the RLE) + ParcelUse/GreenType/LandmarkType/
                 PathSurface/Weather/RoadClass. The value IS the wire format;
                 each enum names the client file that must agree with it
  context.py     WorldDims (computed, frozen) + WorldContext — the state stages
                 hand each other. Collections are MUTATED IN PLACE, never
                 rebound, or a service holding one stops seeing new entries
  util/          pure functions: geometry.py (incl. principal_axis, whose
                 docstring names its two failure modes) and raster.py (Raster:
                 buffer + dims + fill_poly/stamp_polyline/flood/erode)
  repository/    the ONLY code that touches storage — Protocols in base.py,
                 osm_file.py (in), world_json.py + debug_render.py (out)
  service/       domain ops, each taking what it needs rather than reaching for
                 globals: street (StreetIndex — read its docstring before
                 picking a method), block, field (estadios + parcels + the OSM
                 sites), building,
                 surface (the stamping ORDER matters), network (the gate),
                 placement (why a POI has to be nudged at all), osm, decoration,
                 projection, signs (street furniture + seating the paradas),
                 kerb (the esquinas — read WHY the renderer cannot find them),
                 railway (named-street alignment + build-audited envelopes)
  pipeline/      the stages: extract_world -> … -> verify -> write_world
```

Nothing imports the layer above it. **`tools/build_world.py` is 19 lines** — a
sys.path shim and a call to `churchill.world.pipeline.runner.main`, which reads
as the ordered list of stages it is:

```
extract_world -> rasterise_surface -> resolve_districts -> place_pois
  -> place_kiosks_and_blocks -> seat_town_kiosks -> place_structures
  -> decorate -> verify -> write_world
```

Stages pass results explicitly rather than sharing a scope; where a value is
handed along by name it is because two stages genuinely share it. Two ordering
facts are load-bearing: `acera_fringe` runs before anything that must stay
un-ringed (that is why a whole-cuadra pitch reads as one open surface), and
`decorate` runs last because it reads the FINISHED surface to decide where a
tree may stand.

The other tools are consumers of the same layers: `tools/gen_lotes.py` reads
through `JsonWorldRepository` and emits validated `Lote` models,
`tools/gen-inventory.mjs` reads the manifest + tiles.

**Every step of that refactor must keep the world byte-identical** — verify with
`python3 tools/world_snapshot.py rebuild`, and diff the build log too (it is
character-stable, so a diff of two runs catches a behaviour change the digest
might not).

The **corridor-unroll projection was deleted** (2026-07-25) along with
`src/world/`: the spine, the x-warp, the hand-placed junction gores/islands and
the `data.js` emitter. If you find a doc or comment describing arclength-along-a-
spine coordinates, it predates that.

**EL MONTE: a wood is an AREA and a MIX, never a list of trees.**
`detect_blocks` cannot tell a manzana from the hinterland except by size, and 55
cuadras over 32 ha hold **95 % of all cuadra ground** (the largest is 270 M px²).
Those are countryside, so `service/woods.py` marks them `cuadra.wood = "seco" |
"monte" | "altura"` and the renderer plants them — `paintWoods` in
`c2d/flora.js`. It CANNOT be emitted trees: that ground wants 300 000–950 000 of
them and the whole world is 16.7 MB. The scatter is a global lattice walked over
the VISIBLE RECTANGLE only, so a 270 M px² forest costs the same ~60 candidates
per frame as a small one, and the position hash keeps every tree still.
Containment is `surfaceAt(x,y) === SURFACE.LAND`, one tile lookup, which is both
cheaper and more correct than a 6 392-vertex point-in-polygon: it already
excludes the roads, the sand and the aceras. Which forest is decided by measured
distance to real water — `manifest.hills` is a painted backdrop band, not
elevation, so it cannot answer "is this highland".

**The species are DATA, the forms are CODE** (`src/assets/flora.json`). A row
says palette, crown radius, trunk height and which `form` draws it; the four
forms (`broadleaf`, `conifer`, `column`, `bare`) are geometry and stay in
`flora.js`. Adding a tree is a row plus a mix that names it. Two things learned
drawing them: overlapping tiers in the SAME shade have no internal edges, so a
conifer whose lower tiers share a colour reads as one ball with a bobble on top;
and a column needs many steps barely narrowing, or it is a snowman.
`tests/test_flora.py` checks every species names a form the renderer implements,
every mix names species that exist, and that the builder only assigns mixes the
registry has.

## World structures — recipes (reusable patterns)

**Place a structure on a named street-grid cuadra** (how the two estadios are
positioned — `place_stadium` in `build_world.py`): OSM roads carry their raw
`name` ("Calle 8", "Avenida Centenario") and a flat world-px `pts` list. To
resolve a block from bounding streets, average a named street's samples NEAR an
anchor: a *calle* → mean `pts[0::2]` (x), an *avenida* → mean `pts[1::2]` (y)
(`_street_vals`). Pass a **list of candidate names** per edge — odd calles are
often unnamed (fall back to the flanking even calle) and the central avenue is
"Avenida Centenario", not "Avenida 0". Always `print` the resolved rect + the
nearby-street diagnostic and eyeball the build log; if a name won't resolve,
ask the user for a geo (`ll`) anchor.

**Make a whole cuadra drivable and draw it as its cuad polygon** (stadiums):
1. Resolve/clip: `_clip_roads_rect` removes road polylines crossing the rect so
   interior cross-streets vanish (two cuadras merge cleanly).
2. `occ.add(...)` every cuad cell → no synth/OSM buildings land there.
3. Stamp the interior `CLS_ROAD` with `_stamp_px` → drivable. `acera_fringe`
   ran EARLIER, so nothing re-rings it with sidewalks (that's the "no aceras").
   **INSET the rect < a street half-width (~18px)** so the pitch overlaps the
   bounding streets' asphalt and stays reachable — a bigger inset fences it off
   behind the acera ring. INSET must still be > 0 so bounding centerlines
   aren't clipped.
4. Emit `lm["footprint"]` (flat cuad-aligned polygon) for the renderer's clip,
   plus a `greens` entry `{"pts":…, "type":"stadium"}` for the grass fill, plus
   a bbox into `manifest["stadiums"]` (array → `W.STADIUMS`).

**Green cuadras (parks / plaza / pool / stadium)**: emitted as ONE outline
polygon per block in `manifest.greens` (`_green_poly` →
`_block_raster_cells` + `_outline_poly`). `outline_polys` first traces the exact
cell boundary, then straightens one-cell stair runs into their direct diagonal;
the cells remain authoritative for collision and ownership. It is painted in
`drawLandBase` (first ground paint, global — no sand flash while tiles stream).
Colour + dilation by type in `canvas2d.js` `GREEN_COLORS` / `drawGreenPoly`:
parks dilate 28px (tuck under the acera band); `pool`/`stadium` use `m=0`. To
suppress a block's buildings, set `blocks[bi]["green"]=True` (excluded from
`synth_buildings`).

**Coins + NPCs inside a drivable area**: coins (`maintainArcadeCoins`) spawn on
any class-3/5 cell near the camera, so a `CLS_ROAD` pitch gets them for free in
every mode.

**Aceras are DIRECTIONAL — a ring only where there is a street.** An open field
(estadio, plaza) is two polygons: the *outline*, the whole cuadra stamped
`CLS_ROAD` so the car drives straight in, and the *footprint*, the drawn pitch =
outline eroded by `ACERA_CELLS`. `_erode_cells(cells, depth, facing)` seeds its
distance transform ONLY from boundary cells whose outside neighbour is in
`STREET_CLASSES`, so the pitch pulls back from the asphalt (its white lines stop
at the kerb) and still runs edge to edge everywhere else: Las Playitas out into
the sand on its north, the Carmen plaza flush against the parroquia on its west.
For a parcel the erosion is the BLOCK's (`inner`), so `aceras: True` means
"respect the cuadra's ring" and an internal split line is never eroded; the
drivable stamp always uses the part's UN-eroded cells, so the ring is asphalt you
can drive on, not a wall around the field. `aceras: False` opts out entirely.

**A CUADRA'S ANGLE COMES FROM ITS BOUNDING STREETS — never from a fit.** The
cuadrícula is not square to the screen and is not even square to itself (by El
Carmen the avenidas run at -5.4° and the calles at 82.3°, 3.5° out of square).
`place_parcels` reads `_street_dir(names, ref, "x"|"y")` — the direction of a
named avenida (east) / calle (south) near the block — and cuts **columns with
lines parallel to the CALLES and rows with lines parallel to the AVENIDAS** (each
cell projected on the *normal of the other family*, an affine frame that fits a
parallelogram block). Two ways a principal-axis fit gets this WRONG, both seen on
the Carmen block:
- **degenerate on a square-ish block** — `sxx ≈ syy` makes `0.5·atan2(2sxy,
  sxx−syy)` snap to ±45°, i.e. the CONTRARY diagonal to the manzana;
- **orthogonal by construction** — it can never express the real grid's skew.
`_cell_frame` survives only as the centre + a fallback axis (and `pitchFrame`'s
old vertex fit is worse still: parcel/pitch polys are raster-TRACED, so their
vertices are 4px staircase steps — fitting Plaza El Carmen's gives -67°).
Each parcel therefore emits its block angle as `ang` (radians) into
`manifest.parcels`, and everything the renderer draws ON it turns by that angle:
`fieldFrame(S, ang)` → `paintField` (grass, mow stripes, fútbol markings — shared
with the whole-cuadra estadios), `drawChurch(x, y, s, ang)`, the garden's tree
scatter, the sponsor plate. Anything new drawn on a parcel must use `P.ang`; a
`strokeRect` off `P.x0..P.x1` puts a square pitch on a slanted block.

**A parcel straight from OSM** (`extract_sites` + `FieldService.place_osm_sites`
— 380 of the world's 403 parcels). A closed OSM area tagged as a park, cancha,
escuela, jardín de niños, campus or iglesia is the GROUND a place occupies, and
becomes a parcel on the cuadra under it. The parts that are load-bearing:
- **Keep only `CLS_LAND`/`CLS_ACERA` under the outline.** Testing the SURFACE is
  what keeps a parcel out of the roadway and lets it follow a diagonal avenida
  exactly — the same move `_reclaim` makes, from the other side. A site that
  fails `SITE_MIN_KEPT` is a ribbon along a street, not a place: log it and skip.
- **Ground already handed out is measured CELL BY CELL** (`claimed_cells`), not
  by CUAD: at 20 px two sites either side of the same calle share a cell.
- **THE PARCEL IS A RECTANGLE THAT CANNOT CROSS A STREET.** The mapper's
  outline is regularised with the percentile `fit_block_rect` (2% off each end,
  so one driveway arm cannot stretch the whole site). ACERA is valid parcel
  frontage and keeps that established fit. If the rectangle covers ROAD, PASEO,
  BRIDGE or BOULEVARD, `fit_inscribed_rect` replaces it with the largest
  rectangle in this site's own sidewalk-eroded LAND mask. A bounding
  rectangle is not containment: on a skewed site it can bridge an intervening
  street — Parque Mora y Cañas grew from its ~84 px cuadra width to 162 px and
  covered 540 ROAD cells that way. The inscribed fallback is rechecked at
  raster-cell centres before `rect_poly` emits it; already-safe sites keep their
  established percentile geometry.
- **The acera ring is GRADED only when a small site cannot afford it**
  (`ACERA_CELLS` → 1 → 0); buildings and open fields start at the same depth.
  A hard-surface-spilling rect is INSCRIBED in strict LAND from what the erosion
  left; an ACERA-only fit keeps the frontage the site already owns. Judge the
  depth by whether what survives is still a PLOT (`SITE_MIN_SIDE`), never by how
  much AREA it kept.
- **Emit `hw`/`hh`** (half-extents along `ang`). Everything drawn on a parcel
  used to size itself off the axis-aligned bbox, which on a turned parcel is
  bigger than the parcel — so the art spilled over its own kerb. `parcelFrame`
  in `src/render/c2d/gfx.js` is the one place that reads them.
- **`ang` comes from `StreetIndex.angle_at`** — the nearest centreline, folded
  into the avenida family (-45°, 45°]. Its `reach` is measured from the parcel's
  CENTRE, so it must clear half a manzana plus the street (12·CUAD; at 3·CUAD a
  third of the sites fell back to 0.0 and drew square to the screen).
- **`green: False` unless the site owns ≥60% of its cuadra.** The block-green
  flag kills the WHOLE manzana's synth buildings; `occ` already keeps them off
  the parcel's own cells, which is all a small cancha needs.
- A `worship`/`school`/`kinder`/`campus` parcel DRAWS the building, so its OSM
  footprints are cleared (named footprints bypass `occ`), and its duplicate POI
  dot is dropped — but a park keeps its dot, since parks carry no name pill.
- `SITE_DECOR[parcel_id]["trace"]` is the narrow exception for a place whose
  identity is the angled cuadra contour rather than a rectangular lot. It keeps
  the largest source-supported ground component, applies the normal directional
  acera erosion, and emits `outline_poly`; Parque Mora y Cañas uses it so its
  west corner and diagonal north edge survive without restoring the old
  hard-surface spill.

**Lay a whole cuadra out by hand** (`content/world/blocks.json`). Every
hand-authored manzana lives there — the civic superblock, El Carmen, the two
estadios/plazas, the Parque Marino's partitioned cuadra and the Balneario — and
**each one NAMES its strategy** (`BlockLayout`: `bands`, `streets-quad`,
`footprint-lots`, `water-inlet`). The JSON chooses and parameterises; the engine
implements. A `layout` nobody implements does not raise: the manzana simply
stops existing, which is exactly how the civic centre was lost once.
Two things have already happened to a manzana by the time `place_parcels` runs,
and both make `cuadra_cells` return garbage — it looks for LAND/ACERA, and the
block may be neither:
- `stamp_pad` carved a 6-cuadrícula `CLS_ROAD` apron under every kiosk and
  customer. ONE customer seated on the block cuts it in half, and the trace then
  returns the largest surviving fragment (an L of sidewalk → 8x16 px parts);
- `detect_blocks` paved the cuadra to `CLS_ACERA` as a *sliver* if it fits no
  6x6 square of buildable cells. A short, wide manzana qualifies.

`"reclaim": True` fixes both: every cell in the rect that **no road centreline
paints** (`StreetIndex.on_street`, which reads the ROAD LIST, not the raster)
goes back to `CLS_LAND`. Use the road list, never an inset rect — the rect runs
centreline to centreline and a diagonal avenida cuts across any margin you pick.
`"clear_buildings": True` then drops the OSM footprints on the claimed cuad
cells: NAMED buildings are kept at their real outline unconditionally, so
without it the capilla and the curia stand in the middle of the new park.
A part may also carry `"lm": "<id>"` (re-anchor that landmark to the parcel
centre), `"river"/"statue"/"bus"` (civic furniture the renderer draws — the
world says only which parcel has one), and `"use": "boulevard"`, which stamps
`Surface.BOULEVARD` (7): transitable but slow, painted as stone by `paintStone`.

**Organic stadium (four emitted graderías + corner mouths)**: `place_stadium`
builds each estadio as a `quad` that follows the street grid — a diagonal block
resolves its left/right edges from the two calles' *lines* (`_street_line` =
principal-axis fit) intersected with the south avenue (`_iline`), extended
north; an axis block uses `_street_vals`. The pitch remains the inset polygon,
but every authored `stands.side`/`stands.sides` is emitted as its own 12 px-deep
quadrilateral. Those exact quads drive both art and collision: only their bands
are blocked, while four corner mouths remain drivable. `drawStadium(lm)` paints
the emitted quads and derives their northward solar offsets from
`sunShadow(heightM)`; do not restore the former inward fixed three-pixel stroke.
Interior cross-streets are clipped by `_clip_roads_poly`.

**UN EDIFICIO SE PINTA POR LO QUE ES, Y LA LLAVE NO ES `building`.**
`src/assets/building-styles.json`, resuelto en `c2d/buildingStyle.js`. Cada
huella con nombre recibía `BLDG_PALETTE[rng()]` — estable por su id y sin
ninguna relación con el lugar, así que un hotel, una iglesia, una soda y una
bodega salían del mismo bombo. Lo que lo hace posible ya estaba emitido y no lo
usaba nadie: **`cat`**, en 487 edificios del mundo publicado.

La trampa está en cuál etiqueta responde. `building` NO: de las 635 huellas con
nombre de esta ventana, **571 dicen `building=yes`** — no es una categoría, es
la ausencia de una, y la prueba y el validador del editor la rechazan por su
nombre. La categoría real vive en `amenity`/`shop`/`tourism`/`office`, que es lo
que `poi_category` ya resuelve: 80 restaurantes, 71 templos, 28 pulperías, 22
oficinas de gobierno, 18 hoteles. Hoy 366 de 487 (75 %) tienen estilo.

Se resuelve en el **CLIENTE**, no en el build, y eso es la mitad del punto:
`cat` ya viaja en el mundo emitido, así que reteñir el puerto entero cuesta una
recarga y no 33 minutos. El `color` emitido sigue siendo el respaldo, de modo
que un edificio sin categoría se ve exactamente igual que antes — que es lo que
hace la migración demostrable edificio por edificio. Un estilo para una
categoría que el mundo nunca emite es deriva y `tests/test_building_styles.py`
lo falla: ya cobró tres (`amenity=school`, `building=industrial`,
`building=warehouse`).

**UN PUESTO SE PARECE A LO QUE VENDE.** `propFor` (c2d/landmarks.js) prueba
**id → `tipo:producto` → tipo**, y la escalera está exportada como
`landmarkProp` para que una hoja de arte o el inspector del editor resuelva
IGUAL que el juego — escribirse una propia es la deriva que ya se cerró cuando
el editor pintaba un `park` de otro verde. Los 17 kioscos son puntos de recogida
de cinco comidas y los diecisiete se dibujaban como el de churchill, con esa
palabra en el rótulo. Un producto sin arte propio cae al puesto genérico a
propósito: agregar una comida no obliga a dibujarla el mismo día. `pnpm
shot:kiosks` es su hoja, y **falla si dos productos resuelven al MISMO arte** —
el fallo callado de una escalera con niveles, que se ve idéntico a que el arte
no exista.

**UN SITIO PUEDE DECLARAR SU TAMAÑO REAL EN METROS** (`"sizeM": [w, h]` en
`site-decor.json`). El contorno del mapeador es a veces un BOCETO: la cancha del
Paseo viene como 91x31 px (36 x 12 m) cuando una cancha multiuso tiene el doble
de fondo, y `rect` no podía arreglarlo porque sólo recorta FRACCIONES de lo
dibujado. Crece hacia su tamaño y nunca sobre calzada — se prueban tamaños
decrecientes y se queda con el primero que no pisa duro. **Y la prueba de
invasión lee `shore`**: `MALECON` está en `HARD_STREET_CLASSES` (es calzada
lenta), así que a un sitio que ESTÁ sobre el malecón se le contaba su propio
suelo como pisada y no cabía ni al 60 % de sí mismo. Lo que es suelo declarado
de un sitio no es invasión.

**LO QUE UNA ETAPA AJUSTA, EL REGISTRO LO PONE POR DEFECTO.** Las bandadas de
gaviotas se leían `state.stage?.hazards?.gullFlocks || 0`, y **Recorrer no tiene
etapa**: en el mundo abierto, que es donde más se anda, no salía ni una. El piso
vive en `simulation.json` y la etapa manda SOBRE él con `??` y no con `||`, de
modo que una etapa que pide 0 sigue siendo una decisión y no una omisión.

**LA TRAVESÍA DEL ESTERO: the lane is MEASURED, and the hull has its own model.**
Two separate things were wrong and each one is worth not re-introducing.

*The course.* `water_route` (`service/lancha.py`) was a plain BFS **shortest**
path, which hugs every inside corner: measured on the line it emitted, the
corridor is under 240 px wide for 68 % of the crossing, drops to 80 px off el
Centro, and at four sample points the perpendicular water on one side was ZERO —
the centreline was ON the mangrove. Against that, `crossing.js` marked a channel
of one constant half-width (105 px), so **82 of 170 buoys stood on dry land** and
16 of 22 gates had a mark ashore. It is now a **clearance-biased Dijkstra** over a
bounded distance transform (`_clearance`, `CLEARANCE_WEIGHT`, penalty SQUARED so
a wide reach still takes the short way), and the build **emits the measured
course** (`Ferry.channel`: `pitch`, `hw`, `off`). Everything that places
something in the estero goes through `laneAt(ch, s)`, never a constant.
`_navigable`'s old "…or any 4-neighbour is water" is exactly the licence that let
the line sit on the bank; it now asks for real clearance.

**THE ESTUARY IS OPENED EARLY; THERE IS NO LATE DREDGE.** `open_estuary` runs in
`rasterise_surface` after mapped water and before `trace_land_contours`, turning
shore-connected `CLS_LAND` inside `estero_band` into the basin the player will
actually sail. It keeps a mangrove rim derived from `MANGROVE_R_MAX`, preserves
detached islets, and protects the road+future-acera corridor, OSM sites/parcels,
authored POI aprons and the lancha landings through `estuary_claim_mask`. That
ordering is load-bearing: the traced land silhouette, the route and the channel
soundings all read the SAME finished coast. Do not restore `dredge_channel`,
`DREDGE_HW`, or a compensating contour overlay in `ctx.waters`; those were the
late-stage workaround this opening replaced.

*The hull.* `src/game/boat.js` owns it. Before, the boat existed only as nine
`afloat ? … : …` subtractions scattered through `physics.js`, and two of them
made a genuine DEADLOCK: `pivot` was hard-zeroed where a car gets `+1.5×turn`
below 60 px/s, then what was left was multiplied by `0.25 + 0.75·spdFac`, so
stopped she had a QUARTER of a turn rate already lower than any car's — and the
touch model's `0.35 + 0.65·cos(e)` starved the throttle to 0.35 exactly when the
finger was behind the beam. No speed → no turn → no way to get speed. She now
always answers the helm (floor 0.62, plus prop wash under power), always makes
way (`idleThrust`), planes above `planeAt`, drifts on the brake, and gets a
bank-repulsion ring plus a glancing deflection. **Land stays a wall** — the
surface classes are append-only, so a class added later must be a wall to a hull
by default; forgiveness comes from the cushion, not from softening `isWall`.

*And the tide stopped narrowing the lane.* `navigableFraction` returned
`0.72 + 0.28·level` and drove the drawn band while **physics never read it**, so
on the pleamar and aguacero attempts — which start near high water and fall for
the whole run — the channel visibly closed in on the player from the first second
to the last, unanswerable because it was not real. Deleted. The tide keeps the
job it can do: `bancoExposed`.

**NPC types (`kind` field, extensible)**: peds carry a `kind` and one of several
advancers (branch in `physics.js`): rail-bound city walkers (`pe.road`,
`advancePed`); **surface crowds** (`playero` on the sand, `paseante` on the
malecón/bulevar) which carry `pe.cls` from `npcSurfaceClasses(kind)` and fall
through to the generic `advanceOnSurface` — so where a type may stand is REGISTRY
data and they appear on every playa in the world, not only the Paseo's; the
`jugador` of a beach **mejenga** (`pe.game`, `advanceBeachPlayer`), whose game is
one entity in `beachGames` carrying its own ball; stadium **fans**
(`kind:"fan"`, `pe.field`, `advanceFieldPed`)
wandering the pitch, CONTAINED well inside the footprint; balneario **swimmers**
(`kind:"swimmer"`, `pe.swim`, `advanceSwimmer`) bouncing inside `W.BALNEARIO`;
and bus **passengers** (`kind:"passenger"`, `pe.bus`,
`advancePassenger`), which are the one TEMPORARY kind — `joinTheSidewalk` drops
BOTH the flag and the `kind` when an alighting one reaches the acera, so a person
who got off a bus simply IS a person walking, drawn like one. All drawn by
`drawPed` (branches on `kind`); a new NPC type that skips `kind` silently
inherits the default walker.

**Buses that stop** (`src/game/buses.js`). A bus stays in `traffic` — same
vehicle, same road network, same collision — and all this module adds is what
happens at the kerb: brake, dwell, alight, board. Two things are load-bearing:
- **The paradas come from the world, already seated.** `seat_bus_stops`
  (`service/signs.py`) snaps each of the 87 OSM `bus_stop` nodes to its nearest
  carriageway and pushes it onto the acera with the road's angle and side, so
  the caseta can be drawn in the STREET's frame and the bus has a kerb to pull
  into. A stop drawn where the surveyor stood is often in the roadway.
- **How many buses run is a FLOOR, not a probability.** At the old 9 % roll on
  main-road spawns the paradas went unvisited for minutes at a time.

**La feria del malecón y su tarima** (`ATTRACTION_DEFS` in `content.py`,
`service/attraction.py`, `src/render/c2d/attractions.js`). Rides are geo-anchored
like every other POI and snapped onto whatever promenade the build produced, and
they are **drawn, never stamped**: the fairground itself is the drivable deck,
and the two Paseo kiosks are served from their nearby-street spawn, so a 40 px
carrusel stamped blocking would take usable space off the platform. The DJ is seated on the FRONTAGE of the real
OSM building he plays outside (`host: "La Takería"`), not on a coordinate. His
sound is a fourth continuous voice in `src/game/audio.js` beside
`fountain`/`pool`/`waves` — and **distance is a FILTER, not a fader**:
`sfx.dj(level)` opens the lowpass from 260 Hz to ~4 kHz as well as the gain, so
from down the Paseo you get the kick and only at the booth the whole set.

**LAS SEÑALES DE COSTA RICA SALEN DE LO QUE OSM SABE DE LA CALLE** (`service/signs.py`,
`finish.settle_altos`, pintor `furniture3d.js → drawPlateSign3d`). OSM no trae ni un `highway=stop`,
así que el ALTO se DERIVA (calle menor que sale a una mayor); lo que sí trae cada vía —`maxspeed`
(213) y `oneway` (236), que ahora viajan en la calle del tile— da VELOCIDAD MÁXIMA por sentido, UNA
VÍA en la punta de entrada y NO HAY PASO en la de salida, y cada parada sentada lleva PARADA DE
AUTOBUSES adelante y NO ESTACIONAR atrás. Tres cosas costaron una ronda cada una:

* **el ALTO va en el CUADRO DE ACERA de la esquina, y lo decide la GEOMETRÍA, como a una lámpara**
  (`streetlights.py`: eje + media calzada + media acera). `derive_altos` lo sienta donde se cruzan dos
  rectas —paralela a la calle que se cruza a su media calzada + media acera, paralela a la propia a lo
  mismo— y el ráster sólo CONFIRMA en `settle_altos`. Tres versiones antes lo resolvían de otro modo
  y las tres se leían «lejos de la esquina»: los rellenos fijos (una acera entera atrás: la esquina
  de las FACHADAS), y caminar el ráster hasta el bordillo (la PUNTA, con la placa echada colgando
  sobre la calle). **En un cruce oblicuo el paso lateral también se acerca a la calle que se cruza**
  (`side·(r·n)`); sin ese término el poste caía en su calzada, y hay una prueba a 60°. La ZEBRA es el
  mismo punto corrido de vuelta al eje de la calle que para, si hay escuela, iglesia, parque, plaza o
  mercado a menos de 120 m;
* **`pnpm preview:signs` — LAS SEÑALES SIN RECONSTRUIR.** `tools/preview_signs.py` corre la cadena DE
  VERDAD (`build_signs` → `settle_altos` → `clear_the_roadway`) sobre el mundo ya emitido: las calles
  del OSM con la proyección del builder, la superficie de los tiles. 20 s contra 53 min.
  `tools/shot-signs-preview.mjs` las pone en `W.SIGNS` y saca ANTES/DESPUÉS de las mismas esquinas
  (`SIGNS_ZOOM=2` para acercar; `x,y` para elegirlas); `pnpm world:signs` escribe `manifest.signs` y
  va `world_snapshot.py save` en el commit. **Su primera línea es la prueba**: con el código del
  último build sale idéntico salvo 4 de 1 410, todos en La Punta y el Muelle de Cruceros, que
  `world:punta` reestampa DESPUÉS del build. Y devuelve a la cuenta de zebras el Parque y la
  Catedral, que `world:centro` saca de `parcels` después de que el build los vio;
* **la placa mira al conductor que llega, y vista desde ARRIBA la señal entera se echa `tiltDeg` (30°) desde su pie** (con la cámara abajo se para derecha: `signFoot`),
  palo y placa como una pieza: echando sólo la placa, una de 3 m tapaba desde arriba el palo de 2 m
  parado bajo su centro y la señal flotaba. El punto emitido es donde se VE la placa; el pie va
  detrás, en la acera propia, y el palo sale de ahí. **La palabra NO se endereza hacia el jugador**:
  lee hacia el CONDUCTOR, como un mapa visto desde arriba, así que en la esquina de abajo el ALTO
  sale de cabeza en pantalla y eso es lo correcto. De qué lado se ve se decide con la normal ECHADA
  (la de verdad): desde bien atrás, espalda gris. La UNA VÍA (`keepX`) es de dos caras y sólo su
  palabra se des-espeja vista desde atrás;
* **la VELOCIDAD, la UNA VÍA y la NO HAY PASO se miden PASADA la calle que cruza** (`derive_road_signs →
  past_the_crossing`), no desde la punta del eje: en una avenida de 81 px la punta del eje de la calle que
  llega es el medio de la avenida, y la NO HAY PASO de Calle 4 quedaba parada en el cordón;
* **una zebra de OSM es un nodo SOBRE la vía**: se emitía con `ang` 0 y se pintaba a escuadra con la
  pantalla. Se asienta en el eje con el rumbo y el medio ancho (`hw`) de su calle, y `drawZebra` la
  tiende de bordillo a bordillo. `pnpm test` → `tests/test_signs.py`.

**A word on emitted point features**: `signs` stay global because there are only
~470 and the bus logic wants to index them once. Cuadra corners are not emitted
as separate features: the square raster and source polygons are the geometry.

**A crowd on a cancha** (`maintainStadiumPeds` + `advanceFieldPed` in
`spawns.js`). **WHO stands on a given field is authored** — `crowd` on its block
in `content/world/blocks.json`, a list of `npcTypes.json` ids with an optional
count; `[]` means nobody, absent means the default `fan`. It used to have
`"fan"` written into it four times, so every pitch in the world got the same
crowd and there was no way to take it off one — while `supporter` and `mascot`
sat in the registry hosting `parcel:stadium`/`parcel:plaza` and were **never
spawned**. A type's ID is not its ART, either: `npcArt()` resolves that through
the registry, and reading `kind` as the art is why a `supporter` came out drawn
as an ordinary commuter. Every field with a footprint holds a wandering crowd, and the coin rain is a CLOCK: park on a pitch and the fans throw a
silver burst, once per `ACOIN_RAIN_COOLDOWN`. A match sim with players and a
ball lived here for a day and was reverted — it is in the history if it is ever
wanted again. Two things the crowd has to get right:
- **HOW MANY is a function of the field, not a constant.** A cancha de barrio is
  60 px across and Lito Pérez 210; twelve people is a scrum on the first and
  nothing on the second. `crowdSize` gives one person per `FAN_GAP` box of area.
- **SPACING IS ENFORCED TWICE**, and once is not enough. `fieldPoint` rejects a
  spawn within `FAN_GAP` of a neighbour (falling back to a smaller gap, then
  none, so a tiny pitch still gets somebody), and `advanceFieldPed` shoves
  overlapping pairs apart every frame — they are random walks on one pitch, so
  however well they are placed they will meet.


**THE TWO PASEOS ARE ONE WATERFRONT.** Paseo de los Turistas runs the spit from
the faro to x≈19099; **Paseo León Cortés Castro picks up at that exact point and
carries on east past the Muelle de Cruceros to the Parque Marino**, and both
face the PACIFIC. (Comments in this repo claimed León Cortés was the estero
side. It is not — the estuary is the spit's other shore.) `PASEO_NAMES` is the
pair, and anything about the sea front should use it, not `PASEO_TURISTAS`.

**The coast is 20 m wider than the real one, on purpose** (`reclaim_shore`,
`SHORE_RECLAIM_M`). The real playa is 15–40 m and the camera frames twenty
cuadrículas, so at true scale the beach is a stripe you cross rather than a
place. It is the exact inverse of `beach_fringe` and reuses the same estuary
mask (the estero is mangrove to the waterline and gains nothing). Two bounds,
both learned by leaving them out: it is confined to the **corridor** around the
paseos — run world-wide it doubled the world's sand, doubled the beach palms
and stranded 300k drivable cells — and each candidate casts a **ray** in the
growth direction, so it can never close a channel narrower than twice the depth.
`trace_land_contours` must run AFTER it, or the drawn silhouette keeps the
drowned coast.

**The malecón** (`churchill/world/service/malecon.py`, stamped in
`place_kiosks_and_blocks` after `acera_fringe` and before the faro esplanade).
The ground between the paseos and the playa is `Surface.MALECON`.
Rules, each one measured on this coast:
- **the width is METRES** (`MALECON_BAND_M`) — every px constant here broke at
  the 1.6 → 2.0 rescale;
- **the sand has a veto**: per cross-section the take is capped so
  `MALECON_MIN_SAND_PX` of playa survives seaward, and where nothing is left
  worth paving there is simply no malecón;
- **the BAND converts `CLS_BEACH` only**, which is what lets it follow the real
  wandering line without one hand-placed vertex — and what makes the OSM sites
  already on the front (Parque El Planché, the canchas) survive: their cells are
  reserved, so the paving goes AROUND them;
- **…but the band has to REACH THE KERB, so the link crosses solar and acera**
  (`KERB_LINK_CLASSES`, capped by `MALECON_KERB_LINK_M`, never a carriageway).
  Measured over the 1 589 sea-front cross-sections the kerb-to-sand gap is a
  median of 94 px and p99 150; at the old 30 m shoulder only **7 %** of them
  could even SEE the sand, which is why the sea front shipped as 7 disjoint
  bands with a 636 px hole along the whole Muelle de Cruceros frontage. It
  crosses the ACERA on purpose: `CLS_ACERA` is a wall in the collider, so a
  sidewalk left between asphalt and promenade is a fence, and 4 of those 7
  bands touched neither carriageway nor acera — 6 746 cells you could see, not
  reach, and not leave;
- **`_sand_run` walks PAST an inland sand pocket** instead of writing the
  cross-section off. At 30 m the first sand was always the playa; at 70 m it
  often is not;
- **the closing pass closes SEAMS, not just pinholes.** The rays are
  perpendicular to a centreline that bends, so neighbouring rays disagree about
  where the sand starts and leave one- to three-cell stripes between band and
  link. A stripe has promenade on TWO sides, so a "3 of 4 neighbours" pinhole
  rule cannot see it — it shipped 95 rings and 752 outline points on one band,
  and the renderer's even-odd fill drew every hole as a wedge of bare sand.
  Fill on three neighbours OR on two OPPOSITE ones, and iterate;
- **a patch under `MALECON_MIN_PATCH_CELLS` goes back to the sand**, not merely
  out of the emit — a class-10 cell nobody draws is a hole in the beach.
It emits `manifest.malecon` (outline rings + the Paseo's `ang`), painted by
`src/render/c2d/malecon.js` between the land base and the roads so the acera
band and the asphalt still cover anything that reached the kerb.

**The faro's plazoleta is closed to its kerb, not grown to a radius.** The
yellow line the player saw between the grey plaza and the loop road was never
sand and never a matter of `FARO_ESP_R_M`: it is `CLS_LAND` — 52 px at
y 15 340, 60 px at y 15 560 — drawn in the land tan `#cfb27a`, which against
the plaza's `#cbc6ba` and the acera's `#b8b6b0` reads as a stripe down the
middle of one place. The flood follows SAND, so it could never take that
ground, and the old pocket pass could not either (its scan was a `± Rc` box and
it vetoed anything touching the sea). After the flood the esplanade now absorbs
land and beach OUTWARD until the sidewalk, the roadway or the water stops it —
the loop road is a closed ring around La Punta, so it terminates ON the kerb by
construction — bounded by `FARO_ESP_KERB_LINK_M` and still by
`FARO_ESP_MAX_CELLS`. Same move as the malecón's kerb link, other side of the
spit.

**The drawn sand IS the sand.** `beaches` used to ship the raw OSM
`natural=beach` outlines while the raster's sand is those plus nine rings of
`beach_fringe` — so 8.5 % of the beach cells were painted with the land tan and
the seam read as a straight line down the playa. `service.surface.sand_outlines`
traces the FINISHED raster instead (run last, after the malecón, the esplanade,
the pads and the bajadas take their cells).

**Y LA SILUETA DE LA TIERRA SE PUEDE PERDER EN SILENCIO — el mapa de aristas de
`trace_land_contours` es un MULTIMAPA y tiene que serlo.** El trazador encadena
aristas de frontera; un punto de la retícula donde dos celdas de tierra se tocan
ESQUINA CON ESQUINA a través del agua es el inicio de DOS aristas. Guardadas en
un `dict` de `inicio -> fin`, la segunda pisaba a la primera, el paseo que
llegaba a la perdida se salía de la cadena, y la prueba de cierre descartaba **el
lazo entero**. Medido sobre un fixture de dos bloques que se tocan por una
esquina: **0 lazos conservados y 17 cadenas descartadas**, o sea ninguna silueta
para dos bloques macizos.

El 2026-08-23 abrir la cuenca del estero agregó pellizcos nuevos y uno solo
borró el único lazo de **24 200 vértices** que es toda la tierra firme más el
arenal: `landPolys` pasó de 26 a 54 y **ninguno** de cinco puntos del arenal
quedaba dentro de alguno. Como `drawLandBase` pinta el mar en todo el viewport y
encima las tierras, los patios de El Cocal se dibujaban como MAR ABIERTO — con
el ráster diciendo 0 % agua ahí. Se ve en una captura y en ninguna prueba, que es
lo que lo hace peligroso.

Ahora se consume una salida por visita y **una cadena que no cierra AVISA**. No
se exige un número de lazos: atravesar el pellizco traza los dos bloques como un
ocho, y un ocho relleno cubre los dos. Lo que se exige —y lo que habría cazado
esto— es que **la tierra que hay quede DENTRO de alguna silueta**.

**LOS EDIFICIOS SE QUEDAN AL TAMAÑO QUE EL MAPEADOR MIDIÓ**
(`MANZANA_FIT_MIN_SCALE = 1.0`). `fit_manzana_contents` encogía el grupo de cada
cuadra con una mediana de 0.78 — un 28 % de tamaño perdido justo en los
edificios que uno reconoce. Quitarlo **no cuesta nada, y está medido**: sobre la
ventana del centro salen los MISMOS 31 `ghost` y los MISMOS 279 contornos
reales; lo único que sube es el empujón por edificio (139 → 196), que es trabajo
que la cadena ya sabía hacer. La función se queda como red de seguridad y la
perilla es una env var, así que volver a 0.55 es una línea.

Y el suelo que hacía falta se consiguió por el otro lado — subiendo la escala,
ver «EL LÍMITE ES EL CARRO» aquí abajo. En la misma ventana los `ghost` bajaron
de 31 a **21** sin encoger una sola huella. Si algún día se vuelve a 0.55, hay
un número que conviene tener a mano: medido sobre el mundo entero, el encogido
por grupo NO baja la cuenta de `ghost` (62 en ambos) — lo que baja es cuánta
CALZADA pisan los que quedan, de 2 753 celdas a 943. Es una perilla sobre el
ÁREA de solape, no sobre cuántos edificios no caben.

**EL LÍMITE ES EL CARRO — PERO SE MIDE EN PÍXELES, Y AHÍ ESTÁ LA SALIDA.**
Dar más suelo a una cuadra pide calles más angostas, y las calles son anchas
porque los VEHÍCULOS están dibujados sobre lo real. Dos no se cruzan por debajo
de ~34 px. Bajar `ARCADE_STREET_MUL` A SECAS choca contra eso: a 1.90 la
residencial cae a 33 px y los `ghost` sólo bajan de 31 a 25; a 1.60 son 28 px,
el tráfico se traba, y bajan a 21.

**Lo que no choca es bajarlo SUBIENDO LA ESCALA en la misma proporción.** La
restricción es el ancho PINTADO EN PÍXELES —dos cuerpos de 17 px en 41 px de
calzada—, y `road_width_px` es `metros · MUL · ppm`: subir `ppm` y bajar `MUL`
por el mismo factor deja los 41 px CLAVADOS y encoge la calle en METROS, que es
lo único que la manzana necesita. Es exactamente el «achicar los vehículos
primero» que decía esta sección: a 3.125 px/m el tuktuk sigue midiendo 26 px y
pasa a medir 8.3 m en vez de 10.4, sin tocar una línea de arte.

Hecho el 2026-08-27: **2.5 / 2.32 -> 3.125 / 1.856**. Las doce clases de vía
conservan su ancho pintado al píxel (41/52/64/81/93/70/26/29…), la residencial
pasa de 16.4 m a 13.1, y en la ventana del centro los `ghost` bajan de 31 a
**21** — mejor que los 26 que daba el campo de dilatación, y con las calles
rectas. La escalera de escalones válidos es corta, porque `CUAD % GRID_CELL` y
`TILE_PX % CUAD` tienen que seguir dando cero sin mover un metro de
`world-units.json`: 2.55, 3.125, 3.75, 4.375. (La variante A de `RESCALE.md`
pedía 4.0 y NO pasa: 3200 % 30 = 20.) Lo que se paga es el carro en pantalla, y
sólo eso: `docs/RESCALE.md` tiene la tabla.

**THE MANZANA IS A CONTAINER, AND ITS CONTENTS ARE FITTED TO IT.** This is the
answer to "why is anything standing on the acera", and it had been answered five
different wrong ways before it was answered once. The arithmetic: a 7 m calle is
18 px of real width and the game's corridor is 65 — two cars must pass (a car is
19 px across) and it has to read as a street at play zoom. The other 47 px come
out of the manzanas, 24 px per side. Measured over 59 centro blocks the build
keeps 81 % of the ground the street grid implies, 72 % on the small ones. A
footprint at its true size within 24 px of its centreline HAS nowhere to be.
Nothing about the fitting was ever wrong.

A map app does not have this problem: Mapbox/Carto/Google keep geometry TRUE and
draw roads as STROKES over the basemap, so the casing covers the buildings and
nobody minds — the road is paint. That is closed here, because the player drives
on it. And when symbols genuinely collide, cartographic generalisation displaces
them as a GROUP, preserving structure; never as a greedy per-feature shove,
which is exactly why pushing each footprint along its street normal failed on
corners and dense rows.

So `service/building.fit_manzana_contents` takes each manzana's named footprints
as ONE GROUP and fits it inside the block's own land, inside the acera ring —
one isotropic scale about the group's centre, in the manzana's frame (median
0.78 on the blocks that need one). Shapes and relative arrangement are kept, the
block reads right because it all shrank together, and the per-building push is
only the FALLBACK for footprints belonging to no detected block. Result: 130 of
60 304 named-footprint cells touch street or acera, 3 of them road.
The Parque Marino is exempt — its cuadra is partitioned by hand and scaling the
group toward the centre cost one structure the land its lot is cut from.

**The acera is painted AFTER the parcels, and a parcel is never deleted to keep
it clear.** A parcel is a colour choice on ground somebody else painted; painted
over the acera band it put a park's lawn on the pavement the walkers are
rail-bound to. So `paintParcels` moved ahead of the band in `paintRoads` — the
asphalt still wins over both. **`paintStadiumCuadras` stays AFTER it**, and that
is not an inconsistency: a whole-cuadra estadio is stamped drivable over its own
manzana, so it has no acera in the raster at all and that grey ring IS its
sidewalk — moving it up with the parcels is what erased it. Buildings and open
fields both use the full `ACERA_CELLS` inset, and the field painters must not
dilate the pitch back over that ring. On the build side
`PARCEL_ACERA_MAX` re-fits a plot inside strict LAND when it spills onto the
sidewalk, but **only as an improvement**: a HARD spill that cannot be re-fitted
is dropped (a park over the roadway is worse than no park), an acera one keeps
the fit it had. Dropping them cost four escuelas, four gasolineras, the INA and
a dozen iglesias the first time. Buildings were never the problem —
`_push_off_street` already pushes named footprints off the acera.

**UNA MANZANA CON UN EDIFICIO CON NOMBRE NO ES UNA ESQUINA DE ACERA** —
`detect_blocks`, parámetro `named_cells`. Es la causa de raíz de «hay edificios
parados sobre la acera», y la respuesta NO estaba en la cadena de colocación.

`detect_blocks` clasifica cada componente de tierra por TAMAÑO, y pavimenta como
SLIVER de acera todo sobrante pequeño que no aloje un cuadrado de 4x4
cuadrículas. Casi siempre acierta: es la cuña de un cruce, el pico entre dos
calles que se juntan. Pero cuando el mapeador dibujó ahí una imprenta o una
torre, pasa lo peor de los dos mundos: **el suelo se convierte en acera, la
cadena de colocación descubre que el edificio no tiene dónde pararse, y acaba de
`ghost` dibujado justo encima de la acera que se acaba de crear.**

Sondeando el mundo emitido alrededor de la Antigua Torre Millicom y la Imprenta
La Violeta: **en 80 px a la redonda no hay ni una celda de LAND** — sólo acera,
calzada y barro. No es que la cadena no supiera moverlas; es que no quedaba
suelo, y este pavimentado se lo había llevado.

**Y POR ESO NINGUNA PALANCA DE LA CADENA SERVÍA.** Antes de llegar aquí se
probaron cuatro, todas contra la misma vara y sobre la ventana del centro:

| palanca | residuo |
|---|---|
| como estaba | **26 de 279** |
| que el reasiento pregunte al SUELO y no a `cell_block` | 26 |
| `STREETISH` ampliado a `STREET_CLASSES` (malecón y bulevar incluidos) | 26 |
| escalera de encogido hasta 0,22 en vez de 0,42 | 27 |
| **`MANZANA_FIT_MIN_SCALE=0.7`** — encoge 133 huellas, mediana 0,80 | **26** |
| **perdonar el sliver que aloja una huella con nombre** | **16** |

La quinta fila es la única que mueve el número, y la penúltima explica por qué:
el ajuste por grupo —LA operación diseñada para esto— encoge ciento treinta y
tres edificios y no cambia nada, porque sólo toca huellas de un bloque
DETECTADO y éstas no pertenecen a ninguno. **El problema nunca estuvo en cómo se
colocan; estuvo en que el suelo dejó de existir un paso antes.**

El sliver perdonado entra como bloque VERDE, que en esa función significa «sin
relleno sintético, pero las huellas reales de OSM pueden asentarse encima» —
exactamente lo que hace falta. Una cuña de cruce de verdad no tiene edificios
mapeados, así que la regla no puede rescatar una cuña por error.

**El número a comparar entre corridas es el del log**
(`… named footprints STILL TOUCH a street class`), nunca los contadores de la
cadena: se mueven en direcciones contrarias entre sí. Medido, una guarda que
impide reasentar al otro lado de la calle baja «reseated» de 51 a 42 y sube
«ghost» de 21 a 24 **sin mover el residuo ni un edificio**, y sin esa línea eso
se lee como una regresión.

Lo que queda después de esto son las huellas del frente del Paseo, cuyo solar
está bajo una avenida de 196 px. Ésas sólo caben encogiéndolas a 0,22-0,34
(dejan de parecerse a lo mapeado; por eso el piso está en 0,42) o borrándolas,
que es lo que se hacía antes y costó 32 edificios con nombre, la Parroquia del
Carmen entre ellos.

**A LANDMARK AND AN OSM SITE ARE RELATED BY CONTAINMENT, NOT BY ID.** Measured:
the 38 landmarks and the 429 sites are DISJOINT sets of places here (the nearest
compatible site to `parquemar`/`estadio`/`cocal_park` is 588–4 593 px away), so
there is nothing to merge today — the link exists so a landmark added on top of
a mapped area LINKS instead of minting a second record. `osmRef` on a landmark
("node/123") is the PROVENANCE of its anchor, not an identity: faro, balneario
and kios_faro share one. The join is a point-in-polygon plus
`FieldService.SITE_TWIN_TYPES`; by id it could never fire, because landmarks
resolve against named nodes and sites are closed ways. `is_twin` also accepts
`osmRef == "way/<site id>"`, which is the one test that reaches the Mercado:
`seat_on_block` moves a landmark onto the nearest cuadra ground, so a market
hall mapped over an esplanade ends up outside its own outline and containment
alone says no.

**A SITE WHOSE OUTLINE *IS* A MANZANA GETS THE WHOLE CUADRA** (`"cuadra": True`
in `SITE_DECOR`, `FieldService._manzana_ground`; implies `trace`). The Mercado
Municipal's mapped way runs calle to calle — Calle 0B to Calle 2A, Avenida 5 to
Avenida 3 Filiberto Sinfontes, its own `addr:street`. Clipping such an outline
to "ground that is not street" asks the wrong question and fails SILENTLY: the
carriageways eat the block centreline to centreline, so ~1 300 cells of market
hall come back as the 266-cell acera fringe they did not reach, and the manzana
seat then does the right thing with the wrong shape — a 110 px strip does not
fit its own block's 59 px interior, so the Mercado was seated 250 px away in the
neighbour's. Two things this recipe gets right that cost a build each:
- **The block list cannot answer it, and that is not a detection bug.**
  `detect_blocks` paves a cuadra holding no 6x6 square of buildable cells as an
  acera SLIVER, which a short wide manzana is — so NO detected block covers the
  Mercado. Ask the ROAD LIST, the move `"reclaim": True` already makes.
- **The test is the CENTRELINES, never the surface.** The asphalt splitting this
  manzana measured 70 px from the nearest centreline: it was the Mercado's own
  `stamp_pad` apron. Adding a `HARD_STREET_CLASSES` surface filter "for safety"
  re-excluded exactly those cells, split the ground 1022 -> 491 and left the
  market on a 44 px ribbon east of its own pad. The surface cannot tell a pad
  from a calle; `on_street` can, and that is why it exists.
The accepted lot is then RECLAIMED to `CLS_LAND` — sliver acera and apron
asphalt both — and only the accepted shape is stamped, so what stays acera is
the ring the market stands back from. A `cuadra` site skips the manzana seat: it
is inside its manzana by construction.

**EVERY ANCHOR IS GEO.** The last two world-px anchors in the build were the
hand-laid `carmen` and `centro` cuadra specs, and the 2.0 -> 2.5 rescale moved
the real manzanas 4 000 px away from them: all four bounding streets resolved to
`None` and the entire civic centre — Catedral, Casa de la Cultura, Biblioteca,
Parque de la Virgen, Parroquia del Carmen, Jardín, Plaza Deportes El Carmen —
stopped existing, with two WARN lines to say so. A hand-laid cuadra that
resolves to nothing now FAILS the build. Same rule for tools: `tools/smoke.mjs`
drove from a hardcoded px too, and after the rescale it "passed" on drift with a
top speed of 0.

**A kiosk must clear the sea by its ART, not its anchor.** The build tests for
water once, at the geo anchor, and never again after a reseat — which left three
stands 14 px from open water after the rescale, drawn half in the gulf.
`placement.nudge_off_water` + `KIOSK_WATER_CLEAR_PX` run after the frontage seat
and before the apron (and keep the kiosk on its OWN surface class), and
`finish.verify` fails the build on any kiosk with water inside that radius.
`kios_faro` is exempt: it stands on the Muelle del Faro's deck on purpose.

**Water cuadra (Balneario)** — `layout: "water-inlet"` in `blocks.json`, so a
SECOND one is a row rather than an edit here. The named landmark's whole block becomes a
SEA inlet — `occ.update(cells)` (no OSM buildings), stamp the interior
`CLS_WATER`, and push its `_green_poly` outline into `waters` so it renders with
the ocean effect (no pool graphic; `case "pool"` is label-only). Emit a
`manifest.balneario` bbox (→ `W.BALNEARIO`) that `maintainBalneario` fills with
swimmers + a penned leisure boat (`b.balneario`, contained in the boats loop).

**Parque Marino is a parcel PARTITION, not a bbox paint** — `layout:
"footprint-lots"`, whose anchor building, lot prefixes and residual are
parameters in `blocks.json` while the RULE stays code. OSM theme-park way
`316422305` decides which eight footprints belong to the aquarium; the resolved
cuadra decides which neighbouring structures also need ground. Existing OSM
sites win first (especially Escuela de Biología Marina–UNA and Iglesia
Cristiana), then every remaining building gets a non-overlapping 8 px lot
(including the ordinary named Plaza Centenario and Max Outlet lots), the
`building=train_station` footprint owns the large eastern remainder, and only
the western residual becomes Parque Marino. Every shared-cuadra building carries
`marineBlock:1`; `finish.verify` requires its OSM ID to have exactly one
`marino_lote_*`/`marino_cuadra_*` parcel, so another structure cannot silently
disappear under the lawn.

The eight aquarium footprints retain stable OSM IDs and receive the externally
verified facility labels in `MARINE_BUILDING_NAMES`; the local OSM ways do not
carry those individual names, so never infer a new footprint/name assignment
from list order or reintroduce “Parque Marino N”. The park residual can have
detached pieces and holes around lots: emit every loop with `outline_polys` in
`polys` (keep largest `poly` for old clients), and fill it with Canvas
`"evenodd"`. Painting only the largest loop loses real ownership; painting its
outer ring solid covers the building parcels. Marine greens must not use the
normal dilation stroke for the same reason.

Tank placement is also a world invariant: all five rendered disks must be
wholly inside those residual cells, at least
`MARINE_POOL_GROUND_CLEAR_PX` from every OSM structure/acera, completely west
of the station footprint, and at least `MARINE_POOL_RAIL_CLEAR_PX` from every
Ferrocarril segment. `MARINE_POOL_SCALE` includes the raster-cell quantisation
margin, and tanks also keep `MARINE_POOL_MIN_SPACING_PX` between centres.
`finish.verify` mirrors the renderer's multi-ring even-odd membership and
rechecks all rules after the full build.

**Cuadra corners stay SQUARE; diagonal runs stay direct.** The raster cells
contain the complete mapped space and remain authoritative. `outline_polys`
may simplify only within one raster cell, joining the endpoints of a 4 px stair
run into the diagonal it represents; it falls back to the exact trace if a tiny
ring would collapse. Do not cut vertices with a render-only rounded path, and
do not overlay derived asphalt fillets at junctions: only some street
classes/junction shapes can be derived, so that approach produced a mix of
round and square corners and painted roadway over solid collision cells.
`paintParcels` and `paintStadiumCuadras` use `flatPath(..., true)` with the
emitted vector. Road endpoint discs still weld adjoining centreline pieces;
they are inscribed in the junction and do not remove cuadra ground. The caño
remains renderer-only: a darker band stroked after the casing and before the
asphalt, with butt caps so it stops square at the intersection mouth.

**Collision-vs-visual alignment gotchas** (piers, medians): `raster_stamp_polyline`
adds a round cap of radius `w/2` PAST the last point — shorten the polyline at a
free end to keep drivable cells flush with the drawn deck. The player wall-probe
samples at 0.8 of the half-extents (~20% overhang forgiveness); raise it toward
1.0 on a specific surface (e.g. bridge deck) to stop edge overhang. A stamped
wall must be **≥ the drawn feature's width** (incl. its round cap) or the car
slips into the drawn-but-unstamped rim and the both-ends-blocked snap-back traps
it — medians stamp `PASEO_MEDIAN_W + 6` while rendering at `PASEO_MEDIAN_W`.
Decorative tree lines need a surface-class guard (skip `CLS_ROAD/PASEO/BRIDGE`)
so they sit beside the lane, not on it.

**EL CIELO ES UN CONTINUO, NO CUATRO ESTADOS** (`src/game/daynight.js`). The
day used to change BETWEEN FRAMES: `apply()` only acted on crossing a phase
boundary, so dusk arrived in one step. `state.weather` is still the four discrete
names — everything reads it, the smokes force it, the tests assert it — but it is
now DERIVED from a continuous sky, and the continuum is what everything visual
asks for:

* `skyBlend()` → the two phases and how far between. `weatherColors()` mixes
  them, so the palette moves. **The blend lives in the last third of a phase**,
  not across all of it: blended end to end, midday is never midday — it is
  always half-dusk, and the day loses its hours. The mix is cached by
  `(from, to, k)` rounded to 1/64 because five modules call it per frame.
* `game/sky.js → sunPosition()` gives the direction of the disc in world
  coordinates (east, south, up). The date, latitude and game clock determine
  its bearing. Stages with fixed weather use `effects.sky.fixed`. Deliveries
  keep their own temperature curve in `daynight.js → solarHeat()`.
* `moonPhase()` / `moonlight()` / `tideRange()` → **the moon moves the tide and
  the night.** Full or new = spring (sun and moon pull ALIGNED — note it is
  alignment, not how much moon you see); quarter = neap. It multiplies the
  existing cosine's AMPLITUDE rather than adding a term, so half tide is still
  half tide and only the swing changes — which alters the SHAPE of la Travesía's
  course rather than its numbers. It also lifts the night tint, so a spring-tide
  night is also a bright one: true, and a hint.
* `stormLevel()` / `lightning()` / `wetGrip()` → **a storm arrives in three
  acts**, at any hour. It was a switch: `state.weather = "storm"` and it was
  already raining. Now the sky closes first, then it thunders, and only then does
  the water come — and `wetGrip()` is the puddle, not the cloud, so the road
  stays treacherous after it clears. The old wet grip was
  `state.weather === "storm" ? 0.92 : 1`: a switch on a NAME, at a value nobody
  could feel, that ended the frame the rain did.
* `lightsOn()` → **one owner** for "are the lamps lit". Night, or a closed sky at
  midday. Two callers ask (the one drawing the lamp and the one opening its
  pool), and written twice a different threshold in each gives lit lamps with no
  light around them — which is the bug the night had the first time.

**LA SOMBRA SIGUE AL SOL, Y SU LARGO ES LA ALTURA** (`c2d/shadows.js`). There
were **19 fixed offsets** in four files — every pedestrian, the boats, the buoy,
the banco, the pier hut, the ferry, a landmark's plate, and every building in the
world at `ctx.translate(4, 4)` — none of which knew what time it was. The trees
had followed the sun since the sky became continuous, which left the scene split:
trees on the right hour, everything else on an invented one.

Three things this had to get right, and two of them cost a mistake:

* **THE LENGTH IS WHAT SELLS THE DEPTH, not the angle.** A pedestrian and a
  warehouse throwing the same shadow is what flattens a scene, so `sunShadow`
  takes a HEIGHT IN METRES. Measured: a five-storey block throws 9.4× a person's.
* **`+1, +5` WAS NEVER A SUN DIRECTION — IT IS THE FEET.** A figure is drawn from
  its centre, so that offset anchors the ellipse at its feet. Replacing it with a
  solar one would have slid every pedestrian's shadow off their feet. A figure's
  shadow is the foot anchor PLUS the sun's offset, and only the second moves.
* **NOTHING IN THE EMITTED WORLD KNOWS ITS HEIGHT.** A building carries `pts`,
  `color`, `roof`, `wnd`. Measured on the shipped world, **10 of 45 218 carry an
  OSM `building` tag and 9 of those say `yes`** — the tag is not there to use. So
  height is inferred from FOOTPRINT AREA (a port house is ~90 m², the market
  11 000) with `wnd` separating a storeyed building from a windowless shed, as a
  band table in the registry. A tag-based height needs the extractor to keep the
  tag, i.e. a rebuild.

**Una dirección para todas las cámaras.** `render/sun.js → sunDirection3()`
toma el sol de la bóveda. `skyLight()` limita la elevación a un mínimo de
14° para acotar el largo y conserva el azimut. Three sitúa la luz en
`(x, z, y)`. Canvas proyecta cada metro de altura según `(-x/z, -y/z)`
antes de aplicar la cámara. En las parcelas giradas, `localShadow()`
compensa el ángulo de la parcela para mantener la dirección en el mundo.
La transición entre el vehículo y el parque sólo mezcla la intensidad de
las dos pasadas de sombra.

`sunlight()` atenúa el sol según la fase del día y la tormenta.
`sunVisibility()` desvanece la sombra al cruzar el horizonte. De noche
la luz direccional sigue a la luna y la sombra solar queda en cero.

**UN ÁRBOL SE LEVANTA COMO TODO LO DEMÁS** (`c2d/floraTop.js`, pinhole y sol en
`c2d/flora.js → paintFlora`). Era una copa-calcomanía corrida 0,35 del pinhole
mientras postes y carros se levantaban enteros, con una sombra que era la copa
corrida por el sol, acotada para no despegarse porque nada la ataba al pie. Hoy
son PIEZAS A UNA ALTURA: tronco del pie al arranque de la copa (`trunkFrac`),
la copa en capas de sprite cada una a su altura (`layerH`) y corrida hacia el
sol al blitearla, y la sombra desde el pie — la franja del tronco más la silueta
de la copa a la altura de su centro, estirada a lo largo del sol. Tres cosas que
costaron una captura cada una:

* **la cima se topa encogiendo la altura ENTERA** (como `rig3d.makeRig`), no
  capa por capa, o en la esquina de la pantalla todas las capas caen al mismo
  corrimiento;
* **una copa es un domo, no una pila**: la capa ancha va por la mitad del alto
  (donde un domo es más ancho) y cada capa se aleja de la primera a lo sumo
  `layerMaxR` radios — sin eso, en la esquina, pinhole más luz sacaban los
  brillos fuera del árbol;
* **los troncos van en su propia pasada, bajo TODAS las copas**: en orden de
  distancia el tronco de una palmera cercana se pintaba encima de la corona de
  la vecina. El lote es sombras → troncos → copas (de lejos a cerca).

**Y NINGUNA COPA SE METE EN UN EDIFICIO** (`flora.js → buildingFit`/`leanClear`).
Un árbol pregunta una vez, por posición, qué tan cerca tiene la pared más
próxima —las huellas del tile Y los cuerpos de receta, que la cola de cuerpos
recuerda al encolarlos (`bodies.js → standingFootprints`, con versión para que el
árbol que preguntó antes vuelva a preguntar)—: pie adentro, no se planta; copa
que no cabe, se achica; y cada cuadro, el que tiene un edificio a tiro se inclina
sólo lo que no le pise el barrido de ese edificio en pantalla. **`S.under` no
sirve de filtro**: `buildBody` se lo copia al cuerpo principal de toda receta que
trae `under`, y el Mercado entero quedaba fuera.

**EL PINO ES SU PROPIO TIPO** (`kinds.pine`, `tier-stack`): pisos de ramas en
verticilo con mechones de agujas, oscuro, cada piso a su altura. La estrella de
`conifer` queda para el ciprés (`column-stack`). Hoja de cerca: `pnpm
shot:trees3d <out> <url> pino 6`.

Los sprites se pintan a tamaños escalonados (2^¼) y se escalan al blitear; con
la clave al medio píxel cada árbol del monte pedía su propio juego de lienzos.
**Y NINGÚN SPRITE SE PONE CON `save/translate/restore`**: medido en el bosque más
denso con la CPU frenada 4×, ese envoltorio alrededor de cada sombra costaba
~50 ms de cuadro y un blit plano ~10. Un sprite girado o estirado compone su
matriz con la del lienzo (`setTransform`) y la base se repone una vez. Cada
lienzo va recortado a lo pintado: un blit cuesta su área de destino. **Y el
tiempo por fase miente aquí**: Chrome vacía la lista de dibujo del lienzo donde
le toca, así que `worldFlora` salta de 15 a 250 ms entre muestras sin cambiar
nada — compará el CUADRO entero, intercalado, build contra build.

**UNA ESCENA TAMBIÉN TIENE ALTURA** (`heightM` / `castsShadow` en
`world-props.json`). Las escenas eran la mitad que faltaba: la catedral llevaba
literalmente una primera parte *«la sombra: el mismo cuerpo corrido +3,+5»* —un
`roundRect` que sólo cubría la NAVE, ignoraba crucero, ábside, cimborrio, torres
y cruz, y no sabía qué hora era—. Ahora cada masa declara METROS y `paintParts`
hace una PRIMERA PASADA sobre las mismas partes. Tres cosas son load-bearing:

* **el sol entra POR EL FRAME** (`frame.shadow`, `frame.shadowInk`), porque
  `shapes.js` no puede importar `shadows.js` —arrastraría `daynight.js` y con él
  el juego— y `tests/test_shape_interpreter.py` fija esa lista. El juego pasa el
  sol real; el editor, uno fijo. **Sin las dos cosas no hay pasada**, y sin ellas
  el cuadro sale idéntico al de antes: eso es lo que hace la migración
  demostrable pixel a pixel. Un color por defecto aquí sería una tinta autorada
  dentro del intérprete, que es exactamente lo que la prueba prohíbe;
* **el offset va en los EVALUADORES `X`/`Y`, no en un `translate`** — la misma
  razón medida que documenta el verbo `group` (207 px): Canvas no rasteriza
  igual un camino absoluto que el mismo camino bajo un `translate` fraccionario.
  Y como todo ancho se calcula `X(w) - X(0)`, un offset constante se cancela;
* **una parte que proyecta se toma ENTERA, subárbol incluido**, y las alturas se
  heredan hacia adentro. Por eso un `group` tira UNA silueta y no una por hijo,
  que es la diferencia entre una catedral con sombra y una catedral con un
  montón de sombras. El detalle —cornisas, puertas, columnas— lleva
  `castsShadow: false` heredado para no tirar una segunda sombra sobre la que ya
  tira lo que lo sostiene.

La única `$shadow` pintada a mano que queda es la de `greenSpace`, y no es una
excepción sino la distinción: es el canto de la LOSA de césped contra el suelo,
no la sombra de un cuerpo. Un parque no se levanta sobre su propia parcela.

`pnpm smoke:sceneshadows` lo mide con el pintor de verdad —y resuelve la URL
VIVA de `daynight.js` desde `shadows.js`, igual que `shot-parcels` resuelve la de
`gfx.js`: con HMR encima, importar la ruta lisa acuña una segunda instancia y el
reloj que se mueve no es el que el pintor lee.

`pnpm smoke:shadows` compares the projected offset against the solar
azimuth and elevation throughout June and December sample days, including
fixed weather, rotated coordinates and different caster heights.
`tools/smoke-render-zones.mjs` also checks the actual Three light on
every frame of the walk to and from the vehicle in the production build.

`pnpm smoke:sky` walks the clock and measures what a screenshot cannot: that the
ground colour moves in SMALL steps. It samples 480 times because the biggest
transition (dusk→night, 159 units of colour) takes 37 s of a 600 s day — at 48
samples only 2.9 landed in that window and each step measured 54, which looked
like a jump and was the sampling. A ramp steps ~5.5; a switch steps 159. It also
walks a lunar MONTH separately, because one day is an eighth of one and leaves
the moon nearly still.

**LA LUZ ES UNA SOLA — EL CIELO Y LAS LÁMPARAS, MULTIPLICADOS** (`render/lightModel.js`, `c2d/nightlights.js`,
`three/lights3d.js`, registro `lights.json → light`). Todo se ve como su color MULTIPLICADO por la luz que le llega:
la del cielo (`ambientLight`: el tinte del clima leído como luz, con `skyK` y la luna) más la de cada lámpara
(`lampLight`: el `halo` de su tipo por `lampGain`, con la caída `light.stops`). Antes la noche era una capa que las
lámparas perforaban y una pasada cálida SUMADA encima: el suelo bajo un farol se lavaba hacia blanco, y en el mundo
mixto lo 3D se alumbraba de día bajo esa misma capa, así que un carro bajo un farol no recibía su luz. Ahora el lienzo
arma un mapa de luz a media resolución (el cielo de fondo, las lámparas en `lighter`, las graderías que tapan de vuelta
a la luz del cielo) y lo compone en `multiply`: a lo sumo el suelo vuelve a su propio color, teñido del de la lámpara.
La escena 3D lee las mismas dos funciones: el hemisferio y el sol de día por la luz del cielo, y un `SpotLight` por
lámpara cercana desde su lente, de su color, fuerza y alcance; los primeros tiran sombra (cuántos lo dice
`effects.json → quality.<nivel>.lampLights/lampShadows`), recibida en el mundo mixto por un disco `ShadowMaterial` que
se apaga hacia el borde. Una lámpara nueva —de otro color, intensidad o radio— alumbra igual en las dos capas. **Los faros de los vehículos son
una fuente más** (`entities.js → headlightsAt` registra cada cuadro su `beam`; `lightModel.js → beamLights` da sus conos
y los pozos de lentes y calaveras, `lights.json → light.beam`): se pintan sólo las lentes, y el del jugador es además
un foco 3D, el primero —el que tira sombra—: manejando, lo que alumbran es lo que uno mira. **El farol de la villa y los adornos de la temporada
también** (`nightlights.js → emitLight` para lo que se dibuja cada cuadro; `lights.json → light.lantern/season`): el
farol con el color de su vidrio y su pulso, los adornos con el promedio de sus bombillas y la onda del espectáculo.
La malla del farol 3D no tira sombra, o su carcasa tapa a su propio foco. **En 3D los lugares refinados van sin rótulos**
(`worldRenderZones.js → labelHiddenAt`, con el cuadro marcado mixto por `sink3d.js → setMixedFrame`).
Lo que hace barato el mapa de luz: **half resolution** (a light pool is soft, so it costs a quarter and nobody
sees), **a pre-rendered sprite blitted** per lamp rather than a
`createRadialGradient` per lamp per frame, and **per-tile streaming** —
`street lamps go in the tiles like trees, never global like signs`, because
there are thousands and a global list would load them all to draw twelve. A
lamp record is `{x, y, ang, type}` and nothing more: what a lamp IS lives in
`lights.json`. **And the GROUND decides where one stands, not the geometry**: the
first version walked each polyline independently and offset to the side, which at
a junction puts the post IN THE MIDDLE OF THE INTERSECTION — two streets' ends
coincide there and each offers its own kerb. Working out "am I near a junction?"
from the road list is exactly the derivation the raster already answers, so
`place_streetlights` asks what is under the post and drops it unless it is acera
or land. 198 of 781 were in the roadway. With no lamps in view the painter multiplies the frame by the sky's light
alone, one fill. `pnpm smoke:night` measures the cost by
interleaving day and night medians — a single before/after comparison measures
warm-up, which is how it first reported 50 ms.

**EL RELIEVE Y LAS NUBES — LAS DOS CAPAS QUE SE LEEN COMO «NO FUNCIONA»**
(`c2d/relief.js`, `c2d/skycover.js`). Comparten un modo de fallo y por eso van
juntas aquí: **las dos dibujan poco a propósito**, así que una perilla que falta
no se ve como un error sino como una capa apagada. Cada una tiene su smoke
(`smoke:relief`, `smoke:clouds`) porque una captura no puede probar ninguna de
las dos cosas que importan.

**EL ARENAL ES PLANO DE VERDAD, Y HAY QUE DECIRLO PRIMERO.** La cota es del IGN
—el faro está a 2,49 m— así que en el Paseo, el Centro o El Cocal el relieve NO
DIBUJA NADA, y eso es correcto. Donde se ve es tierra adentro: el tile del este
va de 81,5 a 229 m y sale sombreado en el 96 % de su cuadro. Quien lo pruebe en
la península y concluya que está roto es que no leyó esta línea.

El descarte va **por TILE y no por muestra**, y eso costó una medición: muestra a
muestra la península no sale llana, porque las curvas del IGN vienen cada 2 m y
las muestras de la malla cada 26, así que cruzar una curva da una pendiente local
del 7,7 % sobre terreno que sube 2,15 m en 800. Eso no es una ladera, es la
interpolación entre dos curvas — y sombrearla le costaba **2,3 ms de cuadro al
puerto entero** por dibujar algo que nadie puede ver. `minTileReliefM` lo cierra;
`minSlope` se queda como suavizado de la muestra suelta.

Y **es un `drawImage` de una imagen diminuta**, no un relleno: el sombreado es un
valor por MUESTRA y la malla es gruesa (32x32 alturas por tile de 2 500 px), así
que se escriben esas 1 024 muestras en un canvas de 32x32 px y se estira sobre el
tile con `imageSmoothingEnabled` — la interpolación bilineal la pone el
navegador. Uno a cuatro `drawImage` por cuadro. Ojo con el **medio texel**: la
muestra 0 está en el BORDE del tile y el píxel 0 de una imagen estirada cae en su
CENTRO; sin corregirlo aparece una costura recta cada 2 500 px, que es justo lo
que la malla evita computando su halo.

**LA SOMBRA DE LAS NUBES NO ES UNA CAPA A PANTALLA COMPLETA.** El plan pedía
`multiply` con ruido fbm a media resolución; el grano del suelo ya dejó escrito
por qué no. Una sombra de nube **es** unos cuantos discos suaves, así que la
pinta el MISMO verbo que las manchas del suelo (`paintBlobs`, en
`c2d/materials.js`) con su receta en `effects.json` — dos registros componiendo
un verbo del motor, que es exactamente el contrato de la casa. Tres cosas que
tienen que ser ciertas o se lee como otra cosa:

* **la nube DERIVA ENTERA**: el desplazamiento se aplica a la RETÍCULA y no a
  cada disco. Moverlos sueltos deshace la nube y lo que se ve es un hervidero;
* **el paso de la retícula tiene que ser bastante MENOR que la vista.** A 1 500
  px de paso con una vista de ~1 400 toda la pantalla cae en una sola celda y las
  nubes aparecen y desaparecen de golpe — `smoke:clouds` lo delató con cero tinta
  a mediodía, con el código correcto;
* **de noche no hay sombra de nube**, porque no hay sol que la proyecte. La luz
  del día sale de `skyBlend()`, que es el dueño de ese continuo. Y las horas
  salen del REGISTRO: en `simulation.json` la noche es 0,60–0,88 del día, así que
  «medianoche» no es 0,5 ni 0,92 — las dos son atardecer. La primera versión de
  la prueba pidió las dos y falló con el cielo perfectamente bien.

**EL GRANO ES LA TINTA, NUNCA EL COLOR — Y UN PATRÓN NO SIRVE PARA TODO**
(`c2d/materials.js`, `materials.json → textures`). El mundo se pintaba con
relleno sólido: ~266 hex planos entre `materials.json` y `surfaces.json` y **cero
`createPattern`** en todo el repositorio. Lo que le faltaba a una manzana para
leerse como suelo no era otro color, era grano.

**La textura va SÓLO como tinta sobre transparente, encima del relleno de
siempre**, y eso es la mitad del diseño: el color de este mundo no es fijo
—`weatherColors()` lo mezcla entre dos fases del cielo cada cuadro, y
`surfaces.json` da uno de día y otro de noche—, así que un patrón con fondo
tendría que regenerarse con cada paso de esa mezcla, 64 por transición y por
superficie. Separados, la clave de caché es `nombre@escala` y nada más, la
textura hereda el clima sin saber que existe, y **una superficie sin entrada en
el registro se ve exactamente como ayer** — que es lo que hace la migración
demostrable superficie por superficie. Cada tinta es un `rgb` y una `a` aparte y
no un `rgba()` armado, por la razón que `alphaColor` ya documenta y porque es lo
que deja a una mancha desvanecerse hasta alfa cero sin escribir un color dentro
del intérprete, cosa que `tests/test_materials.py` prohíbe.

**PERO UN RELLENO CON PATRÓN CUESTA ~10 ns POR PÍXEL, Y ESO ESTÁ MEDIDO.** Con el
perfilador del juego, en el Centro a 1280x720, con todo lo demás apagado:

```
sin texturas    17.32 ms de cuadro
sólo la arena   17.08   (una franja de playa: gratis)
sólo el asfalto 18.51
sólo el césped  18.66
sólo el techo   19.48
sólo la acera   19.90
sólo LA TIERRA  32.95   <-- casi el doble del cuadro entero
```

La tierra no es cara por su tinta: es que **cubre la pantalla entera**. Bajarle el
mosaico de 180 px a 48, o rasterizarlo a escala 1, la deja en 26,5 — sigue
costando 9 ms. No hay perilla que arregle un relleno con patrón del tamaño del
viewport; lo que hay que cambiar es el método. Por eso el registro tiene **dos
caminos y no uno**: `speckle`/`hatch` son MOSAICO, para lo que no cubre la
pantalla, y `scatter` es SEMBRADO sobre el rectángulo visible, para lo que sí.
El sembrado es el patrón que `paintWoods` ya usaba —retícula global recorrida
sólo sobre la vista, contención por `surfaceAt`, disco pre-renderizado a un
sprite que se blitea como el charco de luz de `nightlights.js`— y baja la tierra
de 32,95 a **17,85 ms**, o sea 0,05 ms de render.

Dos cosas más que valen su línea. La **acera queda apagada en el registro con su
número al lado**: su banda se traza por calle con `ancho + 2·acera`, así que en
cada cruce se repinta sobre sí misma, y son 2,7 ms de un cuadro de 17,3 por el
grano de una franja que casi no se ve; encenderla es quitar una línea. Y el
`CanvasPattern` **se cachea junto al mosaico y con el contexto que lo emitió**,
porque un techo se pinta por edificio y fabricarlo dentro de `overlayTexture` son
sesenta `createPattern` por cuadro para sesenta dibujos.

**Y EL RELOJ DEL RENDER NO VE TODO EL CUADRO.** `renderMs` mide las llamadas de
dibujo; lo que el navegador tarda en RASTERIZAR lo que se le pidió no está ahí.
Al texturizar el suelo el render en JS subió de 1,24 a 1,42 ms —dentro de
presupuesto y sin una sola alarma— mientras el cuadro real pasaba de 17,3 a 32,9.
`smoke:perf` afirma ahora también el cuadro entero (26 ms, blando a propósito
porque en headless el rasterizado es por software), y su mensaje de fallo dice
dónde mirar: un relleno con patrón, un clip o una sombra que cubra buena parte de
la pantalla.

**LA MANZANA ES UN ANILLO DE CASONAS CON UN PATIO ADENTRO** — y sólo en el
puerto viejo. Toda cuadra bajo `SMALL_BLOCK_CUADS` (188 cuadrículas = 1,2 ha) se
llenaba ENTERA, y una manzana normal de 80x80 m son ~100: la excepción era la
regla. Medido sobre 95 cuadras del centro: 25 huellas sueltas de mediana y 54,3 %
de suelo cubierto. Hoy se construye contra la calle (`CASONA_RING_CUADS`) y el
resto es el patio. **Que eso sea una CASONA depende de tres cosas**:
del faro a El Cocal y no más al este (límite GEO — la longitud de La Angostura;
Esparza, Barranca y El Roble son pueblo moderno de edificios sueltos); **sólo
donde OSM dejó la manzana vacía**, porque donde el mapeador puso edificios ésos
mandan; y en tres repartos —`full`, `half`, `corner`— con paleta de pasteles de
puerto, deterministas por posición. Una casona se emite POR CORRIDA (`BLDG_INSET`
separa vecinos «so adjacent roofs don't fuse», y fusionarse es lo que una casona
hace), partida cada 4 cuadrículas.

**El patio** es `ParcelUse.PATIO`, emitido DESPUÉS de las casonas y de los
edificios reales porque es literalmente el resto — `occ` ya conoce parcelas,
huellas y aprons. **No se estampa**: el anillo es continuo, así que no entra a la
red manejable. La FUENTE es autorada por punto geo en `blocks.json` (976 fuentes
idénticas serían el error de la multitud con `fan` escrito cuatro veces), y el
build IMPRIME los patios más grandes con su lat/lon, porque si no la única forma
de encontrar uno es adivinar una coordenada y correr 33 minutos.

**`evalOn` DEVUELVE UN NÚMERO SUELTO TAL CUAL** — es un ABSOLUTO en píxeles. Sólo
la forma `[k, px]` lo lee como fracción del marco. Escrito `cx: -0.66` los cuatro
árboles del patio salieron como discos de medio píxel en el centro de la parcela:
sin error, sin warning, simplemente no había patio.

**EL TURNO CIERRA UNA CALLE, no se estampa sobre el paseo.** El campo ferial se
cortaba del malecón y la arena y se estampaba `Surface.BARRO`, lo que pintaba el
frente del mar de café y se comía la playa. Hoy se asienta en la CALZADA SUR del
Paseo —`_south_carriageway` la encuentra andando hacia el mar hasta que aparece
malecón, arena o agua, y devuelve la última corrida de calzada— y **no estampa
nada**. La calzada norte queda abierta. Los juegos DESBORDAN sobre la mediana y
el labio del malecón a propósito; el suelo no. Y ojo: `_seaward` cuenta cuál de
las dos normales de la calle tiene más SEA_CLASSES debajo para saber dónde está
el mar — apuntar esa constante a la calzada hace que «el mar» sea el lado con más
asfalto, tierra adentro. Son dos preguntas distintas.

**EL RELOJ DEL RENDERER CUENTA EN SEGUNDOS.** `render(t)` recibía el
timestamp de rAF en MILISEGUNDOS —`dt` se dividía entre 1000 para el sim y el
render se quedaba con el crudo— así que cada dibujante decidía por su cuenta qué
unidad creía tener: `water.js` convertía local (`t * 0.001`), el HUD venía
afinado en ms (`t * 0.006`) y muchísimo código en segundos (`t * 0.7`, o el
`spin` de la feria, documentado en VUELTAS POR SEGUNDO). Esos últimos corrían mil
veces rápido: **la rueda de Chicago daba 1200 rpm** y el resto hacía alias, que
se lee como textura y no como error — por eso nadie lo vio en años. Hoy el lazo
pasa `t / 1000` y **la unidad se declara**: lo que necesita milisegundos los pide
por su nombre (`timeMs`, que es el contrato que usan los registros de actores) y
`setLastT` guarda ms a propósito. Al tocar una animación, mirar primero en qué
reloj está.

**LA MANZANA RECUPERA SU SUELO — CON UNA SEMEJANZA, NO CON UN CAMPO.** Las
calles se estampan exageradas porque los VEHÍCULOS están dibujados sobre su
tamaño real (un tuktuk mide 26x17 px y dos no se cruzan por debajo de ~34 px), y
lo que sobra salía de las cuadras. La forma de devolvérselo que FUNCIONA es
subir `PLANAR_PX_PER_M` y bajar `ARCADE_STREET_MUL` en la misma proporción: la
calle conserva su ancho EN PÍXELES —o sea el tráfico, la colisión y el piso de
«dos carros se cruzan» no se enteran— y encoge en METROS, que es el suelo que la
manzana recupera. Hoy 3.125 / 1.856: la residencial pasó de 16.4 m a 13.1 y la
cuadra del Mercado de 36.8 m de suelo a 40.1. Es una SEMEJANZA, así que ninguna
recta se dobla y ningún ángulo cambia. Ver `PLANAR_PX_PER_M` en `config.py` y
`docs/RESCALE.md`.

**UNA PRUEBA SOBRE UN LUGAR TIENE QUE AFIRMAR EL LUGAR — Y ESTO YA ESTABA
ESCRITO AQUÍ.** El reescalado dejó tres smokes en rojo y NINGUNO era una
regresión del juego:

* `smoke.mjs` probaba «las cuatro direcciones» sin volver al punto de partida
  entre una y otra, así que en realidad probaba un recorrido de cuatro tramos.
  Con el spawn en la calle auxiliar que baja al kiosco del Paseo —40 px entre
  dos paredes de malecón— los tres primeros rumbos aparcaban el carro contra la
  pared y el cuarto, que era el bueno, salía de una esquina. Desde el spawn el
  norte recorre **154 px a 266 px/s**; encadenado daba 82. El juego estaba bien
  y la prueba se estorbaba a sí misma.
* `smoke_boat.mjs` volvió a caer en su propio bug documentado: su coordenada «de
  la ciudad» era asfalto a 2.5 px/m y a 3.125 es MAR ABIERTO, así que la pata de
  «la tierra es pared» comparaba mar contra mar. **Dos veces el mismo fallo con
  el mismo arreglo a medias** (mover el píxel) dice que el arreglo era el
  equivocado: hoy los dos sitios se anclan en GEO y además se AFIRMAN, que es lo
  que este archivo llevaba años pidiendo. Hoy da 550 px/s en el agua y **8 px/s
  en tierra**.
* `smoke_crossing.mjs` sí destapó dos bugs de verdad, y los dos del jugador, no
  del mundo — ver `START_OUT_M` y el atracadero en `modes.js`.

La regla, otra vez y ahora con tres cicatrices: **un smoke que afirma algo sobre
un LUGAR tiene que afirmar también el lugar**, y un punto del mundo se ancla en
lat/lon, nunca en píxeles. `smoke.mjs` comprueba hoy la clase de superficie de
su spawn y `smoke_boat` la de sus dos anclas, de modo que un mundo que se mueve
debajo se reporta como lo que es y no como una regresión del casco.

**LO QUE UN REGISTRO AUTORA EN LARGO, LO AUTORA EN METROS — Y CINCO NO LO
HACÍAN.** El reescalado destapó que `content/world/` llevaba desplazamientos y
tamaños EN PÍXELES afinados a 2.5: los `dx`/`dy` de tres kioscos y tres hitos, el
campo ferial (560x200 px), el `at` y el `r` de cada juego de la feria, el ancho
de cada bajada, los focos de la plaza de Playitas y la cubierta de la lancha.
**Ninguno hacía fallar nada**: se quedaban un 20 % cortos EN METROS, con el faro
corrido 44 m donde el autor pidió 55 y el turno un quinto más chico.

La que sí falló fue la cubierta de la lancha, porque `tests/test_world_units.py`
compara la de cada barco contra `world-units.json` — y `[86, 34]` coincidía con
el registro SÓLO a 2.5 px/m. Esa prueba se llama «cada barco es un barco y no
cuatro copias de ella» y ya había cazado cuatro; ésta era la quinta, y tirando
de ella salieron las otras cinco familias. **Una prueba que caza una copia vale
por las que no se han buscado.**

La conversión se hace EN LA CARGA (`content.py` → `METRE_KEYS`), no en cada
lector: los lectores ya piden `dx`, `w`, `at`, y lo que cambia es de dónde sale
el número. Las 52 medidas convertidas reproducen su píxel original EXACTO a
2.5 px/m, que es lo que hace la migración demostrable sin reconstruir.

**Y hay una excepción que casi se pierde**: el `at` del DJ es una LAT/LON, no un
offset — se sienta en la frontera del edificio real que toca, mientras el de un
juego es un desplazamiento desde el centro del campo. La conversión automática
lo tomó por offset y lo dejó en (4, -34), o sea en el golfo. `at` es una llave
SOBRECARGADA y por eso los juegos autoran `atM` y el DJ conserva `at`.

**Y UNA COMPUERTA PUEDE ESTAR HACIENDO DOS PREGUNTAS CON UN SOLO NÚMERO.** Al
apagar el campo, el build falló en su último segundo: «rail 15: 12 pair samples
not between their named carriageways». No lo causó el reescalado — **falla
igual a 2.5 px/m, con 14 en vez de 12**, y el campo lo tapaba moviendo esas
muestras lo justo. La medición se hizo corriendo `align_rails` SOLO, sin el
resto del pipeline: 40 segundos en vez de 30 minutos, y es el patrón a copiar
cuando una compuerta falla al final de una corrida larga.

Lo que decía el mensaje era falso sobre esas doce muestras: `along` valía la
MITAD EXACTA de la separación en las doce, o sea que el riel iba perfectamente
centrado. Lo que fallaba era `across`, que mide una cosa distinta — cuánto se
corrió a lo largo del corredor el pie que la búsqueda encontró en cada calzada
respecto de la muestra. Con las avenidas paralelas es casi cero; donde ABREN, la
cuerda que une los dos pies deja de ser perpendicular al riel y `across` crece
por geometría. En el punto donde salta (x ≈ 16 330 m, la Avenida Alberto Echandi
abriéndose de 45,8 a 53,7 m en 25 m de riel) llega a **4,52 m** contra una
tolerancia de 3.

Así que las dos preguntas se separaron: `pairMidpointToleranceM` **sigue en 3 m**
y decide si el riel va ENTRE las calzadas, y `pairChordToleranceM` (6 m) decide
si los pies quedaron a su altura, con su propio mensaje. Aflojar la cuerda no
afloja la contención, y hay una prueba que lo dice poniendo la cuerda en 1000 m.

**EL CAMPO DE DILATACIÓN (`service/dilation.py`) ESTÁ APAGADO, Y HAY QUE SABER
POR QUÉ ANTES DE VOLVER A ENCENDERLO.** Separaba las manzanas RÍGIDAS y estiraba
lo que quedaba entre ellas — que es la calle. El solucionador hace exactamente
lo que promete (sus 14 pruebas siguen pasando); el problema es geométrico y no
tiene arreglo dentro de ese enfoque: separar cuerpos rígidos es una deformación
NO UNIFORME, y una deformación no uniforme dobla las rectas. Medido sobre el
mundo que emitió (`0eb0eceb`):

* desplazamiento máximo **392 px**, **5 509 celdas del pueblo giradas más de 3°**
  (máximo 46°), divergencia de área hasta 1.15;
* la Calle 35 de atrás del Balneario, recta, con **0.0 -> 55.8 px** de comba
  sobre un tramo de 417; la Calle 39, 116 px;
* el marco de la manzana del **Mercado girado de -9.2° a -28.7°**, y las parcelas
  del centro a más de 20° de la retícula de 2 a 12;
* **370 px de cizalla** a lo largo del Paseo, que es recto: el faro se desplaza
  (-47,-17) y el medio del Paseo (-197,+12), así que el Paseo dejó de encontrarse
  con la calle del faro.

Y lo que compraba: el suelo pisado por huellas con nombre baja 0.87 % -> 0.59 %,
y quince `ghost` de 62. **Sobre las 39 479 huellas del mundo, el 99.8 % del suelo
edificado ya caía dentro de su manzana SIN el campo.** Medido en la ventana del
centro, la semejanza le gana además de frente: **31 `ghost` sin campo a 2.5,
26 con campo, 21 con la semejanza a 3.125** — más edificios encajados Y las
calles rectas.

`docs/RESCALE.md` ya lo había escrito antes de que el campo existiera: «una
proyección NO UNIFORME lo esquiva matemáticamente — eso fue el corridor-unroll,
borrado el 2026-07-25. Costó las distancias verdaderas, las calles rectas y cada
gore de cruce hecho a mano. NO LA REVIVAS.» Se revivió y costó exactamente eso.
El módulo y sus pruebas se conservan; `DILATION=1` lo enciende, para poder
volver a MEDIRLO sin tocar código.

Con el campo apagado la proyección vuelve a ser una AFÍN EXACTA: `meta.geo` la
describe entera, `meta.warp` no se emite y `W.geoToWorld` cae al camino lineal
—que sigue siendo el único dueño de la pregunta, porque el canal de warp sigue
implementado en el cliente para un manifest que lo traiga.

**UNA CANCHA A LA QUE NO SE ENTRA NO ES UNA CANCHA.** El malecón es PARED para
un carro (`isWall`, decisión explícita: «un paseo marítimo es para caminar»), así
que un campo abierto estampado transitable en medio de él es una ISLA. Le pasó a
la Cancha Multiusos al crecer a su tamaño real. Dos cosas: `_open_a_mouth` le
abre una boca hasta la calle más cercana —la misma «calle auxiliar» de los
kioscos de la arena— **antes de estampar la parcela**, porque al revés la
búsqueda encuentra la cancha misma a una celda y enlaza la parcela consigo
misma; y `finish.verify` pregunta si desde el campo se puede SALIR de su propia
huella. **No preguntes «¿llega el spawn?»**: eso marca 61 canchas de Esparza,
Barranca y Caldera que están bien — a esos distritos se llega en lancha.

**LO QUE UNA ETAPA PIDE, TIENE QUE OCURRIR.** `s5` se llama «Tormenta en El
Cocal», hacía `state.weather = "storm"` y nadie arrancaba el ciclo: `cycle.storm`
en 0, o sea la PALETA de tormenta y ni una gota — sin lluvia, sin relámpagos, sin
agarre mojado. `applyWeather` es ahora el único sitio que pone el clima y, si es
tormenta, la ARRANCA; una etapa autorada además la SOSTIENE, porque que escampe
a los noventa segundos convierte su nombre en mentira a media partida. Es el
mismo patrón que ya mordió con las ordas de gaviotas.

**LAS DIECISÉIS PANTALLAS SE ARMAN DESDE `src/ui/screens.json`** (migración
cerrada el 2026-08-28). El contrato no cambió: **el JSON selecciona y ordena, el
motor implementa**. Un slot es un componente de React con nombre — no hay
posiciones, ni estilos, ni anidamiento, ni expresiones —, cada pantalla conserva
su esqueleto y monta `<Slots region>` donde va una lista de bloques, y `when` es
una LLAVE del contexto que la pantalla construye, nunca un predicado que
`Slots.jsx` interprete.

Dos formas de decidir qué NO es un slot, y las dos se usaron:

* **el MARCO no es contenido.** El agua del arranque, la fila de herramientas de
  la portada, las flechas de la carrusela, las pestañas de la tienda y el paso
  de diapositiva del intro están en todos los renders de su pantalla y no hay
  ninguna decisión por pantalla en ellos. Un registro que los listara estaría
  describiendo el marco como si fuera contenido;
* **un encabezado de grupo es esqueleto, y por eso los tres grupos de Ajustes
  son REGIONES** (`app`, `gameplay`, `account`) y no bloques. Un `<h2>` suelto en
  la lista habría que mantenerlo en orden con lo que encabeza — la clase de
  acoplamiento que el registro existe para quitar.

**Y HAY UNA PRUEBA QUE `tests/test_screens.py` NO PUEDE HACER.** Ese archivo
comprueba que los ids del registro y los componentes coinciden, que ningún
`when` está sin proveer y que no entró maquetado; lo que no puede ver es si la
pantalla sigue DIBUJANDO. Un slot que devuelve `null`, una región que nadie monta
o un `import` que falta pintan una pantalla que se ve deliberada, sin excepción y
sin advertencia. En esta misma migración **la tienda quedó ENTERA en blanco por
un `import Slots` que faltaba, y `pnpm build` y las 472 pruebas de Python pasaron
las dos**. `pnpm smoke:screens` recorre las quince pantallas alcanzables y exige
que sus bloques estén en el DOM — y **pulsa por ESTRUCTURA, nunca por texto**,
porque el idioma sale de `localStorage` y un `has-text("Siguiente")` falla al
cambiar de idioma o de una palabra de la copia, dos cosas que no tienen nada que
ver con si la pantalla dibuja. Comprueba además que un bloque condicional está
AUSENTE cuando toca (la columna de mejoras no sale en Historia, que las arma en
el brief): es la única forma de distinguir «el `when` funciona» de «el bloque no
aparece nunca».

**ADIÓS A LO CUADRADO: SE REDONDEA LA ESQUINA, NUNCA EL POLÍGONO**
(`c2d/curves.js`). El camino obvio —y el que pedía `docs/investigacion-2d-avanzado.md`—
es Chaikin, y no sirve aquí: **encoge la figura ENTERA**, aristas incluidas. Sobre
un mapa donde la parcela está pegada a la calle y la calle a la acera, eso abre
una costura por cada borde, que es exactamente el bug de «espacios vacíos» que
ese documento describe y luego intenta tapar con uniones booleanas o solapamiento
intencional. La respuesta barata es no crear el hueco: se camina media arista
hacia cada lado del vértice y se pasa el vértice como control de una cuadrática,
así que **las aristas no se mueven** y una parcela redondeada sigue tocando su
calle en todo el frente. El radio se recorta a media arista o dos esquinas
seguidas se comen el segmento de en medio y el contorno se cruza consigo mismo —
que en un relleno even-odd sale como un AGUJERO, no como un error.

`roundedOutline` devuelve una LISTA DE ÓRDENES y `roundedPath` la vuelve
`Path2D`, por dos razones y ninguna estética: `Path2D` no existe fuera del
navegador, así que una geometría que sólo sabe fabricarlo no se puede medir en
node —y la propiedad a medir es justo la que decide si hay costuras—; y una
lista de órdenes es lo que un backend WebGL podría teselar. `pnpm smoke:curves`
corre sin navegador por eso.

**EL RUIDO SE SIEMBRA EN `hash01`** (`c2d/noise.js`), que ya existía. No es
ahorro: es la misma razón por la que `hash01` es un hash y no un `Math.random`.
Dos fuentes de variación darían dos estabilidades — la costa temblando mientras
los árboles se están quietos. Y **su amplitud la manda el RÁSTER**: la casa ya
decidió que *la arena dibujada ES la arena*, así que una costa ondulada 20 px
diría que hay agua donde el colisionador dice tierra. El tope es menos de una
celda (5 px), o sea por debajo de la resolución con la que el mundo decide qué
es qué.

**CADA BARRIO SE VE COMO ÉL MISMO** (`c2d/districts.js`, `materials.json →
districts`). Los doce distritos viajan en el manifest desde siempre y el renderer
los usaba para un contorno de depuración y la píldora del nombre de calle, así
que el puerto entero se pintaba con una paleta. Tres cosas deliberadas: **no
reimplementa `W.districtAt`** —que hace más de lo que uno escribiría, probando
primero los polígonos autorados y sólo después el centroide—; **cachea la
respuesta en el objeto** como `_path`, porque un edificio no se muda; y **lo que
un edificio ES gana sobre dónde está**, porque una iglesia es una iglesia en El
Cocal y en Esparza, y teñirla del barrio borraría la señal que
`building-styles.json` existe para dar. El barrio sólo tiñe lo que no tiene
categoría: la casa de al lado. Sin anulación un distrito se ve como hoy, que es
lo que hace la migración demostrable barrio por barrio.

**Y LAS HOJAS DE ARTE SE DIFERENCIAN CON UN SERVIDOR FRESCO POR CADA LADO.** La
sección de arte de más arriba ya avisa que un `:8734` de larga vida parte el
grafo de módulos para una herramienta que importa por ruta lisa; **las hojas caen
en lo mismo** y no estaba escrito, porque todas hacen
`import("/src/render/c2d/…")`. Editar `effects.json` entre dos capturas contra el
MISMO servidor dio `scenes` 15,8 %, `lights` 13,5 % y `stands` 7,2 % cambiadas —
todo mentira. Reiniciando por lado: sólo `parcels` cambia (5,07 %) y las otras
cinco salen IDÉNTICAS. **El piso de ruido de estas hojas es CERO** (una hoja
contra sí misma sale idéntica), así que cualquier píxel distinto es real y no
hace falta tolerancia — pero sólo si el servidor no lleva un ciclo de edición
encima.

**Y `smoke:perf` YA EXIGE ALGO.** Medía con cuidado y no afirmaba nada más que
el interruptor del minimapa; hoy topa el render en 4,0 ms y el sim en 2,0, con
el desglose por fase en el mensaje de fallo. El número sale de lo medido —el
cuadro entero son 16,7 ms y el render costaba 1,14— y es holgado a propósito:
lo que hay que cazar no es un milisegundo sino un orden de magnitud, la capa que
se dibuja por entidad en vez de por vista.

**RECORRER SON DOS PUNTARENAS, Y EL REALM DECIDE EL MEDIO.** `ciudad` es la
península en carro; `estero` es el estuario en lancha. No es un quinto
`GameMode` a propósito —el reloj (ninguno), el marcador, el ciclo del día y la
analítica son idénticos, y partirlo habría bifurcado cada una de esas ramas para
decir dos veces lo mismo— sino un `ExploreRealm` que se escoge en una pantalla
propia **ANTES del selector de vehículos**, porque un selector tiene que abrir ya
sabiendo si ofrece carros o cascos.

Y eso era exactamente el bug que se arrastraba. **`pendingStage` no se limpiaba
nunca**: lo ponía `pickStage` y nadie lo quitaba, así que en cuanto se hubiera
escogido la Travesía una vez en la sesión, `briefStage.kind` seguía siendo
`CROSSING` para siempre y **cualquier Arcade o Recorrer posterior abría el
selector en LANCHAS** — para una corrida que se maneja. Se cierra por los dos
lados: `pickMode` limpia la etapa de un modo que no es Historia, y el medio se
deriva POR MODO (`runMedium`), de manera que una etapa que no es de esta corrida
ya no puede llegar a la respuesta. `tests/test_screens.py` fija las dos cosas.

El estero abierto NO es la regata: `startCrossing(…, { level: false })` apaga
portones, contramano, hundirse a las tres y marcador, y deja lo que sí es el
lugar — las boyas como marcas, las pangas, los cardúmenes, las gaviotas y los
remolinos. **Llegar a Pitahaya no lo termina**: cerrar la sesión al tocar el
fondo dejaba al jugador flotando en un estero apagado y sin manera de
devolverse. Se anuncia una vez (`_crossing.arrived`) y la vida sigue. Tampoco
reparte: los clientes están todos en tierra —medido: **cero** al norte de la
mitad de la ruta— así que darle un destino a quien va en lancha es apuntarlo a
una casa a la que su casco no llega.

**EL NORTE DEL MAPA NO ESTÁ CONECTADO POR TIERRA, Y ESTÁ MEDIDO.** Sobre el
mundo emitido, la red manejable tiene **69 componentes**. La península es la #4
(4 228 466 celdas); **Pitahaya y toda la tierra firme de esa orilla son la #3
(162 945 celdas)**, y en 600 px a la redonda se acercan en **UN SOLO PUNTO**: un
corte de 95 px al final de la Calle del Arreo, entre dos vías `unclassified` sin
nombre que terminan en (58000, 8351) y (57951, 8433) —o sea 10.00803,-84.75133 a
10.00779,-84.75148— con ~45 px de `CLS_LAND` macizo y la acera de cada una en
medio. Es una laguna del mapeo aguas arriba, no un fallo del builder. Media isla
que se ve y no se llega.

**LA PUERTA DEL MUELLE ES UNA PUERTA, NO UN BARCO** (`crossTheEstero`). Mientras
ese corte siga ahí, cruzar es la única forma de llegar. No se navega, no se
aborda y no se cambia de vehículo: se entra al muelle, se pregunta, y una
cortina de agua deja al jugador del otro lado con su mismo carro. Sólo Recorrer
y Arcade —en Historia una puerta que salta media península convierte cualquier
objetivo en un atajo— y sólo en tierra, porque quien anda en lancha ya puede
navegar hasta la otra orilla. La ruta de la lancha se usa **sólo por su
geometría**: sus dos extremos son los dos muelles, ya resueltos por el build
contra la costa de verdad. Tres cosas que costaron:

* **la oferta es un FLANCO, no un estado.** Se sale PARADO ENCIMA del muelle de
  destino, así que una prueba de «¿estoy en un muelle?» vuelve a preguntar en el
  cuadro siguiente, para siempre. Se compara contra el muelle del cuadro
  anterior, y eso da gratis la regla de «hay que salirse y volver a entrar» y el
  «ahorita no» sin bandera propia;
* **se desembarca en SUELO MANEJABLE, no en el punto de la ruta.** El extremo de
  la ruta es la ORILLA —la última celda de agua antes de la tierra, que es donde
  un casco se arrima— y dejar ahí un carro lo deja medio dentro de una pared;
* **y hay que ESPERAR AL OTRO LADO, con la cámara ya encima.** Ésta es la que
  muerde. `W.ready()` devuelve una PROMESA y `surfaceAt` contesta **AGUA** para
  todo tile que no ha llegado, así que buscar el desembarcadero sin esperar es
  preguntarle a un mapa en blanco: `reachablePointNear` devolvía el propio punto
  de la ruta y el carro salía del agua dentro del agua. Pero esperar tampoco
  basta — **`W.update(cam)` EVICTA todo tile a más de cinco de la cámara y el
  lazo de dibujo lo llama cada cuadro**, así que con la cámara todavía en
  Puntarenas los tiles recién traídos se los llevaba el cuadro siguiente, entre
  el `await` y la lectura. Es una carrera contra el lazo: fallaba una de cada
  dos, y se lee como «el sitio está mal» y no como «la cámara se movió». Se
  mueve la CÁMARA primero, se espera, y entonces se busca. `null` es una
  respuesta —mejor no cruzar que aparecer flotando en tierra firme— y quien
  llama lo dice. `pnpm smoke:passage` mide las tres, y **afirma el lugar además
  del hecho**: los muelles se preguntan a la ruta que el mundo emite, nunca a un
  píxel escrito a mano. Su propia comprobación previa cayó en la misma carrera
  hasta que se hizo EN PAUSA, porque la cámara tiene dos dueños que la escriben
  cada cuadro (`attractTick` en el menú, el seguimiento en `update`).

**EL HUD TAMBIÉN VIVE EN LA CÁMARA.** `state.cam.rot` lo leían sólo `canvas2d.js`
y `input.js`, así que en El Cocal —la única etapa rotada— el minimapa apuntaba al
norte del MUNDO y la flecha señalaba noventa grados fuera del cliente. Giran el
dial, el rumbo de la brújula, el blip del destino y la flecha del carro; `camRot()`
es el único dueño.

**LOS JUEGOS ESTORBAN SIN ESTAMPARSE.** Cada atracción es un disco en
`physics.js` que REBOTA (un edificio absorbe 0.95 de la componente normal; un
juego devuelve), con `bump`, sacudón y penalidad de derretimiento. Nada de esto
toca el raster, así que la compuerta de red manejable ni ve una atracción y un
carrusel NO PUEDE sacar un destino de la red — por construcción, no por medición.
La tuning vive en `actors.json -> attraction`, del lado del cliente, porque
afinar un rebote no puede costar una reconstrucción. `pnpm smoke:feria`.

**UN EDIFICIO CON NOMBRE NO DESAPARECE.** Había TRES muertes y ninguna avisaba:
la extracción descartaba lo que seguía sobre calzada ANTES de asignar `name`;
`PUSH_MAX = 40 px` está medido sobre una calle de 65 y el Paseo es una avenida
DIVIDIDA de 196; y el snapper borraba lo que no encajaba detrás de un contador.
Hoy hay un segundo empujón cuya tolerancia sale del ancho de la calle de enfrente
(`StreetIndex.nearest_road_normal`), el primero queda intacto, y una huella sin
suelo se queda en su CONTORNO REAL marcada `ghost`: se dibuja y `collideBuilding`
la salta, porque si no los hoteles del Paseo tapiarían su propia calle. Medido en
el centro: de 32 pérdidas a **0**.

**UN LUGAR PUEDE VERSE COMO ÉL MISMO.** `propFor` prueba el ID del hito antes que
su TIPO — sin cambio en el builder, porque el `id` ya viajaba en el manifest — así
que el Tioga es un bloque vinotinto, Las Brisas una esquina blanca y la Capitanía
madera verde bajo zinc rojo, mientras el resto de los hoteles conserva el
genérico. Ids y tipos comparten un namespace y eso es el peligro: un hito llamado
`house` repintaría todas las casas del mundo, así que `test_world_props` falla si
un id iguala a un tipo. `shot-landmarks` los encuentra POR SUSTRACCIÓN, o un arte
con dueño entraría sin hoja y sin diff.

**LA COTA DEL TERRENO ES DEL IGN, NO DE UN DEM** (`service/elevation.py`,
`content/world/contours.json`). Medido: SRTM30m y Mapzen levantan
Carmen/Paseo/Centro/Playitas 6–8 m sobre el faro y eso son TECHOS —son modelos de
SUPERFICIE— contra los 2,49 m que dice el nodo de OSM. FABDEM es justo ese
arreglo y es CC BY-NC-SA, **no comercial**. **Hacen falta los DOS juegos del
IGN**: `curvas_1000` (2 m) hace honesto el arenal pero es cartografía urbana y no
tiene una curva a 3 km de Alto Cascabel; `curvas_5000` (50 m) es el nacional y sí.
Se estampa el grueso y el fino encima. El campo tiene resolución PROPIA
(`ELEV_CELL` 80 px, no los 4 del raster de colisión) y **su RLE es aparte**:
`(cuenta:uint8, valor:uint16 LE)`, emitido sólo donde el tile no es plano, porque
una cota en decímetros no cabe en el byte de una clase de superficie y meterlas
juntas obligaría a renumerar las clases.

**LA RADIO: LA EMISORA ES DATA, LA BANDA ES CÓDIGO** (`src/audio/radio.js`,
`audio.json → stations`). Cuatro emisoras procedurales —sigue sin haber un solo
archivo de audio— autoradas como tempo, escala, progresión y pistas de 16 pasos
que nombran un VERBO (`RADIO_VERBS`). Qué nota camina una melodía o cuándo un
compás es un redoble es código; un registro con esa regla dejaría de serlo. Tres
cosas que sostienen el resto:

* **toda voz continua pasa por SU bus** (`busOf(voice)`), nunca por el master.
  Hasta la radio sólo los efectos cortos usaban los buses, así que un deslizador
  de Música no habría alcanzado a DJ Urtech. `test_no_continuous_voice_skips_its_bus`
  cuenta las conexiones al master: son exactamente los dos lazos de buses;
* **el jugador mezcla por GRUPO** (`mixer.groups`): Música y Efectos, y cada bus
  pertenece a exactamente uno. La ganancia del bus es `gain × volumen del grupo`,
  y los buses autorados siguen en 1.0;
* **cada compás suena en su propio nodo de ganancia**, programado uno por
  adelantado como el set de Urtech, para que pausar o cambiar de emisora corte lo
  que ya estaba en cola. La variación es un hash del compás, nunca
  `Math.random`: la frase se repite —eso es lo que la hace música— y un render
  offline es reproducible. `pnpm audio:stations` renderiza cada emisora y MIDE
  su tempo, que es la única forma de oírla sin oídos.

## LOS EDIFICIOS HISTÓRICOS QUE OSM NO TIENE (`content/world/historic.json`)

La Bomba y Repuestos ACON y el Antiguo Matadero: un LOTE en la esquina de dos calles con
nombre, medido en metros desde el borde de adentro de sus dos aceras —`front` es la calle a lo largo de la
cual corre `u`, `side` la otra; `anchorLL` dice de qué lado de cada una— o sobre UNA sola (`side: null`, y
`cornerLL` dice dónde está su punta), y encima un cuerpo de receta que
escribe su generador desde su calco, como el Mercado. `tools/emit_historic.py --emit` lo lleva al mundo sin
reconstruir (la parcela `hist_<id>`, las huellas y árboles y puntos de OSM que caen adentro y los de
`dropNamed` al lado, lo manejable como `boulevard`, las bocas en la acera) y es repetible: deshace lo de la
corrida anterior antes de estampar. Corre AL FINAL de `world:build`, después del centro, y después de
`world:signs` si se vuelven a sacar las señales (las bocas son acera abierta). Lo que costó cada cosa:

* **UNA VISTA DE CALLE NO ES UN PLANO.** Leída como una cara plana, la cara norte de la ACON juntaba la
  cortina de la bahía con la celosía de la oficina, que está seis metros más atrás, y el balcón salió a todo
  lo ancho del frente — el autor lo vio en las fotos. El calco reconstruye la cámara (horizonte y punto de
  fuga del sur de las líneas del edificio vecino y de la calle, el de la avenida de la cortina, la focal de
  que esas dos direcciones son perpendiculares, el alto de la cámara de una medida supuesta) y pasa cada
  pie sobre el piso a metros; la prueba de que cuadra es que el costado de la bahía cae en la línea del
  punto de fuga, y la escala la confirmó un carro parqueado. `--overlay` dibuja todo eso sobre las fotos.
* **UN CUERPO ALTO EN UN SOLO BLOQUE LE PINTA ENCIMA A LO BAJO QUE SE LE ARRIMA.** Los bloques de un
  cuerpo se ordenan por su tapa, y la pared entera del más alto —del piso al techo— salía sobre el zinc del
  ala de atrás. Se parte en planta baja (con `sortM` bajo) y piso de arriba, y lo bajo queda entre los dos.
* **`overhead` ES PARA LO QUE VA ENCIMA DEL CARRO, NO PARA LO QUE VA ENCIMA DEL EDIFICIO.** Se pinta al
  final de todo: el balcón puesto ahí quedó encima del techo del bloque. Va con los demás bloques.
* **DOS LOSAS DE TECHO SE VEN DOBLE.** Un reborde por bloque queda adentro, sobre la pared, con techo de los
  dos lados. Es UNA losa en L con su vuelo, la tapa blanca es el reborde, y el techo celeste va adentro.
* **EL PISO SIGUE AL LOTE TORCIDO** (`ground.polyM`) y se mete bajo las aceras, que se pintan después:
  con el rectángulo asomaba una cuña de tierra en la esquina, y en el borde una raya.
* **`roll`** (en un BLOQUE, no en un vano): una cortina o una reja delgada que de día está enrollada en su caja
  —la bahía ABIERTA, con sus bombas a la vista; pintada como un vano oscuro no se veía nada— y de noche abajo,
  enrollándose con el MISMO continuo del cielo que apaga las sombras (`nightLevel`; `materials.json → centro.roll.band` dice en qué tramo, para
  que baje en unos segundos y no en hora y media de juego). Lo de adentro que se quiera ver va JUSTO DETRÁS
  de la cortina: la losa de encima tapa desde arriba todo lo que esté más al fondo. **`capText`**: el nombre pintado sobre la tapa,
  sin píldora, como el del DJ sobre su dosel, escalado con el pinhole igual que la tapa — o sobre un faldón
  (`facet`, a la altura `zM`), girado con `rotDeg` cuando el `u` del lote corre al revés de la lectura.
* **ANTES DE MEDIR, AVERIGUÁ HACIA DÓNDE MIRA LA FACHADA.** El primer calco del Matadero ponía su fachada A LO
  LARGO de Calle 10, al final del muro de los círculos, y el salón detrás. Estaba mal y lo decían tres fotos a
  la vez: en el satélite el ático asoma al medio del lado CORTO del salón, con la calle debajo; en la vista
  del portón del costado, el portón y la pilastra de la fachada salen en escorzo al fondo del muro de Calle 10
  —un plano perpendicular a él—; y en la vista de la fachada el muro de Calle 10 baja hacia la cámara por la
  derecha. La fachada CIERRA LA PUNTA DE CALLE 10 mirando al sur. De ahí sale todo lo demás: dos lotes y no
  uno (el salón sobre la avenida, `side: null`; el recinto a lo largo de Calle 10), y el muro del recinto que
  sigue fuera de su lote hasta el portón del costado. Dónde se tocan lo miden los dos marcos contra el mundo
  (`gen_matadero_body.py → U_FACADE`), no un número escrito.
* **`dropParcels`: UN LUGAR PUEDE REEMPLAZAR UNA PARCELA DE OSM.** El cuadro beige de la Antigua Fábrica de
  Hielo (`osm_market_232393978`, un contorno de OSM de 2015 que cruza la avenida) ocupaba el suelo de la nave
  larga y del patio de atrás del Matadero; el autor pidió quitarlo. El emit lo saca del manifest antes de
  medir los lotes, y como corre al final de `world:build`, una reconstrucción que lo vuelva a emitir lo vuelve
  a perder. Su punto de OSM sale por `dropNamed`.
* **EL FONDO SE APRIETA, LA FACHADA NO.** El salón mide 21,5 x 33 m y la tierra entre la avenida y el estero
  llega a 27: el calco aprieta el fondo (y con él cuánto pasa la nave la línea de la fachada) y deja la
  fachada al 92 % y las alturas como en la foto.

**LA MUNICIPALIDAD Y LA CLÍNICA SAN RAFAEL: CALCADAS SOBRE OSM Y VALIDADAS CON LA CÁMARA** (`tools/historic_osm.py`,
`gen_municipalidad_body.py`, `gen_sanrafael_body.py`). Lo que vale para el próximo lugar que OSM sí tiene:

* **La planta es OSM, la aérea se REGISTRA contra OSM** (las cuatro esquinas de la huella o de la propiedad,
  con su residuo en metros: 0,23 y 0,69) y lo que OSM no trae se calca encima. Las huellas de OSM quedan como
  la capa de prueba del `--overlay`; donde no casan con el techo, manda el techo y el `_` lo dice.
* **`90y` EN UNA URL DE STREET VIEW ES EL CAMPO VERTICAL.** Leído como horizontal ninguna pose cuadra (100 px);
  como vertical, 0,8 px. Y **el GPS de un pano yerra metros** (6 en Calle 9): `fit_pose` corrige posición y
  rumbo contra esquinas y pies de pared de OSM. Sin una esquina visible no se ajusta — el del norte de la
  Municipalidad no bajaba de 38 px porque su esquina está detrás del anexo.
* **UNA CUADRA DE VARIOS EDIFICIOS VA EN UN SOLO LOTE** cuando las costuras de varios lotes cortarían edificios:
  la propiedad real se lleva al lote con `GameFit` (una afín por ejes, cada cosa en su sitio, encogida lo justo).
* **LA HUELLA A ESCALA 1:1 SE COME LA CUADRA.** La de la Municipalidad cabía entera en su lote del juego, y por
  eso mismo no quedaban jardines a los lados ni el parqueo de atrás, que son la mitad de lo que se ve de esa
  cuadra. Los jardines van con la afín de la cuadra y el edificio con una semejanza (`BS`, pareja, para no
  deformarlo); el ancho se reparte como lo muestra la aérea, no como el anillo de OSM. Una boca puede dar a la
  calle de ATRÁS del lote (`edge: "u1"`/`"v1"`).
* **UN ÁRBOL CON EL PIE SOBRE OTRO CUERPO NO SE PLANTA** (`flora.js → buildingFit`), y un arbusto del `low` es
  un cuerpo: los almendros de Calle 9 desaparecían sobre la fila de arbustos de la fachada.
* **`capText` SÓLO SOBRE UNA TAPA PLANA**: sobre un techo de faldones el techo se pinta encima y lo tapa. El
  nombre va en la fachada (`decal`).
* **UN GENERADOR DE ASSET CONSTRUYE SU RUTA SIN `ROOT`** (`os.path.dirname(os.path.dirname(__file__))`), como
  el del Matadero: con `ROOT` `tests/test_game_root.py` lo cuenta como un cruce del builder hacia el juego.
* **UN EDIFICIO NO SE PISA CON OTRO** (`gen_sanrafael_body.py → overlaps()`): cada huella se rasteriza sobre la aérea y el
  generador no escribe dos que se monten; lo que se veía «superpuesto» en la Clínica eran pasillos y muros corriendo por
  dentro de los pabellones. Los pasillos techados (`walk`) y el piso manejable se RECORTAN contra lo que ya está parado.
  Una L con un solo techo es `lbody` (seis `facet`): con dos cajas con `roof` la cumbrera de una corre atravesada.
* **EL PORTÓN NO SE ESTAMPA.** Abre a `openM` y cierra pasado `closeM` (el mismo radio de los dos lados),
  cerrado choca como una pared, y se dibuja exagerado porque desde arriba una lámina real es una raya.
  Una boca en la calle de atrás (`edge`) también lleva portón (el de Avenida 2), y el emit quita el poste
  que quede en una boca. `pnpm smoke:gate` contra `vite preview`, con el carro a lo largo de la boca: atravesado no cabe.

**EL VELO DE LA MUNICIPALIDAD: TRASLÚCIDO, NO TRANSPARENTE, Y SÓLO CON EL CARRO DEBAJO**
(`src/render/tunnelVeil.js`, `materials.json → tunnelVeil`; `pnpm smoke:tunnelveil` contra un servidor FRESCO).
El túnel corre bajo el edificio y el lienzo pinta al carro después de los cuerpos, así que sin nada iría
manejando sobre el techo. Lo que había era un CORTE: apenas `state.inMunicipalTunnel` —que ya es verdad en la
rampa— se repintaba el túnel entero encima del edificio y el edificio desaparecía de golpe donde pasa el túnel,
antes de estar debajo. Ahora:

* **el velo empieza cuando la trompa entra bajo la huella** (lo que se levanta `standM` o más), crece con lo
  que el carro se mete (`rampM`) y nunca va más rápido que `fadeS`; el edificio se compone con un alfa que no
  baja de `alpha`. Entra y sale igual, y al salir vuelve a ser macizo;
* **la profundidad se mide contra la UNIÓN de la huella**, un campo de distancias rasterizado una vez. Medida
  bloque por bloque, en cada junta (el cuerpo principal con el tramo del sur, ése con el escalón del suroeste)
  caía a cero con el carro todavía bajo techo, y el velo se iba y volvía: lo cazó la prueba en el sentido
  sur→oeste;
* **el edificio velado se pinta ENTERO en su propio lienzo y se compone con alfa** (`bodies.js → paintVeiled`).
  Cara por cara con `globalAlpha`, cada pared se ve a través del techo: un esqueleto de rayos X, no un edificio
  traslúcido. En la cámara de grabación es lo mismo con una pasada previa de profundidad;
* **debajo del velo va lo que hay bajo el edificio, recortado a su huella** (`drawTunnelUnderside`: el piso
  `floor`, las rampas y el túnel cubierto) y, encima del carro, **la oficina de arriba con su gente**
  (`interiors.municipalidad`, `c2d/interior.js`): treinta y una personas tecleando, hablando en el Concejo, al
  teléfono, llevando papeles. Se pintan ANTES del edificio y dentro del velo, así que se ven semitransparentes
  sin alfa propio. El pasillo de la oficina abierta queda libre a propósito: corre encima del túnel y por ahí
  se ve pasar el carro. Nadie está simulado; todo sale del reloj del render y del índice de cada uno;
* **los toldos de los quioscos también se desvanecen** (`centro.overUnderFadeS`) en vez de saltar al alfa.

## EL MUNDO EN 3D — los mismos pintores, entregando en vez de pintar

`src/render/sink3d.js`, `src/render/three/`, `src/render/cameras/`, `src/game/drone.js`; perillas en
`effects.json → view3d`. Lo que hay hoy y por qué tiene esta forma:

* **EL SUMIDERO 3D.** Todo lo que se levanta pasa por cinco cuellos de botella del lienzo: el aparejo
  (`rig3d.makeRig`), la cola de cuerpos (`bodies.queueBody`, `paintBodyNow`), la gente (`paintPerson3d`), los
  árboles (`flora.paintFlora`) y los faroles (`lights.paintStanding`). Con un sumidero puesto, cada uno ENTREGA lo
  que iba a pintar —en metros, con su receta— y no pinta; sin sumidero es una comparación con null y el lienzo no
  cambia. **Un pintor nuevo que se levanta por uno de esos cinco caminos aparece solo en 3D**; uno que pinta su
  volumen a mano (las escenas de `shapes.js` con `heightM`, la tela de las banderas) todavía sale plano en la
  textura del suelo — ésa es la lista de lo que falta migrar. Los barcos ya salieron de ella: su casco lo entrega
  `vesselRigs.js → hull3d` por el aparejo. Lo que se dibuja plano en el lienzo (el costado, la cubierta, la red de
  un pescador) en 3D no se ve en absoluto, porque la pasada de recolección pinta en un lienzo de un píxel.
* **LA PASADA DE RECOLECCIÓN** (`three/collect.js`) corre el compositor entero (`canvas2d.render(t, marco,
  { collect: true })`) sobre un lienzo de UN píxel alrededor de lo que mira la cámara; termina con el mundo (sin
  gaviotas, monedas, partículas, noche ni HUD). **El recolector** (`three/collector.js`) cachea por clave y firma
  (`Faces.sig`): lo quieto se reusa, lo que se mueve va a un búfer dinámico por cuadro, el vehículo del jugador va
  aparte (`mark("player")`, para esconderlo en primera persona y achicarlo en cámara libre).
* **EL SUELO DE CERCA** (`three/ground.js`): trozos de 80 m pintados con el MISMO compositor como textura, con un
  sumidero que descarta lo que se levanta, los rótulos apagados (`gfx.setLabelsOff`) y, porque el suelo es textura
  de una escena con luz propia, **sin relieve, sin rótulos de calle y sin sombra de nubes** (`world.js`, si hay
  sumidero): una nube quieta horneada en el piso se veía como una mancha negra al caer a 3D.
* **LAS CÁMARAS SON MODOS** (`cameras/index.js`): una pose (ojo, punto que mira, arriba, apertura) o nada (la vista
  del juego). `gamePose(frame)` es la clave de todo: el ojo a `parallax.cameraHeightM` sobre el centro y la apertura
  que encuadra el mismo suelo — **es exactamente la cámara que el pinhole del lienzo dibuja a mano**, así que el
  suelo cae en el mismo píxel y lo alto se levanta igual. El director mezcla el paso entre dos modos y desvanece el
  lienzo mientras la cámara sigue en la pose del juego. **Con el mundo en 3D (`?render=3d`) no hay nada que fundir**
  (`Renderer.js`): la vista del juego y la cámara libre son la MISMA escena, así que la escena se pinta siempre y
  `blend` sólo desvanece la pasada de pantalla (`screenOnly`); despegar de la vista de arriba y volver a ella es un
  movimiento de cámara. La niebla se abre con `free` (`three/index.js`), la misma medida que da al vehículo sus
  proporciones reales: ninguna en la pose del juego, entera en la cámara libre, y se corre más allá del plano lejano
  en vez de quitarse, para que ningún material se recompile al despegar.
* **LO CINEMATOGRÁFICO ES UN DRON** (`src/game/drone.js`, puro como `boat.js`): consignas de velocidad con
  aceleración, respuesta, giro y gimbal limitados, piso sobre el suelo, y un piloto automático que sigue un plan de
  vuelo (puntos con tiempo, alturas sobre el suelo, a qué mirar, `pitchMinDeg` por tramo) dando las mismas
  consignas que una persona con palancas. Si una toma no se siente bien se corrige el plan o la perilla, no la toma.
  El reel del Parque Mora y Cañas (Churchill Tráiler) es su primer vuelo.
* **LA VISTA DEL JUEGO ES EL MUNDO MIXTO** (`3d`, por defecto; desde el 2026-12-19 no hay «automático»). No se
  cambia de motor al entrar al parque —eso trababa el juego un momento—: Three se carga al arrancar y cada cuadro es
  UN pase del lienzo en el que lo ya refinado en 3D se ENTREGA a una escena transparente encima
  (`three/index.js → drawMixed`, cámara `gamePose`) y lo demás se pinta en 2D como siempre. Qué va en 3D lo dicen
  `sink3d.js → claimed3d(kind)` para lo que anda por todo el mapa (`traffic`, `player`, `people`: el pintor entero
  corre con el sumidero puesto) y `sinkAt(x, y)` en los cinco cuellos de botella para lo que se levanta dentro de
  `src/content/render-zones.json` (el Parque Mora y Cañas y la Municipalidad). Migrar algo más a 3D es sumarle un
  tipo o una zona. Las capas, de abajo arriba: `#game-canvas` (el mundo 2D, `worldOnly`), `#game-perspective` (la
  escena) y `#game-over` (la lluvia, las nubes, los destellos de la noche, el minimapa: `overOnly`). **La luz es UNA
  sola** (`render/lightModel.js`, ver «LA LUZ ES UNA SOLA» más abajo): la pasada del mundo termina multiplicando el
  lienzo por el mapa de luz, y la escena se alumbra con la misma luz del cielo y con focos de las lámparas cercanas
  —así un carro bajo un farol recibe su luz y tira su sombra—; las SOMBRAS DE SOL de lo 3D las sigue pintando el lienzo (`sink.flatShadows`: el aparejo en modo sombra,
  la cola de cuerpos con `shadowOnly`, la línea de la gente, el lote de árboles), porque un mapa de sombras con un
  piso que las reciba a pantalla completa costaba ~27 ms por cuadro rasterizando por software. `2d` apaga todo lo 3D,
  deja el lienzo solo y no carga Three. **Qué modo es lo decide la CALIDAD GRÁFICA** (Ajustes → Gráficos, el mismo nivel
  alta/media/baja de `tuning.resolution`): `effects.json → quality.<nivel>` dice `world` (baja = `2d`), la densidad de
  la escena, las nubes, su sombra y las estrellas. NO HAY UN TERCER MODO: la cámara a pie
  y la de grabación (`?capture3d`) son el mismo mundo 3D visto desde el suelo, con el suelo del lienzo como textura.
  Una preferencia vieja (`auto`, `full`) abre `3d`. Sin WebGL2
  se sigue pintando con Canvas. **Lo 3D va siempre encima de lo 2D**: un carro pasa sobre la copa de un árbol 2D o
  bajo un techo 2D; el remedio es migrar ese techo, no ordenar capas. `node tools/smoke-render-zones.mjs` contra
  `vite preview`.
* **LO QUE TODAVÍA SE PINTABA A MANO Y CÓMO SALE A 3D** (`node tools/shot-audit3d.mjs <carpeta>`: por lugar, la vista
  entera y la capa del lienzo sola; lo que en la segunda se levanta es lo que falta). Tres caminos nuevos, además de
  los cinco cuellos de botella: **`R.text`** en el aparejo 3D (`rigMesh.js → onText`) es una calcomanía con las letras,
  siempre encima como en el lienzo (el nombre del DJ); **el toldo a rayas y su estampado** (`roof.stripes`,
  `decal.roof`) se arman en `three/bodies.js` y `three/roofText.js → roofDecalMeshes`; y **una escena con `heightM`**
  le entrega a `frame.volume` (`shapes.js`) lo que se levanta —cada parte con altura ENTERA, más el detalle que se
  pinta después de ella— y `landmarks.js → liftScene` lo apila en láminas de su mismo dibujo. **En el mundo mixto lo
  encolado con `queueBodyLike` sigue en la cola** (`claim`) y se entrega en su turno: pintado al instante, el lote de
  sombras le caía encima (las sillas voladoras). La sombra de las nubes la pinta el pase de encima, con la silueta de
  cada nube de vóxeles (`c2d/skycover.js`).
* **EL CIELO** (`game/sky.js` y su parte pura `game/astro.js`, `render/three/sky3d.js`, `c2d/clouds.js`,
  `render/cloudShapes.js`; perillas en `effects.json → sky`). Con la cámara libre hay bóveda con el degradé de la
  hora, los cerros del golfo, estrellas que giran alrededor del polo, el sol DONDE LE TOCA POR LA FECHA (declinación y
  ecuación del tiempo: el analema; `sky.date` "auto" o `?skyDate=`), la luna con su fase (una esfera alumbrada desde
  el sol: la nueva no se ve) y nubes de VÓXELES; la luz de la escena viene de ese sol o de la luna. Desde arriba las
  mismas nubes cruzan entre la cámara y el mapa, en tres láminas con paralaje, sobre su sombra (`skyCover`, la misma
  retícula), traslúcidas sobre tu vehículo y espesas con tormenta. La hora del juego se lleva al ángulo horario con
  `sky.clock`. `node --test tools/test-sky.mjs`; `node tools/shot-sky.mjs` saca el cielo a una hora y un rumbo.
* **LO QUE EL LIENZO NO DIBUJA Y LA VISTA 3D SÍ** (`three/bodies.js`, medidas en `materials.json → centro.detail3d`):
  un bloque de cuerpo puede traer, además de lo de siempre, `taper` (se angosta: el obelisco, un pedestal en talud),
  `stones` (mampostería de piezas de colores), `railing` (baranda de postes y pasamanos), `drops` (las gotas colgantes
  bajo una losa), `hollow` (un CASCARÓN: cada pared es cara de afuera y de adentro con los huecos de sus vanos
  `through` recortados de verdad, así por los portones de la torre del tanque se ve de lado a lado), y en cada vano
  `shape: "chamfer"`, `frames` (marcos escalonados), `grille` (la reja) y `cornice`. La
  cúpula se cierra en anillos y la celosía del Palacio (`truss`) tiene tirantes. **Un vano sin `edge` va en TODAS las
  paredes**, como en el lienzo — en 3D se saltaba y el tanque no tenía portones. El lienzo pinta lo mismo a su medida
  (`c2d/bodies.js`). Un bloque con `sculpt` (un busto, el paño de una columna, una corona) es una forma, no una caja:
  `bodyGeometry.buildBody` le deja su centro y hacia dónde mira, y `three/sculpture.js` la arma; en bronce, la cara
  pulida (`inkLite`) contrasta con el pelo y la barba. El campo `sculpt.portrait` selecciona una receta de
  `src/assets/avatars.json → heads.recipes`. Igual que en `nativity.cast`, el pelo y la barba son piezas de Tsuru.
  Los NPC, el pesebre y las esculturas usan la misma cabeza del paquete, `avatar3d/heads.js` (`voxel.round`). Para el
  busto, `carveAvatarHead` entrega sólo esa malla y `busts.js` le aplica el bronce. El saco y el cuello están
  en `avatars.json → bust`. Verificar con `pnpm smoke:avatar`.
* **EL VEHÍCULO DEL JUGADOR, EN EL DRON, CON SUS PROPORCIONES** (`vehicles.json → realM`,
  `view3d.cameras.drone.vehicleRealK`): su arte de juego mide siete metros de largo para leerse desde arriba y sus
  alturas son reales, así que de costado era un trineo. En cámara libre largo, ancho y alto se escalan parejo (con la
  exageración de la gente del puerto), y la cabeza del chofer es una BOLA del aparejo (`R.ball`): un disco en el lienzo
  —el mismo polígono de siempre— y una esfera en 3D, donde el disco horizontal no se veía de costado.
* **LAS ASTAS** del parque (`c2d/centro.js → paintPole`) se arman con el aparejo cuando hay sumidero: pintadas a mano en
  el lienzo de recolección, en 3D no salían.
* **UN ÁRBOL EN 3D NO ES UNA BOLA SOBRE UN PALO** (`three/figures.js → treeMesh`). El icosaedro de las copas no llega a
  su radio en vertical (sus vértices de arriba y de abajo quedan a 0,85), así que una copa medida «de `hBase` a
  `hTop`» flotaba casi dos metros sobre el tronco. Hoy el tronco de una frondosa sube hasta el centro de la copa, la
  copa baja hasta la horqueta con una falda de lóbulos y ramas, y lo que tiene que tocar algo se mide con esa
  constante. Las formas peladas (indio desnudo, seco) llevan sus racimos de hojas como en el lienzo —sin ellos eran
  un palo vacío—, y el guanacaste es una sombrilla (`umbrella3d`: tronco corto y grueso, copa ancha y aplanada).
* **LA MOTO SE ACUESTA EN LA CURVA** (`effects.json → vehicle.bank`): el aparejo entero gira alrededor de la línea de las
  ruedas (`makeRig → roll`, también en `three/rigMesh.js`) y las cajas con `steer` giran con el manubrio, las manos del
  chofer incluidas. Con `roll` en 0 el aparejo es el de antes: la hoja del tráfico sale idéntica.
* **EL REMOLINO DE GIRO TAMBIÉN EN 3D**: sus arcos se calculan una vez (`systemShapes.js → turnWindArcs`); el lienzo los
  pinta y la vista 3D los recibe (`collector.swirl`) como cintas blancas traslúcidas a la altura de las ruedas, que se
  achican con el vehículo en sus proporciones reales. El sumidero del suelo de cerca no tiene `swirl` a propósito:
  pintado en el lienzo, el remolino quedaba horneado en la textura del piso.
* **UNA LOSA EN EL AIRE LLEVA CARA DE ABAJO** (`soffit`): en 3D un bloque no tiene piso, y uno elevado sobre columnas
  dejaba ver su interior desde el suelo. Lo que sólo existe en 3D (`only3d`: la panza en chaflán de los pisos del Palacio
  que sobresalen) el lienzo no lo pinta ni le saca sombra: desde arriba es panza.
* **`realM` TIENE QUE LLEGAR AL REGISTRO DEL JUEGO** (`src/game/vehicles.js → VEHICLES`): ese registro se ARMA campo por
  campo desde `vehicles.json`, y sin copiar `realM` la cámara libre nunca supo el tamaño real del vehículo — la moto salía
  en el dron con su arte de juego, de siete metros, chata como un trineo, aunque el código para achicarla existía.
* **Las sombras de sol en 3D** salen del mismo rayo y la misma fuerza que las del lienzo (`sun.js →
  sunDirection3`, `sunlight()`); de noche no hay.
* **LA ACERA SUBE SOBRE LA CALZADA, Y EL CORDÓN ES UNA PARED DE VERDAD** (`three/ground.js`,
  `materials.json → street.depth.kerbM`). Cada trozo del suelo de cerca son DOS pisos de la misma textura: el de arriba
  con la calzada y su caño recortados (`destination-out` del trazo de cada calle a `w + 2·CANO_PX`, lo mismo que el
  lienzo pinta de calle) y el de abajo entero, `kerbM` más abajo; entre los dos, la pared del cordón, por marching
  squares sobre la máscara de la calzada (con los dos casos de silla). Lo que anda por la calzada baja con ella: el
  recolector suma `dropAt` a su suelo, y con eso bajan el jugador, el tráfico y la gente que cruza. El terreno de fondo
  se hunde `kerbM + 0,2` para no asomarse por la calzada, y el piso del túnel baja lo mismo. Puentes, muelles, barro y
  lastre (`flatRoad`) quedan a ras: no tienen cordón. **Y el `roadDepth` del lienzo se apaga con un sumidero puesto**:
  corría la acera de la textura con el pinhole de la cámara del juego, y la calzada hundida dejaba de calzar con ella.
* **LA APERTURA DE ARRIBA ESTÁ TOPADA EN 50°** (`view3d.cameras.game.maxFovDeg`). Con el ojo a los 60 m del pinhole,
  una pantalla vertical pide más de 100°, y con eso lo alto al borde del cuadro se tumba hacia afuera hasta el doble de
  su largo: el tanque se veía alargado. El lienzo topa el corrimiento por objeto (`parallax.maxOffsetPx`) y una cámara
  de verdad no puede, así que el ojo SUBE hasta que la apertura cabe: el suelo encuadra lo mismo y lo alto se inclina
  menos. Con el ojo a cientos de metros, el plano cercano y el mapa de sombras siguen a la altura (`three/index.js`: el
  cercano a la mitad de lo que sobra sobre `TALLEST_M`, la sombra hasta `SHADOW_MAX_M`); sin eso el suelo titila y los
  bordes de la cuadra salen sin sombra.
* **EL PASO ENTRE DOS CÁMARAS GIRA, NO PROMEDIA** (`cameras/index.js → blendPose`): cada pose se vuelve una rotación y el
  paso las mezcla con un slerp. Promediar el «arriba» de dos poses opuestas —un dron que mira al sur contra la vista de
  arriba con el norte arriba— lo hace pasar por cero a mitad de camino, y la imagen salta media vuelta en un cuadro. El
  dron, además, puede arrancar en otra pose que la de la que se viene (`opts.start`): desde la vista de arriba, bajar a
  la velocidad del aparato tomaría veinte segundos, así que arranca abajo y el paso del director lleva la cámara.

## EL TREN AL PUERTO — el segundo juego dentro del juego

Vista lateral, cuatro registros y un motor que los compone. Vive entero bajo
`src/game/railway/` (modelo, sin DOM) y `src/render/railway/` (pintor), con sus
pantallas en `src/ui/screens/RailwayMode.jsx`. **Ya no hay `iframe`**: el MVP
corría como aplicación aparte y se hablaba con el juego por `postMessage`, que
era lo correcto mientras se decidía el motor y dejó de serlo cuando el modo pasó
a correr dentro. Lo que eso compró se ve en dos sitios: el arte del tren es el
mismo en el selector, en el garaje y en la vía, y validar un resultado dejó de
ser un contrato entre ventanas.

**LA FORMA DEL PERFIL ES LA DEL DEM; EL LARGO NO.** Un nivel declara qué
kilómetros del corredor real cubre y cuántos metros de juego dura — 14,34 km de
Pacífico a Belén en 3 km jugables. La compresión horizontal (×4,78) ya multiplica
la pendiente por sí sola: el DEM baja 1,6 % y en juego eso llega al 19 % en la
bajada de la Sabana. `play.verticalExaggeration` es lo poco que se le suma, y se
suma en `game/railway/level.js` para que ningún lector crea que lee metros de la
vía de verdad. **El tablero no es el suelo**: `deckM` es la plataforma (suelo
suavizado, pendiente limitada, cuerda recta sobre cada puente) y `groundM` el
terreno. Que el tren vuele sobre un hueco es LA SEÑAL de que ahí hay una obra.

**UN RIZO NO AVANZA EL CORREDOR.** El kit de fantasía mete su hueco en el eje de
JUEGO y deja el kilometraje quieto, así que el perfil pasa plano por debajo y
una licencia de diseño no altera la cota del corredor. Por eso el mapa
play↔corredor es una lineal a trozos con una meseta por rizo. Y el rizo va
declarado en `loops`, fuera de `structures`: la investigación dice por escrito
que el rizo vertical no pertenece a la vía histórica, así que ninguna vía futura
puede heredarlo por descuido. `tests/test_railway_content.py` exige la nota.

**LA VÍA ES UNA CURVA, NO UN PERFIL.** Casi todo el recorrido es una función de
la x, y por eso daba la tentación de guardarlo como un perfil. El rizo lo
prohíbe: dentro del lazo hay CUATRO alturas para la misma x. Todo se pregunta en
metros recorridos. El ángulo del rizo es analítico y da vuelta entera —derivado
de los vecinos con `atan2` sale acotado a (-π/2, π/2) y el tren se endereza al
pasar la cima— y se interpola por el arco más corto, como `cam.rot` en la ciudad.

**LA VELOCIDAD PUEDE SER NEGATIVA, Y ESO ES CÓMO FALLA UN RIZO.** Sin ella
habría que inventar un estado «rizo fallido» y una animación para él; con ella
el tren se queda sin impulso, vuelve a bajar y uno toma carrera otra vez. Lo que
SÍ es código es el **sostén de pestaña**: en la cima del lazo la vía está
horizontal, la gravedad a lo largo vale cero y la física pura deja pasar un tren
a 0,1 m/s boca abajo. Por debajo de `railGrip·gR` pierde el riel. Y la gravedad
DEL RIZO está declarada aparte (`loops.gravityFactor`) con su medición al lado:
a gravedad real un lazo circular de 20 m pide 124 km/h de entrada y ninguna de
las máquinas documentadas llega, así que el rizo bloquearía el nivel en vez de
premiarlo.

**EL GASTO ES POTENCIA, NO TIEMPO.** `burnPerPull · tirón · velocidad /
powerRefSpeed`, más el ralentí. Subir una cuesta a todo gas cuesta lo que debe y
bajar rodando no cuesta nada — que es lo que hace que el jugador aprenda a
soltar. Con el factor crudo de 0,1 que tuvo primero, la María Cecilia quemaba
7,5 L/s y se quedaba seca en el kilómetro uno.

**EL ARTE ES DATA Y LO PINTA `c2d/shapes.js`**, el mismo intérprete de la ciudad:
el modo hereda el grano, la sombra y las hojas de arte de la casa, y reteñir una
locomotora cuesta una recarga. Tres cosas que el intérprete NO hace y que por eso
se resuelven en `render/railway/paint.js`:

* **`fit` y `repeat` no tienen marco propio.** Sus hijos viven en el marco del
  padre y escribir `x`/`y` en el verbo NO es un error que avise: se ignora, la
  fila arranca en el origen del registro y las ventanas de un coche se van
  marchando fuera de su carrocería. Pasó en cinco de los seis registros de
  material rodante y lo destapó la hoja de arte. Los únicos verbos con ancla
  propia son `scatter` y `orbit`. Hay una prueba.
* **El tamaño de un texto no pasa por el marco** (`font.size` se lee crudo), así
  que cada registro declara sus tamaños EN METROS en `fonts` y la parte los
  nombra con `$`.
* **La rueda no es una parte**: gira con la distancia y la biela con el ángulo
  de la manivela, o sea geometría derivada. El registro dice dónde está cada eje
  y de qué tamaño; su TINTA también es del registro (`wheel`, `tyre`, `hub`,
  `rod`), porque un respaldo escrito en el pintor es un color autorado sin
  superficie de edición.

**EL PAISAJE CRUZA EL NIVEL.** No hay un fondo por nivel: hay escenas, y el
nivel dice en qué kilómetro empieza cada una. **Todas las capas se apoyan en la
misma línea**, entre 0,63 y 0,68 del cuadro: la cámara sigue al tren, así que el
suelo cae siempre cerca de `view.anchorY` y una capa con el horizonte en 0,86
queda entera debajo de la tierra y no se ve nunca — repartidas por el cuadro, la
ciudad y el arbolado de la salida del Pacífico sencillamente no existían. Lo que
las separa es el ALTO de la banda. Y **el fondo se mueve con la altura RELATIVA,
nunca con la `y` del mundo**: el nivel 1 baja cuatro mil píxeles, así que un
`camY` absoluto corre el horizonte fuera del cuadro y el relleno bajo la banda
pinta la pantalla entera de verde.

**LA ÉPOCA ES UN BAÑO SOBRE EL CUADRO TERMINADO** (`railway-art.json → eras`,
`render/railway/era.js`). La campaña va de 1898 a hoy y un tramo de vapor no
puede verse igual que uno del 200-3122; autorar dos paletas por escena serían
dieciocho juegos de colores que se despegan el día que alguien retiñe uno. Son
cuatro rellenos a pantalla completa y ningún lienzo auxiliar — `saturation`,
`multiply`, `overlay` y una viñeta — y `moderno` no tiene `wash`, así que sale
del paso en la primera línea y no cambia un píxel.

**EL FONDO DEL VALLE ES LA `y` MÁXIMA.** En este marco -y es arriba, así que
buscar el cauce con un `min` pone el agua a la cota MÁS ALTA del tramo, por
encima del tablero — y el tren cruza por debajo del río. Es exactamente lo que
se vio.

**`drawRailway` NO TOCA LA TRANSFORMACIÓN NI BORRA EL LIENZO**: el dueño de la
superficie es quien llama. Reponiendo `setTransform` ahí, el pintor ignoraba el
`translate` y el `clip` de la hoja de arte y pintaba los ocho tramos encima del
mismo rincón. Misma lección que ya tiene escrita `paintAt`.

Compuertas: `pnpm smoke:railway` (la partida entera en Node: las seis máquinas
llegan, los tres rizos se pasan, el depósito aprieta y entrar frenado al rizo
grande devuelve el tren), `pnpm shot:railway` (la hoja de arte, contra un
SERVIDOR FRESCO como las otras que importan módulos fuente), `pnpm smoke:screens`
y `tests/test_railway_content.py`.

## inventory.json

`pnpm inventory` writes a machine-readable index at repo root: world counts
(roads by class, buildings, landmarks by type, customers, districts, stages),
element catalogs (vehicles, surfaces, districts, stages, landmarks, customers),
and a **module map** (`src/` file → exports + line count). Read it to understand
the game's contents without reading the code. Refresh after world/module changes.

## The world editor (private, separate repo)

`world-editor/` is a separate Vite app and Git repository, ignored here. It is
becoming the authoring tool for everything the game shows: world, screens, copy,
translations, assets. Its roadmap **carries its own state** in
`world-editor/docs/ENGINE_PLAN.md` — take the first `NEXT` row and move it in the
same commit; `world-editor/CLAUDE.md` holds the rules for working there.

What it already authors from this repo's side: `src/i18n/<lang>.json` (catalogs
are data; adding a language is a JSON file plus one `LANGUAGES` entry),
`src/ui/themeTokens.json` (the design-token registry the editor builds its form
from), and `content.json`'s `ui` block (`theme` → CSS custom properties,
`strings` → overrides layered over i18n). `pnpm smoke:theme` and
`pnpm smoke:sponsor` guard those paths.

## Conventions

- **Before changing CONTENT, read "¿esto ya es data?" at the top of this file.**
  If a registry owns it, edit the registry; if it is still hardcoded, migrate it
  first and prove the migration separately.
- After changing the world or any module, run `pnpm inventory`.
- After changing anything in `churchill/world/enums/`, run `pnpm vocabulary` and
  `pnpm test` — the client's copy is generated from it and committed.
- Keep `src/game/vehicles.js` and `src/game/surfaces.js` free of DOM/`window` so
  Node (the inventory script) can import them.
- **THE WORLD'S LENGTHS ARE METRES** — `src/assets/world-units.json`, read by
  the builder (`px(m)` in `config.py`) and the game (`src/domain/units.js`).
  A px constant is only true at the scale it was tuned at, and this world has
  been rescaled three times; each time, numbers that meant something silently
  came to mean something else (the civic centre stopped existing once). It
  holds the raster cell, la cuadrícula, the tile, the acera depths, the camera,
  the channel's sounding pitch and each vessel's deck. Add a length there when
  two runtimes must agree about it; a margin inside one drawing recipe is not
  that. `tests/test_world_units.py` checks every derivation against the shipped
  manifest, so a changed metre value that does not match the built world fails.
- The camera zoom is responsive: `computeZoom` in `src/render/camera.js` frames
  `camera.viewWidthM` (160 m) across the viewport, clamped by
  `camera.minScreenPxPerM` (5.5) — the **floor is a magnification and scales
  INVERSELY with the world's scale**, and it binds on every screen under 880 CSS
  px, i.e. every phone. Framing is a RENDERER concern (no world rebuild needed);
  `meta.cuadsPerView` is advisory. It used to be `CUADS_PER_VIEW · CUAD`, which
  let the BUILDER's block-detection grid decide what the player saw.
- **A run has a clock or it does not** (`src/game/timers.js`): `timeLeft ===
  UNTIMED` (null) for Recorrer and the tutorial, and everything that spends or
  scores time goes through `addTime`/`timeRemaining`. Do not re-introduce a
  large sentinel, and do not branch on mode names to decide — that list was
  kept in three places and one of them was already wrong.
- Don't hand-edit `src/world2d/` (manifest or tiles) — regenerate with
  `pnpm world:build`, then `python3 tools/world_snapshot.py verify` (or `save`
  if the change was intended).
- **A full build is ~28 MINUTES, so smoke it first.** `PLANAR_BBOX` exists for
  this: `PLANAR_BBOX="-84.8600,9.9700,-84.8200,9.9820" pnpm world:build` runs
  the WHOLE pipeline over a centro-sized window in about a minute. It always
  ends `[poi] BUILD INCOMPLETE — unresolved: …` because the clip drops every POI
  outside the window, and it never reaches `write_world`, so **it cannot touch
  `src/world2d/`** — which is exactly what makes it safe to run against a dirty
  tree. What you are reading it for is a `Traceback`. A `NameError` in
  `decorate` is 25 minutes into a full build and one minute into a smoke.

  **Y UNA COMPUERTA DE AUTORÍA PUEDE MATAR EL SMOKE EN LA ETAPA CERO.** El
  empalme de la Calle del Arreo vive en el noreste y `link_roads` FALLA el build
  cuando no resuelve — correcto en la corrida completa, fatal en una recortada,
  porque corre en `extract_world`, la PRIMERA de nueve etapas: un smoke sobre el
  centro moría antes de llegar a ninguna de las que uno quería probar. Por eso
  existe `PLANAR_CLIPPED`: fuera de la ventana el empalme se OMITE con un WARN y
  en la corrida completa sigue siendo un fallo duro. Cualquier compuerta nueva
  sobre un elemento autorado tiene que preguntárselo.

  **Y ESE MISMO «never reaches `write_world`» ES SU PUNTO CIEGO.** Nada de lo que
  vive en `write_world` o en `pipeline/emit.py` está cubierto por el smoke: un
  `ctx.dims.W` en vez de `ctx.dims.w` costó una corrida COMPLETA para reventar en
  el último minuto, después de 33 de trabajo bueno. Si el cambio toca el emit,
  pruébalo A MANO antes de pagar la corrida — construir el campo y rebanarlo por
  tile es un script de veinte líneas. Y **no envuelvas el build en
  `cmd > log; echo $?`**: el `echo` sale 0 y tapa el fallo, así que el build
  «terminó bien» y no había mundo.

  **Y LA CORRIDA COMPLETA DURA MÁS QUE CUALQUIER LLAMADA DE HERRAMIENTA: HAY QUE
  LANZARLA DESPRENDIDA.** Bash topa a 600 000 ms (10 min) y `run_in_background`
  no levanta ese tope — sólo evita que uno se quede esperando. El 2026-08-23 una
  corrida murió en la línea 953 de su log, a mitad de pipeline, exactamente a los
  diez minutos. Va en su propia sesión para que nada aguas arriba la coseche:
  `subprocess.Popen([sys.executable, "-u", "tools/build_world.py"], …,
  start_new_session=True)`, el pid a un archivo, y un Monitor que vigile **las
  dos salidas** — `kill -0 $PID` para el final y un grep de
  `Traceback|MemoryError|Killed` para el fallo. Un filtro que sólo casa el éxito
  se queda callado ante un cuelgue, y el silencio se ve igual que «sigue
  corriendo». Ojo también con `pgrep -f build_world.py`: casa además el shell que
  la envuelve, así que mirá en `ps aux` cuál es el proceso que de verdad quema
  CPU antes de concluir que se trabó.

  **Y ANTES DE PAGARLA: PROBÁ EL ARREGLO CONTRA EL MUNDO YA EMITIDO.** Los tiles
  publicados SON el ráster que el build midió, así que una función del builder se
  puede volver a correr encima de ellos con un shim de cuatro métodos
  (`cell`, `cell_of`, `in_bounds`, `at`). Así se probaron los dos arreglos del
  2026-08-23 sin una corrida de más: `measure_channel` (media caña mínima 0 → 36,
  120 estaciones mejores y 0 peores) y `trace_land_contours` (6/6 sondas del
  arenal dentro de la silueta). Convierte «arrancá 50 minutos y esperá» en una
  medición.
- After a world rebuild, refresh BOTH derived artifacts: `pnpm inventory` and
  `python3 tools/gen_lotes.py`. The lote catalog went stale for a week once —
  it listed sponsorable footprints that no longer existed.
- Verify game changes by actually running the app, not just building. The
  render loop is one try-less call chain, so ONE ReferenceError in it kills the
  frame and everything after the throw silently vanishes — car, HUD, debug
  overlay — while the last painted frame stays on screen. It reads as a freeze
  and `pnpm build` cannot see it (Rollup only WARNS about an import of a deleted
  export). `node tools/smoke.mjs http://localhost:8799/` against a
  `vite preview` boots the game, drives it and fails on any page error; it has
  caught this exact class of bug four times — most recently an import of
  `drawFisher` deleted from `estero.js` while a call to it remained.
- **Changing ART is not covered by any smoke — diff the pixels.**
  `node tools/shot-vehicles.mjs <out.png> http://localhost:8734/` (the DEV
  server, so the module under test can be imported directly) draws all nine
  vehicles with BOTH painters — the silhouette as a ground shadow, the sprite on
  top — and `node tools/png-diff.mjs before.png after.png [diff.png]` compares
  them, writing every changed pixel as magenta. This is how `vehicles.json` was
  proved: 310 500 px, 0 changed. Do NOT compare file sizes — the two PNGs of a
  562-pixel regression differed by 10 bytes, which is deflate noise. And a
  delta-1 channel difference is still a difference worth explaining: that one
  was `fillRect` vs `beginPath+rect+fill`, which are not the same rasteriser on
  fractional coordinates.
- The smokes are `smoke` (the loop is alive), `smoke:boat` (the water medium),
  `smoke:penalties` (la tanda de entrada a salida),
  `smoke:crossing` (every buoy is ON WATER, and she can be driven down the
  channel at speed), `smoke:night` (the lit city: it forces the weather AT
  START — writing `state.weather` by hand lasts ONE frame because
  `updateDayCycle` rewrites it from the day clock — waits for it to stick, and
  checks the frame actually has bright spots, because timing a path proves it
  runs and not that it does anything), plus `smoke:theme` / `smoke:sponsor`.
  **A SMOKE TEST CAN GO GREEN FOR THE WRONG REASON.** `smoke_boat`'s "downtown
  street" coordinate went stale in a rescale and became OPEN WATER, so its
  land-is-a-wall leg was testing a boat at sea — and it still passed, because the
  hull was tuned so badly it could not reach a quarter of its top speed on water
  either. Two bugs cancelling, green for months. When a check asserts something
  about a PLACE, assert the place too. For the same reason `smoke_crossing` walks
  the camera down the route and uses `W.tileResident(x, y)`: `surfaceAt` answers
  0 (**water**) for a tile that has not streamed in, so a naive sweep would pass
  on faith over every buoy it had not waited for.
- **UNA HERRAMIENTA QUE CARGA EL JUEGO LLAMA `onboard(page)` ANTES DEL PRIMER `goto`**
  (`tools/lib/onboarded.mjs`). Desde que el juego pide el nombre y arma el personaje, un
  navegador limpio arranca en los mensajes del puerto y después en el perfil
  (`src/game/profile.js`, `progression.json → onboarding`), y una herramienta que espera la
  portada se queda ahí — se lee como «el juego no carga». `churchill_intro_seen_v1` solo
  ya no alcanza. Las que entran con `?editorPlay=1` no pasan por la bienvenida, pero lo
  llaman igual para que la regla sea una. `smoke-screens` NO lo llama: prueba la bienvenida.
- Changelogs live in `docs/changelog/`, one file per release date, named
  `YYYY-MM-DD.md` (nothing else) — Spanish, ready-to-post copy up top and a
  `## 🧾 Changelog` section below it.
- **UNA PUBLICACIÓN SE ENTREGA CON SU TEXTO, Y ES UN SOLO TEXTO PARA FACEBOOK E
  INSTAGRAM** (`docs/publications/YYYY-MM-DD-<tema>.md`). Cuando se prepara algo
  para redes —capturas, afiche, brochure, video— el texto se escribe en el mismo
  trabajo, sin esperar a que lo pidan: una pieza sin texto no está lista para
  publicar. Va primero, bajo `## Texto (Facebook e Instagram)`, en un bloque
  ` ```text ` que se copia tal cual, y se muestra también en la respuesta. Lo que
  hace que el mismo texto sirva en las dos redes:
  * **texto plano** — ni `**`, ni `#`, ni enlaces markdown: las dos redes pegan
    los asteriscos literales. Los emojis hacen de viñeta;
  * **la primera línea es el gancho y se entiende sola**: las dos cortan ahí con
    «más»;
  * **el enlace escrito entero** (`churchill.jcampos.dev`) con «(enlace en el
    perfil)», porque en un texto de Instagram no se puede tocar;
  * **de 3 a 6 hashtags al final**, los mismos en las dos, `#LaRutaDelChurchill`
    siempre; y **menos de 2 200 caracteres**, el tope de Instagram;
  * **sólo lo que se ve jugando**, con la voz del juego: voseo, como su interfaz.
  Debajo van la pieza, su procedencia y cómo se hizo, y la fila en la tabla de
  `docs/publications/README.md`. Las publicaciones anteriores al 2026-11-14
  conservan sus tres largos (📱/📘/🧾); no se reescriben.
