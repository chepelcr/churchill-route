# Viaje a Iriria — la montaña rusa de la feria

Reemplaza al Gusanito. Sale del tablado, sube a un cerro en una isla propia frente a la feria y vuelve por el bosque, el río y
la cascada. Datos: `src/render/c2d/feriaAssets.json → iriria`; vía `src/game/coasterTrack.js`; terreno `src/domain/isle.js`;
dibujo `src/render/c2d/iriria.js`; sonido `src/game/rideSounds.js`.

## El recorrido

La isla es tan larga como la feria. El tren (1,6 km) la recorre entera: sube con cadena, cruza un **túnel de luz** al entrar al cerro, da
una **vuelta completa**, cruza por dentro del cerro de oro y vuelve entre la sabana, el bosque seco y el manglar, pasando
varias veces por encima y por debajo de su propia vía. A pie se llega a todo lo demás por dieciséis senderos que nunca pisan la
vía: van por túneles, puentes de tronco y un **puente colgante** de cerro a cerro.

- **El cerro de oro** es hueco: discos, ranas, aves, lagartos y vasijas de oro, y vetas en la peña; jardín al fondo, balcones a tres alturas. El **Churchill Perdido** está en un balcón al que
  se entra por fuera, detrás de unas lianas; se ve de lejos desde el tren.
- **El otro cerro** guarda un bosque nuboso por dentro. Arriba, la casa cónica, su pocita y, afuera, una fogata.
- **La gruta** queda detrás de la cascada: se entra por una boca a su costado, se ve caer el agua desde adentro, y el sendero sigue por el bosque de
  adentro hasta una escalera de caracol que sale en el medio de la casa.
- El tren entra al cerro por un túnel de luz; el río y la cascada son de agua.

## Los ecosistemas

| en el juego | la fuente |
|---|---|
| Bosque nuboso: robles y gigantes con musgo, bromelias, neblina, el puente colgante | <https://en.wikipedia.org/wiki/Monteverde_Cloud_Forest_Reserve>, <https://www.nathab.com/blog/costa-ricas-monteverde-cloud-forest> |
| Páramo en lo más alto | <https://en.wikipedia.org/wiki/Talamanca_Paramo>, <https://www.mobot.org/mobot/research/paramo_ecosystem/costarica-panama.shtml> |
| Sabana y bosque seco: guanacaste, pochote, indio desnudo, jícaro | <https://en.wikipedia.org/wiki/Enterolobium_cyclocarpum> |
| La variedad de ecosistemas del país | <https://www.undp.org/sites/g/files/zskgke326/files/migration/cr/undp_cr_EstadodelaBiodiversidad_19.pdf> |
| Chicharras de día, grillos de noche | <https://birdnote.org/node/13645> |
| Quién sale de noche (martilla, tarántula, culebras) | <https://www.gondwanaecotours.com/trip-tips-costa-rica/wildlife/nocturnal-wildlife/>, <https://www.twoweeksincostarica.com/night-walk-monteverde/>, <https://www.aaa.com/tripcanvas/thing-to-do/monteverde-cloud-forest-night-wildlife-experience-23968P2> |
| Esperanzas y mamíferos del bosque seco | <https://vozdeguanacaste.com/en/discover-10-fantastic-species-in-the-guanacaste-conservation-area/>, <https://revistas.ucr.ac.cr/index.php/rrbt/article/view/3589> |

Las horas de la lechuza, el cuyeo, los congos y el pájaro campana son de conocimiento general: no salen de esas páginas.

## De dónde sale cada cosa

| en el juego | la fuente |
|---|---|
| La casa cónica de la cumbre, con sus pilares y su única puerta | La casa grande bribri (Ù sulë̀) es un modelo del universo: el techo es el cielo y las estrellas son las puntas de los bejucos que lo amarran. TEC, <https://repositoriotec.tec.ac.cr/bitstreams/07ea96ba-9d80-42d7-96a7-a1324e1458ff/download>; UNED, «Etnobotánica del Ù-sulë́», <https://revistas.uned.ac.cr/index.php/cuadernos/article/view/2840> |
| Que el lugar sea una isla | El territorio descrito como isla rodeada de mar (TEC, la misma) |
| El nombre | Iriria, la niña tierra, se volvió la tierra fértil. UNA, <https://repositorio.una.ac.cr/bitstreams/94cdb697-7a90-47b0-a0b6-1938250120fb/download>; <https://en.wikipedia.org/wiki/Talamancan_mythology> |
| La danta que va adelante del tren, y los animales sueltos | Duwàlök, rey y dueño de los animales, cura a la danta herida. UCR, <https://cian.fcs.ucr.ac.cr/images/Libros/Tradicion_oral_indigena_costarricense_11.pdf> |
| Los murciélagos colgados en la cueva | Quedaron así por lo que cuenta la historia de Iriria (UNA, la misma) |
| Las góndolas del teleférico | La jícara, un recipiente de uso cotidiano; su labrado es geometría del juego, no copia de una pieza |
| La caverna de oro: piezas martilladas (los discos) y de bulto, y el amarillo rojizo de algunas | El martillado y la cera fundida, las dos técnicas del Museo del Oro Precolombino: <https://delfino.cr/2023/11/volver-al-museo-del-oro-precolombino-un-viaje-al-pasado-y-bajo-tierra>. La tumbaga, aleación de oro y cobre: <https://link.springer.com/article/10.1007/s13632-025-01230-1>. Las ranas, las aves, los lagartos y los discos con cuentas son motivos conocidos de ese arte, de conocimiento general |
| Los cacaotales | El cacao en la tradición bribri (UNA y UCR, las mismas) |

Las páginas se encontraron por buscador y se leyeron en sus resúmenes: desde el entorno donde se hizo esto no se podían abrir.

## Lo que NO se representa, y por qué

- **Sibö**, ni como figura ni como nombre: es sagrado y esto es un juego mecánico.
- **Los objetos de los awapa** (bastones, piedras, maracas) ni un ritual.
- Palabras en bribri como adorno: sólo el nombre propio Iriria.

Los triángulos y rayas de los carros son geometría del juego, no copia de una pieza. Las piezas de oro de la caverna también: ninguna
reproduce una del museo, no se recogen ni se venden, y no se dice de qué pueblo son.

**Pendiente de revisión** con gente del territorio bribri (por ejemplo, las asociaciones de desarrollo de Talamanca) antes de
usar la atracción como pieza de promoción cultural.
