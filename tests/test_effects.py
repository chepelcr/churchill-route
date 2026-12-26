"""EL REPERTORIO DE EFECTOS — `src/assets/effects.json` and its painters.

A vehicle used to be a shape and nothing else. What it DID — the wake astern,
the swirls off a hard turn, the shadow it throws, the way a hull heels into a
bend, the wind at speed — was welded into `drawPlayer` as `if (afloat)`, so an
editor-authored boat got a car's treatment and there was no way to say
otherwise. The effects are a repository now: the ALGORITHM stays in the
renderer, the SELECTION and every number belong to the vehicle.

That split only holds if three things are checked, and none of them is visible
in review:

  * **an effect a vehicle names must have a painter.** Otherwise it silently
    does nothing — the exact failure `PierStyle` shipped for a week (four
    `malecon` piers falling through to `concrete`).
  * **a painter must be in the registry.** Art with no value to select it is
    drift too, which is why `SignKind` deliberately holds ten kinds when the
    build emits six.
  * **every parameter a painter READS must be defined.** A missing one is
    `undefined`, which in this arithmetic is `NaN`, which draws nothing at all —
    no error, no warning, and a pixel diff of an animated effect is noise, so
    nothing else would catch it.

The paint ORDER is asserted too. It is the registry's key order, not each
vehicle's, and it is load-bearing: the swirls and the wash go down first and the
shadow lies over them.
"""
import json
import os
import re
import unittest

from churchill.world.config import ROOT

EFFECTS = os.path.join(ROOT, "src", "assets", "effects.json")
VEHICLES = os.path.join(ROOT, "src", "assets", "vehicles.json")
ACTORS = os.path.join(ROOT, "src", "assets", "actors.json")
ENTITIES = os.path.join(ROOT, "src", "render", "c2d", "entities.js")
CANVAS2D = os.path.join(ROOT, "src", "render", "canvas2d.js")
SHAPES = os.path.join(ROOT, "src", "render", "c2d", "shapes.js")
SYSTEM_SHAPES = os.path.join(ROOT, "src", "render", "c2d", "systemShapes.js")
SHADOWS = os.path.join(ROOT, "src", "render", "c2d", "shadows.js")
SUN_DIRECTION = os.path.join(ROOT, "src", "render", "sun.js")

#: Where each effect's painter lives, and the marker its body starts at. The
#: scan is scoped per painter rather than run over the whole file on purpose:
#: `drawArcadeCoin(c, t)` also names its argument `c`, and a blanket sweep for
#: `c.<name>` would demand the coin's `palette` be an effect parameter.
PAINTERS = {
    # These painters are shared with the editor's animated labs. The runtime
    # wrappers in entities/canvas2d provide state; the canonical algorithm —
    # and therefore every parameter read — lives in systemShapes.js.
    # El remolino se calcula una vez (`turnWindArcs`) y lo pintan el lienzo y la vista 3D.
    "turnWind": (SYSTEM_SHAPES, "export function turnWindArcs(", "\n}"),
    "wake": (SYSTEM_SHAPES, "export function paintWake(", "\n}"),
    # La sombra no trae perillas: es la de todos (`c2d/shadows.js`), con la silueta del vehículo.
    "shadow": (ENTITIES, "function paintBoatShadow(", "\n}"),
    "heel": (SYSTEM_SHAPES, "export function applyVehicleHeel(", "\n}"),
    # La inclinación de una moto o una bici no pinta: da dos ángulos que el
    # aparejo aplica (`rig3d.makeRig → roll`, las cajas con `steer`).
    "bank": (SYSTEM_SHAPES, "export function vehicleBank(", "\n}"),
    "speedLines": (SYSTEM_SHAPES, "export function paintSpeedLines(", "\n}"),
    # Los faros son DOS pintores porque los usan tres cosas distintas: el
    # jugador por la vía de efectos, y el tráfico y las lanchas llamando
    # directo — un carro del tráfico no tiene registro de vehículo del que
    # escoger un efecto, y aun así tiene que alumbrar.
    "headlights": (SYSTEM_SHAPES, "export function paintHeadlights(", "\n}"),
}

