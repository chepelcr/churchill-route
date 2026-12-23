# Viaje a Iriria — la montaña rusa de la feria

Reemplaza al Gusanito. Sale del tablado, sube a un cerro en una isla propia frente a la feria y vuelve por el bosque, el río y
la cascada. Datos: `src/render/c2d/feriaAssets.json → iriria`; vía `src/game/coasterTrack.js`; terreno `src/domain/isle.js`;
dibujo `src/render/c2d/iriria.js`; sonido `src/game/rideSounds.js`.

## El recorrido

Estación → curva sobre el mar → cuesta con cadena hasta la cumbre → caída por el acantilado → **a través de la cascada** →
el río → una cueva → lomas entre ceibas y cacao → la estación.

## De dónde sale cada cosa

| en el juego | la fuente |
|---|---|
| La casa cónica de la cumbre, con sus pilares y su única puerta | La casa grande bribri (Ù sulë̀) es un modelo del universo: el techo es el cielo y las estrellas son las puntas de los bejucos que lo amarran. TEC, <https://repositoriotec.tec.ac.cr/bitstreams/07ea96ba-9d80-42d7-96a7-a1324e1458ff/download>; UNED, «Etnobotánica del Ù-sulë́», <https://revistas.uned.ac.cr/index.php/cuadernos/article/view/2840> |
| Que el lugar sea una isla | El territorio descrito como isla rodeada de mar (TEC, la misma) |
| El nombre | Iriria, la niña tierra, se volvió la tierra fértil. UNA, <https://repositorio.una.ac.cr/bitstreams/94cdb697-7a90-47b0-a0b6-1938250120fb/download>; <https://en.wikipedia.org/wiki/Talamancan_mythology> |
| La danta que va adelante del tren, y los animales sueltos | Duwàlök, rey y dueño de los animales, cura a la danta herida. UCR, <https://cian.fcs.ucr.ac.cr/images/Libros/Tradicion_oral_indigena_costarricense_11.pdf> |
| Los murciélagos colgados en la cueva | Quedaron así por lo que cuenta la historia de Iriria (UNA, la misma) |
| Los cacaotales | El cacao en la tradición bribri (UNA y UCR, las mismas) |

Las páginas se encontraron por buscador y se leyeron en sus resúmenes: desde el entorno donde se hizo esto no se podían abrir.

## Lo que NO se representa, y por qué

- **Sibö**, ni como figura ni como nombre: es sagrado y esto es un juego mecánico.
- **Los objetos de los awapa** (bastones, piedras, maracas) ni un ritual.
- Palabras en bribri como adorno: sólo el nombre propio Iriria.

Los triángulos y rayas de los carros son geometría del juego, no copia de una pieza.

**Pendiente de revisión** con gente del territorio bribri (por ejemplo, las asociaciones de desarrollo de Talamanca) antes de
usar la atracción como pieza de promoción cultural.
