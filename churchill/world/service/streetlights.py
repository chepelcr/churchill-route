"""EL ALUMBRADO PÚBLICO — postes a lo largo de las calles, sembrados.

De noche esta ciudad se ve apagada, y la razón es concreta: la noche es un
lavado plano de 45 % azul sobre el cuadro entero (`C.tint`) más un viñeteado.
No hay ni una fuente de luz, así que no hay nada que ese lavado no cubra.

Este servicio pone los postes. El compositor del cliente los convierte en pozos
de luz de verdad — la oscuridad pasa a ser una CAPA que las lámparas perforan,
en vez de una manta encima de todo.

**LAS LÁMPARAS VAN POR TILE, NUNCA GLOBALES.** Los `signs` son globales porque
son ~470 y la lógica de buses los indexa una vez; las lámparas son MILES. Una
lista global las cargaría todas para dibujar las doce que se ven, que es
exactamente lo que el streaming por tile existe para no hacer. Van con los
árboles y las huellas.

**Y UN REGISTRO ES DIMINUTO A PROPÓSITO**: `{x, y, ang, type}`. Qué es una
lámpara —el núcleo, el halo, el radio, el mástil, la cabeza— ya lo dice
`src/assets/lights.json`; repetirlo por poste multiplicaría el peso del mundo
por nada. El mundo pesa 16,7 MB y esto es lo que decide si la cobertura completa
es viable.
"""
import math

from ..config import (ACERA_CELLS, CLS_ACERA, CLS_LAND, GRID_CELL,
                      LAMP_ROAD_CLASSES, LAMP_SPACING_M, px)
from ..logging import log


def _lamp_offset(width):
    """Cuán afuera de la línea central se para el poste: media calzada más la
    acera. El mismo cálculo que sienta una parada, y por la misma razón — un
    poste dibujado donde pasa el carro es un poste en media calle."""
    return width / 2 + ACERA_CELLS * GRID_CELL * 0.5


#: DÓNDE PUEDE PARARSE UN POSTE. La acera, ante todo; tierra también, porque
#: una manzana sin acera trazada sigue siendo el borde de la calle. Nada más — y
#: en particular NO la calzada, que es el bug que esto cierra.
LAMP_GROUND = (CLS_ACERA, CLS_LAND)


def lit_by_towers(stadiums, landmarks):
    """Las cuadras con torres de luz propias: el contorno (acera incluida) de cada
    estadio cuyo hito trae `towers`."""
    out = []
    for s in stadiums:
        near = min((lm for lm in landmarks if lm.get("type") == "stadium"),
                   key=lambda lm: math.hypot(lm["x"] - s["cx"], lm["y"] - s["cy"]), default=None)
        if near and near.get("towers") and math.hypot(near["x"] - s["cx"], near["y"] - s["cy"]) < px(20):
            out.append(s["outline"])
    return out


def _within(x, y, pts, reach):
    """¿Está (x, y) dentro del polígono plano `pts`, o a menos de `reach` de su borde?"""
    inside, near = False, False
    n = len(pts) // 2
    for i in range(n):
        ax, ay = pts[2 * i], pts[2 * i + 1]
        bx, by = pts[2 * ((i + 1) % n)], pts[2 * ((i + 1) % n) + 1]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            inside = not inside
        dx, dy = bx - ax, by - ay
        k = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / ((dx * dx + dy * dy) or 1)))
        near = near or math.hypot(x - ax - k * dx, y - ay - k * dy) <= reach
    return inside or near


def off_stadium_blocks(lamps, outlines):
    """EN LA CUADRA DE UN ESTADIO SÓLO HAY TORRES DE LUZ. El alumbrado de su propia
    acera quedaba metido bajo las graderías; el de la acera de enfrente se queda."""
    reach = ACERA_CELLS * GRID_CELL * 0.5
    kept = [lamp for lamp in lamps if not any(_within(lamp["x"], lamp["y"], o, reach) for o in outlines)]
    if len(kept) != len(lamps):
        log("luz", f"{len(lamps) - len(kept)} postes fuera de las cuadras con torres de luz")
    return kept


def place_streetlights(roads, raster=None, kind="warm"):
    """Un poste cada `LAMP_SPACING_M` metros de calzada, alternando de acera.

    Alternar los lados es lo que hace que una calle se lea alumbrada en vez de
    tener una fila de postes de un solo lado: en un pueblo real el vano entre
    dos postes de la misma acera es el doble del que uno ve.

    **Y EL SUELO DECIDE, NO LA GEOMETRÍA.** La primera versión caminaba cada
    polilínea por su cuenta y ponía un poste cada tantos metros al costado — lo
    que en un cruce pone el poste EN MEDIO DE LA INTERSECCIÓN, porque los
    extremos de dos calles coinciden ahí y cada una ofrece su propio costado.
    Calcular «¿estoy cerca de un cruce?» a partir de la lista de vías es
    exactamente el tipo de derivación que el ráster ya contesta: se le pregunta
    qué hay bajo el poste y si no es acera ni tierra, no hay poste. Es la misma
    regla que usa todo lo demás que se para en este mundo.
    """
    spacing = px(LAMP_SPACING_M)
    lamps = []
    rejected = 0
    for road in roads:
        if road.get("cls") not in LAMP_ROAD_CLASSES:
            continue
        pts = road.get("pts") or []
        if len(pts) < 4:
            continue
        off = _lamp_offset(road.get("w") or 0)
        # `carry` lleva la distancia sobrante de un segmento al siguiente, para
        # que el espaciado sea a lo largo de la CALLE y no por segmento: sin él
        # cada vértice reinicia la cuenta y las curvas quedan con racimos.
        carry = 0.0
        side = 1.0
        for i in range(0, len(pts) - 2, 2):
            x0, y0, x1, y1 = pts[i], pts[i + 1], pts[i + 2], pts[i + 3]
            dx, dy = x1 - x0, y1 - y0
            length = math.hypot(dx, dy)
            if length < 1e-6:
                continue
            ux, uy = dx / length, dy / length
            t = spacing - carry
            while t < length:
                lx = round(x0 + ux * t - uy * off * side)
                ly = round(y0 + uy * t + ux * off * side)
                t += spacing
                side = -side
                if raster is not None:
                    col, row = raster.cell_of(lx, ly)
                    if not raster.in_bounds(col, row) or raster.at(col, row) not in LAMP_GROUND:
                        rejected += 1
                        continue
                lamps.append({
                    "x": lx, "y": ly,
                    "ang": round(math.atan2(uy, ux), 3),
                    "type": kind,
                })
            carry = (carry + length) % spacing
    log("luz", f"{len(lamps)} postes de alumbrado cada {LAMP_SPACING_M:.0f} m "
        f"sobre {len(LAMP_ROAD_CLASSES)} clases de vía; "
        f"{rejected} descartados por no caer en acera ni tierra "
        f"(la boca de un cruce, sobre todo)")
    return lamps