#: Params whose name ends in `Note` are prose for whoever opens the file, and
#: the `_`-prefixed keys are the file's own commentary. Neither is read.
def is_param(name):
    return not name.startswith("_") and not name.endswith("Note")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def code(path):
    """Source with comments stripped.

    These files DOCUMENT what they replaced — the comment where
    `DELIVERY_BAG_MOUNTS` used to stand names it, and the note above
    `paintVehicle` quotes the `key === "tuktuk"` chain it deleted. That history
    is the most useful thing in the file and a scan that reads it as a relapse
    would push somebody to delete it."""
    src = read(path)
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    return re.sub(r"^\s*//.*$", "", src, flags=re.M)


def body(effect_id):
    path, start, end = PAINTERS[effect_id]
    src = read(path)
    i = src.index(start)
    j = src.index(end, i + len(start))
    return src[i:j]


class RegistryTests(unittest.TestCase):
    def setUp(self):
        self.reg = json.loads(read(EFFECTS))
        self.veh = json.loads(read(VEHICLES))["vehicles"]
        self.effects = {k: v for k, v in self.reg["vehicle"].items() if not k.startswith("_")}

    def test_every_effect_a_vehicle_names_exists(self):
        for key, v in self.veh.items():
            for eid in (v.get("effects") or {}):
                self.assertIn(eid, self.effects,
                              f"vehicle '{key}' asks for effect '{eid}', which the "
                              f"repository does not have — it would silently do nothing")

    def test_every_effect_has_a_painter(self):
        for eid in self.effects:
            self.assertIn(eid, PAINTERS,
                          f"effect '{eid}' is offered but no painter implements it; "
                          f"selecting it in the editor would change nothing")

    def test_every_painter_is_offered(self):
        for eid in PAINTERS:
            self.assertIn(eid, self.effects,
                          f"'{eid}' is implemented but not in the repository — art "
                          f"with nothing to select it is drift too")

    def test_every_parameter_a_painter_reads_is_defined(self):
        """The one that cannot be seen in review or in a pixel diff.

        A parameter the painter reads and the registry does not define is
        `undefined`; every use here is arithmetic, so it becomes `NaN` and the
        effect draws NOTHING — no error, no warning.
        """
        for eid, effect in self.effects.items():
            params = {k for k in (effect.get("params") or {}) if is_param(k)}
            used = set(re.findall(r"\b(?:c|cfg|config)\.([A-Za-z_]\w*)", body(eid)))
            missing = used - params
            self.assertEqual(missing, set(),
                             f"effect '{eid}' reads {sorted(missing)}, which its "
                             f"`params` do not define — they resolve to NaN")

    def test_no_parameter_is_dead(self):
        # The other direction: a knob in the editor that moves nothing is a lie
        # to whoever turns it.
        for eid, effect in self.effects.items():
            params = {k for k in (effect.get("params") or {}) if is_param(k)}
            used = set(re.findall(r"\b(?:c|cfg|config)\.([A-Za-z_]\w*)", body(eid)))
            dead = params - used
            self.assertEqual(dead, set(),
                             f"effect '{eid}' offers {sorted(dead)}, which its painter "
                             f"never reads — a knob that moves nothing")

    def test_the_paint_order_is_the_registrys(self):
        """Swirls and wash first, the shadow over them — as shipped.

        A vehicle's `effects` map is a SELECTION, not a z-order, so this order
        has to live in one place. `vehicleEffects` walks the registry.
        """
        order = [k for k in self.reg["vehicle"] if not k.startswith("_")]
        under = [k for k in order if self.effects[k].get("layer") == "under"]
        self.assertLess(under.index("turnWind"), under.index("shadow"))
        self.assertLess(under.index("wake"), under.index("shadow"))

    def test_the_media_still_make_sense(self):
        # A `medium` on an effect is advisory — nothing enforces it at runtime —
        # so this is the enforcement: a hull should not be throwing tyre swirls.
        for key, v in self.veh.items():
            for eid in (v.get("effects") or {}):
                media = self.effects[eid].get("medium")
                if not media:
                    continue
                self.assertIn(v["medium"], media,
                              f"'{key}' is a {v['medium']} vehicle carrying '{eid}', "
                              f"which is for {media}")

    def test_a_part_that_steers_belongs_to_a_vehicle_that_banks(self):
        """`steer` en una caja de `body3d` sólo se mueve si el vehículo lleva `bank`: en otro sería un dato
        que no hace nada. Y una moto que se acuesta sin nada que gire con el manubrio se ve rígida."""
        for key, v in self.veh.items():
            steers = [b for b in (v.get("body3d") or []) if b.get("steer")]
            banks = "bank" in (v.get("effects") or {})
            if steers:
                self.assertTrue(banks, f"'{key}' tiene piezas con `steer` y no lleva el efecto `bank`")
            if banks:
                self.assertTrue(steers, f"'{key}' se acuesta en la curva pero nada gira con su manubrio")
                self.assertEqual(v.get("kind"), "bike", f"'{key}': sólo una de dos ruedas se acuesta en la curva")

    def test_every_vehicle_has_a_shadow(self):
        # Not decoration: without one a vehicle floats with nothing under it,
        # and the shipped game gave every vehicle a shadow unconditionally.
        for key, v in self.veh.items():
            self.assertIn("shadow", v.get("effects") or {},
                          f"'{key}' throws no shadow")


