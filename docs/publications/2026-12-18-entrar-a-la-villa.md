# Cómo entrar a la Villa Navideña

## Texto (Facebook e Instagram)

```text
🎄 ¿Viste la Villa en el reel? Podés llegar manejando o entrar directo a pie.

🛵 Desde la ciudad, elegí Recorrer → La ciudad. Escogé tu vehículo y manejá hasta el Parque Mora y Cañas. Frená junto al parque y tocá «Bajarte a recorrer el parque» o presioná E en el teclado. Si llevás un pedido, entregalo primero.

🚶 ¿Querés ir directo a las luces? Elegí Recorrer → Villa Navideña. Ya estás en el parque, a pie y sin elegir vehículo.

🔔 Cuando llegués, tocá la campana. ¿De qué color se iluminó la Villa?

🎮 Jugá en churchill.jcampos.dev (enlace en el perfil).

#LaRutaDelChurchill #Puntarenas #VillaNavideña #ParqueMoraYCañas
```

## Después del reel «Seguí el tambor»

- [Carrusel para Facebook e Instagram](https://churchill-publicaciones.chepelcr.chatgpt.site/#post-entrar-a-la-villa). Cuatro láminas de 1080 × 1350 en orden numérico.
- [Historias](https://churchill-publicaciones.chepelcr.chatgpt.site/#post-historias-villa). Cuatro láminas de 1080 × 1920 en el mismo orden. Al compartir la cuarta, agregá una etiqueta de enlace a https://churchill.jcampos.dev/ con el texto «Entrá a jugar».
- [Archivos de imagen](img/2026-12-18-entrar-a-la-villa/). La primera lámina muestra Recorrer, la segunda elige La ciudad, la tercera explica cómo bajarse y la cuarta muestra el acceso sin vehículo.

## Cómo se hizo

Los menús y la entrada a pie se capturaron en español en el juego. La prueba sitúa el vehículo en la entrada sur para mostrar el botón de bajarse. El carrusel, la vista aérea y el árbol son los cuadros 0563, 0808 y 0664 de la [toma limpia](estilos-de-la-villa.md), guardados como carrusel.jpg, parque.jpg y arbol.jpg en capturas. Las guías destacan los botones y usan el emblema, Bungee y Space Grotesk del juego.

Desde la raíz del juego, regenerá las láminas con las capturas incluidas.

```sh
node docs/publications/source/2026-12-18-entrar-a-la-villa/armar.mjs
```

Para repetir la prueba y las capturas de los menús, prepará una compilación de desarrollo con `GITHUB_REF=refs/heads/development pnpm build`, servila con `pnpm preview --port 8799` y ejecutá `node docs/publications/source/2026-12-18-entrar-a-la-villa/capturar.mjs` antes de regenerar las láminas.
