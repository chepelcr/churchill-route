# Villa Navideña del Parque Mora y Cañas

El carrusel de la villa mide 10,4 m de diámetro. Tiene seis venados, dos trineos y doce espejos con lámparas. La feria conserva sus monturas habituales.

| Modelo de día | Modelo de noche |
| --- | --- |
| ![Paños rojos, pedrería y trineo](modelo-dia.jpg) | ![Faldón iluminado y arcos de luz](modelo-noche.jpg) |

Estas dos vistas aíslan el modelo del juego. Los espejos usan las vistas interiores de las cuatro monturas para simular el reflejo según la posición de la cámara, la rotación y el movimiento vertical. Quedan fuera de ese reflejo los pasajeros y el paisaje.

## En el juego

| Elección de plaza | Embarque |
| --- | --- |
| ![Plazas libres y ocupadas](asientos.png) | ![Vista general nocturna](carrusel.png) |
| ![Paseo diurno en un venado blanco](venado.png) | ![Trineo de noche](trineo.png) |

Las capturas muestran pruebas de desarrollo en Chromium. La vista móvil se emuló a 844 × 390. El precio es de 25 Churchillmonedas por dos vueltas. Si hay otro embarque en curso, el jugador conserva la reserva hasta que termine. Al elegir un trineo con la silla de ruedas, se retira la banca y el costado se abre.

Los once visitantes participan en un circuito independiente de la cámara. En cada parada baja un pasajero si hay suficientes a bordo. Cuando hay fila, una plaza libre gira hasta la entrada. Los pasajeros pueden seguir por los senderos hasta el pesebre, dejar una postal o visitar el taller de faroles.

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
```

| Verificación | Resultado observado |
| --- | --- |
| Simulación de 420 segundos sin jugador | 13 subidas, 13 bajadas y 5 visitantes distintos frente al pesebre |
| Recorrido | Taller y buzón visitados, sin puntos fuera del piso permitido ni plazas duplicadas |
| Embarque del jugador | Cinco viajes completos con los tres tonos de venado, el trineo y el trineo accesible |
| Cobro | Un solo cargo por viaje, ninguno por saldo insuficiente, asiento inválido u ocupado |
| Geometría y equipo | 8 pruebas aprobadas |
| Pruebas generales | 671 aprobadas y 3 omitidas |
| Juego compilado | Arranque y conducción sin excepciones de página |

## Referencias de la primera implementación

Se conservan las capturas anteriores del [carrusel de cuatro plazas](carrusel-anterior.png), el [correo navideño](correo.png) y el [tamborilero](tamborilero.png) para comparar las versiones.