class CargoTests(unittest.TestCase):
    def setUp(self):
        self.reg = json.loads(read(EFFECTS))["cargo"]
        self.veh = json.loads(read(VEHICLES))["vehicles"]
        self.actors = json.loads(read(ACTORS))
        self.entities = code(ENTITIES)

    def test_every_cargo_style_a_vehicle_uses_is_implemented(self):
        # The three identity drawers moved with the rest of the actor art.  The
        # effect registry owns selection/mount, actors.json owns the visible
        # form, and the renderer only implements the finite placement verbs.
        styles = {key for key in self.actors["cargo"] if not key.startswith("_")}
        forms = self.actors["forms"]
        placements = set(re.findall(r'^  "([\w-]+)":',
                                    self.entities.split("const CARGO_PLACERS = Object.freeze({", 1)[1], re.M))
        self.assertTrue(placements, "CARGO_PLACERS no longer parses")
        for key, v in self.veh.items():
            style = (v.get("cargo") or {}).get("style")
            if style is None:
                continue
            self.assertIn(style, self.reg, f"'{key}' carries an unknown cargo '{style}'")
            self.assertIn(style, styles, f"cargo style '{style}' has no JSON asset")
            cargo = self.actors["cargo"][style]
            self.assertIn(cargo["form"], forms, f"cargo style '{style}' has no form")
            self.assertIn(cargo["placement"], placements,
                          f"cargo style '{style}' has no placement implementation")

    def test_the_renderer_no_longer_knows_a_vehicle_by_name(self):
        """`DELIVERY_BAG_MOUNTS` and the key dispatch were the last of it.

        Four per-vehicle mount points sat in the renderer while every other
        per-vehicle fact had moved to `vehicles.json`, and `drawCarriedCargo`
        branched on `key === "pickup"`.
        """
        # the DECLARATION, not the word — the comment where it used to stand
        # still names it, and that history is the point of the comment.
        self.assertNotRegex(self.entities, r"const DELIVERY_BAG_MOUNTS\s*=")
        self.assertNotRegex(self.entities, r'key === "\w+"',
                            "the cargo dispatch is branching on a vehicle key again")

    def test_the_fallback_style_exists(self):
        self.assertIn(self.reg["_fallback"], self.reg,
                      "the fallback cargo names a style the registry does not have")


