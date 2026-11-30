# La Municipalidad y la Clínica San Rafael

Reel de dos lugares nuevos del puerto, grabado dentro del juego.

## Texto (Facebook e Instagram)

```text
🏥🏛️ Dos esquinas nuevas del puerto ya se pueden recorrer.

La Municipalidad de Puntarenas, en el antiguo edificio del OIJ, ya está en La Ruta del Churchill: su fachada escalonada sobre Calle 9, la entrada con su nombre, los jardines, el parqueo de atrás y la bandera ondeando en su mástil.

Al lado del Paseo de los Turistas llegó la Clínica San Rafael:
🧱 Urgencias y la arcada del Paseo, con su techo de teja
🌿 los patios, los pabellones amarillos y los pasillos techados
🧸 el CEN-CINAI con su patio de juegos
🪨 el tramo de Calle 9 en adoquín hexagonal
🚗 y tres portones que se abren solos cuando llegás

Todo lo del video se grabó dentro del juego: en moto, rodeando la Muni hasta su parqueo y cruzando la clínica de portón en portón. Las mapeamos con imágenes satelitales, vistas de calle y fotos de cerca de cada pasillo.

¿Cuál de las dos reconociste primero? Contanos en los comentarios. 👇

Recorré el puerto en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #PuertoDePuntarenas #CostaRica #HechoEnCostaRica
```

## La pieza

- **Reel vertical** 1080 × 1920, 42 s, con la pista techno del tráiler, dos tomas de la moto grabadas en el juego (`logs/drive-reel.mjs`): `trailer/publicaciones/clinica-municipalidad/Reel_Clinica_y_Municipalidad.mp4` (fuera de git, como el resto de `trailer/`), y en el sitio de publicaciones (`trailer/publicaciones/sitio/dist`, ficha `#post-reel-clinica-municipalidad`) con el texto para descargar.
- **Procedencia**: once capturas del juego (`logs/live-shots-v.mjs`, sin HUD, de día y de noche) sobre la rama `feature/clinica-municipalidad`.
- **Cómo se hizo**: el proyecto de Remotion del reel de El Cocal, copiado a `trailer/publicaciones/clinica-municipalidad/reel/` con sus capturas y textos; `npx remotion render src/index.jsx ClinicaMunicipalidad`.