class PartMotionTests(unittest.TestCase):
    """The verbs a single part may carry — the feria's, shared."""

    def setUp(self):
        self.reg = json.loads(read(EFFECTS))["partMotion"]
        self.shapes = read(SHAPES)

    def test_every_documented_verb_is_interpreted(self):
        for verb in (v for v in self.reg if not v.startswith("_")):
            self.assertRegex(self.shapes, rf"part\.{verb}\b",
                             f"`{verb}` is documented as a part motion but "
                             f"shapes.js never reads it")

    def test_turns_not_radians(self):
        # A power-of-two turn times TAU is exact in binary floating point; a
        # catalog holding `0.7853981633974483` is a rounding of a quarter turn.
        self.assertIn("TAU", self.shapes)
        self.assertIn("turns", self.reg["_units"].lower())

    def test_motion_is_free_for_a_part_that_has_none(self):
        # Every existing catalog draws pixel for pixel as before BECAUSE a part
        # with no motion takes no save/restore. If this becomes unconditional,
        # the four art sheets are no longer proof of anything.
        self.assertIn("if (moved) {", self.shapes)
        self.assertIn("if (moved) g.restore();", self.shapes)


class SunShadowRegistry(unittest.TestCase):
    """LA SOMBRA SIGUE AL SOL, y sus números viven acá.

    Antes eran **19 desplazamientos fijos** en cuatro archivos —cada peatón, los
    barcos, la boya, el banco, la caseta, el ferry, la placa de un hito y todo
    edificio con `ctx.translate(4, 4)`— y ninguno sabía qué hora era.
    """

    def setUp(self):
        self.doc = json.loads(read(EFFECTS))
        self.sun = self.doc["sunShadow"]
        self.heights = self.doc["buildingHeight"]

    def test_the_shadow_limit_preserves_the_solar_bearing(self):
        elevation = self.doc["sky"]["light"]["minElevationDeg"]
        self.assertTrue(0 < elevation < 90)
        self.assertGreater(self.sun["figureHeightM"], 0)
        self.assertTrue(0 < self.sun["horizonFade"] <= 1)
        self.assertNotIn("squashY", self.sun)

    def test_a_noon_shadow_is_harder_than_a_dusk_one(self):
        self.assertGreater(self.sun["alphaAtNoon"], self.sun["alphaAtDusk"])
        self.assertLessEqual(self.sun["alphaAtNoon"], 1.0)

    def test_one_backend_free_module_owns_the_2d_and_3d_sun(self):
        """The dome and both renderers must use the same sun.

        The shared module may read the live clock and its data registry; it may
        not depend on Canvas, Three, the DOM, or a browser global. That keeps it
        usable by either renderer and by deterministic diagnostics.
        """
        solar = read(SUN_DIRECTION)
        self.assertIn("export function sunDirection3", solar)
        for forbidden in ('from "three"', "/c2d/", "window.", "document."):
            self.assertNotIn(forbidden, solar,
                             f"la autoridad solar volvió a depender de {forbidden}")
        shadows = read(SHADOWS)
        self.assertIn('import { sunShadow2 } from "../sun.js"', shadows)
        self.assertNotIn('import { sunVector }', shadows,
                         "Canvas sigue calculando un segundo sol por su cuenta")

    def test_the_map_projects_the_sky_in_world_axes(self):
        """East and south map to X and Z in Three. Both signs reverse on the ground."""
        solar = read(SUN_DIRECTION)
        self.assertIn("sunPosition(u)", solar)
        self.assertIn("skyLight(sun)", solar)
        self.assertIn("heightM * pxPerM / ray.z", solar)
        self.assertIn("dx: -ray.x * scale", solar)
        self.assertIn("dy: -ray.y * scale", solar)
        self.assertIn("alpha: ray.shadowAlpha", solar)
        shadows = read(SHADOWS)
        self.assertIn("return sunShadow2(heightM, PX_PER_M)", shadows)
        three = read(os.path.join(ROOT, "src", "render", "three", "index.js"))
        self.assertIn("positionSun(camera.position.x + toX * pull, fz, camera.position.z + toZ * pull, ray)", three)
        self.assertIn("positionSun(FX, gz, FZ, ray)", three)

    def test_every_shadow_shares_one_ink_and_one_strength(self):
        """UN SOLO SISTEMA DE SOMBRAS. El sol era uno, pero cada cosa traía su tinta y su fuerza (de 0,2 a 0,55), y una docena
        ni seguía al sol. Nadie más que `shadows.js` decide de qué color es una sombra, y un registro no puede volver a traerla."""
        c2d = os.path.join(ROOT, "src", "render", "c2d")
        for name in sorted(os.listdir(c2d)):
            if not name.endswith(".js") or name == "shadows.js":
                continue
            src = code(os.path.join(c2d, name))
            for bad in (r"\bwithShadowLayer\b", r"\bshadowInk\s*\(", r"alpha\s*\*\s*\w+(\.\w+)*\.shadow(Alpha|K)\b",
                        r"(fill|stroke)Style\s*=\s*\w+(\.\w+)*\.\w*[sS]hadow\b", r"(fill|stroke)Style\s*=\s*`rgba\([\d, ]+,\s*\$\{[^}]*\b(sun|sh|s)\.alpha"):
                self.assertNotRegex(src, bad, f"{name} pinta una sombra por su cuenta: usá `castShadow`")
            if name not in ("floraTop.js", "floraShapes.js", "sceneShapes.js", "shapes.js"):   # un árbol suelto, y los intérpretes que no conocen el juego
                self.assertNotRegex(src, r"globalAlpha\s*=[^;]*\b(sun|sh|sun\w*)\.alpha", f"{name}: una sombra con su propia transparencia se suma a la de al lado")
        ink = f"rgb({self.sun['color']})"
        allowed = {"structure.ferry.shadow", "structure.pierHut.shadow", "scenes.greenSpace.palette.shadow", "scenes.faro.parts.shadow"}
        assets = os.path.join(ROOT, "src", "assets")
        files = [os.path.join(assets, f"{n}.json") for n in ("materials", "world-props", "lights", "actors")]
        files += [os.path.join(ROOT, "src", "content", "football.json"), os.path.join(c2d, "feriaAssets.json")]

        def walk(node, path):
            if isinstance(node, list):
                for item in node:
                    yield from walk(item, path)
            elif isinstance(node, dict):
                for key, value in node.items():
                    here = f"{path}.{key}" if path else key
                    if key in ("shadow", "shadowInk", "shadowAlpha", "shadowK") and isinstance(value, (str, int, float)):
                        yield here, value
                    yield from walk(value, here)
        for file in files:
            for here, value in walk(json.loads(read(file)), ""):
                if here in allowed or here.endswith("preview.shadowAlpha") or value == ink or here in ("hull.shadow", "coins.shadow"):
                    continue
                self.fail(f"{os.path.basename(file)}: {here} = {value!r} — la tinta y la fuerza de la sombra son de `effects.json → sunShadow`")

    def test_two_shadows_that_meet_are_one(self):
        """Donde dos sombras se juntan no se oscurece dos veces: el cuadro las junta en una hoja opaca y la compone una vez."""
        c2d, main = os.path.join(ROOT, "src", "render", "c2d"), read(os.path.join(ROOT, "src", "render", "canvas2d.js"))
        self.assertLess(main.index("openShadows(ctx"), main.index("drawWorld2D(view"))
        self.assertLess(main.index("drawPlayer(state.p"), main.index("closeShadows(COLLECT"))
        self.assertIn("skyMask(ctx, view, t)", main)
        for name in os.listdir(c2d):
            if name.endswith(".js"):
                # la forma va en el lienzo que `castShadow` entrega, no en el de quien la pide
                self.assertNotRegex(code(os.path.join(c2d, name)), r"castShadow\(g, \(\) =>", name)

    def test_the_colour_is_a_triple_because_the_painter_builds_the_alpha(self):
        self.assertRegex(str(self.sun["color"]), r"^\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*$")

    def test_the_height_bands_are_ordered_and_end_open(self):
        """Una banda fuera de orden le da a una huella grande la altura de una
        chica, y sin la banda abierta el mercado no tiene altura ninguna."""
        bands = self.heights["bands"]
        areas = [b["maxAreaM2"] for b in bands]
        self.assertIsNone(areas[-1], "la última banda tiene que quedar abierta")
        finite = [a for a in areas if a is not None]
        self.assertEqual(finite, sorted(finite), "las bandas no están ordenadas por área")
        storeys = [b["storeys"] for b in bands]
        self.assertEqual(storeys, sorted(storeys),
                         "una huella más grande no puede dar menos plantas")

    def test_a_windowless_building_is_lower(self):
        """Sin ventanas emitidas es un galpón: ancho y bajo."""
        self.assertLess(self.heights["windowlessScale"], 1.0)
        self.assertGreater(self.heights["windowlessScale"], 0)

    def test_the_nineteen_fixed_offsets_are_going_away(self):
        """El `translate(4, 4)` de todo edificio del mundo era el más visible."""
        # sin comentarios: el propio archivo EXPLICA que antes era `translate(4, 4)`,
        # y buscarlo en crudo encuentra esa frase. Octava vez en este repo.
        def source(path):
            return re.sub(r"^\s*//.*$", "", read(path), flags=re.M)
        src = source(os.path.join(ROOT, "src", "render", "c2d", "structures.js"))
        self.assertNotIn("ctx.translate(4, 4)", src,
                         "la sombra de un edificio volvió a ser un desplazamiento fijo")
        ents = source(os.path.join(ROOT, "src", "render", "c2d", "entities.js"))
        self.assertIn("sunShadow(record.heightM", ents,
                      "la sombra del actor tiene que derivarse de su altura y del sol")
        self.assertIn("shadowDx: sh.dx", ents)
        self.assertIn("shadowDy: sh.dy", ents)
        actor_data = read(ACTORS)
        self.assertIn('"x": "$shadowDx"', actor_data,
                      "la silueta JSON no está consumiendo el vector solar")
        self.assertIn('"y": "$shadowDy"', actor_data,
                      "la silueta JSON no está consumiendo el vector solar")


class GroundAndSkyLayerTests(unittest.TestCase):
    """EL RELIEVE Y LAS NUBES — las dos capas que se leen como «no funciona».

    Comparten un modo de fallo y por eso comparten prueba: **las dos dibujan
    poco a propósito**, así que una perilla que falta no se ve como un error
    sino como una capa apagada. `undefined` en esta aritmética es `NaN`, y `NaN`
    no dibuja nada — sin excepción y sin advertencia.

    Y las dos tienen un umbral que NO es una optimización sino el límite de su
    dato o de su diseño: `minTileReliefM` (un tile que no varía ocho metros no
    tiene ladera; las curvas del IGN vienen cada 2 m) y `phaseLight.night` (de
    noche no hay sol que proyecte una sombra de nube). Si alguien los pone en
    cero, esta prueba lo dice.
    """

    doc = json.load(open(EFFECTS))
    RELIEF = os.path.join(ROOT, "src", "render", "c2d", "relief.js")
    SKY = os.path.join(ROOT, "src", "render", "c2d", "skycover.js")

    def _reads(self, path, holder):
        source = open(path).read()
        source = re.sub(r"^\s*//.*$", "", source, flags=re.M)
        return set(re.findall(rf"{holder}\.(\w+)", source))

    def test_every_knob_the_relief_reads_is_defined(self):
        for key in self._reads(self.RELIEF, "R"):
            self.assertIn(key, self.doc["terrainShadow"],
                          f"c2d/relief.js lee `{key}` y `terrainShadow` no lo trae — "
                          f"undefined es NaN y NaN no dibuja nada, en silencio")

    def test_every_knob_the_clouds_read_is_defined(self):
        for key in self._reads(self.SKY, "SKY"):
            self.assertIn(key, self.doc["skyCover"],
                          f"c2d/skycover.js lee `{key}` y `skyCover` no lo trae")

    def test_no_relief_knob_is_dead(self):
        reads = self._reads(self.RELIEF, "R")
        for key in self.doc["terrainShadow"]:
            if key.startswith("_"):
                continue
            self.assertIn(key, reads, f"`terrainShadow.{key}` no lo lee nadie")

    def test_no_cloud_knob_is_dead(self):
        reads = self._reads(self.SKY, "SKY")
        # `paintBlobs` consume la receta entera (tile, density, r, inks), así que
        # esas cuatro las lee el verbo compartido y no este archivo.
        shared = {"tile", "density", "r", "inks"}
        for key in self.doc["skyCover"]:
            if key.startswith("_"):
                continue
            self.assertIn(key, reads | shared, f"`skyCover.{key}` no lo lee nadie")

    def test_the_flat_peninsula_is_discarded_by_a_real_threshold(self):
        """El arenal es plano DE VERDAD (2,15 m de rango en el tile del Centro).

        Sin este umbral la interpolación entre curvas del IGN da pendientes
        locales del 7,7 % sobre terreno llano, y sombrearlas costaba 2,3 ms de
        cuadro en todo el puerto por dibujar algo que nadie ve.
        """
        self.assertGreater(self.doc["terrainShadow"]["minTileReliefM"], 2.15,
                           "el umbral tiene que descartar el tile del Centro")

    def test_a_cloud_needs_a_sun(self):
        self.assertEqual(self.doc["skyCover"]["phaseLight"]["night"], 0,
                         "de noche no hay sol que proyecte una sombra de nube")
        self.assertGreater(self.doc["skyCover"]["phaseLight"]["sunny"], 0)


class BootTests(unittest.TestCase):
    """EL ARRANQUE (`effects.json → view3d.preload`): la espera extra es corta."""

    def setUp(self):
        self.view = json.loads(read(EFFECTS))["view3d"]

    def test_the_boot_never_waits_long(self):
        self.assertGreater(self.view["preload"]["viewPx"], 0)
        self.assertLessEqual(self.view["preload"]["extraMaxS"], 4,
                             "quien va a Historia no paga una espera larga por la feria")


class Looks(unittest.TestCase):
    """El revelado, el espejo del mar y cómo responde cada material a la luz: una perilla que falta entra al sombreador como 0."""

    def setUp(self):
        with open(os.path.join(ROOT, "src/assets/effects.json"), encoding="utf-8") as fh:
            self.fx = json.load(fh)
        self.v = self.fx["view3d"]
        self.code = {}
        three = os.path.join(ROOT, "src/render/three")
        for name in os.listdir(three):
            if name.endswith(".js"):
                with open(os.path.join(three, name), encoding="utf-8") as fh:
                    self.code[name[:-3]] = fh.read()

    @staticmethod
    def knobs(d):
        return {k for k in d if not k.startswith("_")}

    def test_the_post_knobs_are_defined_and_alive(self):
        for part, knobs in self.v["post"].items():
            if part.startswith("_"):
                continue
            used = set(re.findall(rf"\bP\.{part}\.(\w+)", self.code["post"]))
            if part == "mist":
                used |= set(re.findall(r"\bM\.(\w+)", self.code["index"])) & {"clear", "dusk", "night", "storm"}
            self.assertEqual(used, self.knobs(knobs), part)

    def test_the_mirror_knobs_are_defined_and_alive(self):
        used = set(re.findall(r"\bM\.(\w+)", self.code["mirror"])) | set(re.findall(r"view3d\.mirror\.(\w+)", self.code["index"]))
        self.assertEqual(used, self.knobs(self.v["mirror"]))

    def test_every_material_response_is_worn(self):
        text, reads = "\n".join(self.code.values()), set(re.findall(r"\bK\.(\w+)", self.code["look"]))
        for k in self.knobs(self.v["look"]["kinds"]):
            self.assertIn(f'"{k}"', text)
            self.assertEqual(self.knobs(self.v["look"]["kinds"][k]) - reads, set(), k)

    def test_the_low_quality_pays_for_none_of_it(self):
        self.assertFalse(any(self.fx["quality"]["baja"].get(k) for k in ("post", "ao", "reflect")))
