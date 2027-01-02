"""EL SONIDO — `src/assets/audio.json` and `src/game/audio.js`.

The sound effects use oscillators and a shared noise buffer. The holiday
playlist uses recordings. What moved on 2026-08-14 is the part a person
tuning by ear wants to change — the step list of each one-shot, the numbers each
continuous voice is tuned to, and (new) the mixer.

**THE MIXER IS THE INTERESTING PART.** Until this commit there was exactly ONE
gain node in the whole game, the master, so mixing was not something you could
do badly — it was something you could not do at all. Ambience could not be set
quieter than the SFX. The buses ship at 1.0 because a gain of 1 in series is
arithmetically transparent, so their existence changes nothing until somebody
moves one.

Audio cannot be diffed the way a sprite sheet can, so the proof here is
structural: every recipe's steps are compared against the literals the module
used to hold, and the two recipes that KEEP their code are asserted to still be
code rather than quietly half-migrated.
"""
import json
import os
import re
import struct
import subprocess
import unittest

from churchill.world.config import ROOT

AUDIO_JSON = os.path.join(ROOT, "src", "assets", "audio.json")
AUDIO_JS = os.path.join(ROOT, "src", "game", "audio.js")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def git_show(path, must_contain=()):
    """The most recent version of a file that still contained `must_contain`.

    Not `HEAD:` — the migration has been committed, so HEAD no longer holds the
    literals this compares against. Walking back for the last version that did
    keeps the check meaningful, and it degrades to a skip rather than a failure
    once that scrolls out of reach: it is a migration check, not a permanent
    contract.
    """
    log = subprocess.run(["git", "-C", ROOT, "log", "--format=%H", "-n", "40", "--", path],
                         capture_output=True, text=True).stdout.split()
    for sha in log:
        src = subprocess.run(["git", "-C", ROOT, "show", f"{sha}:{path}"],
                             capture_output=True, text=True).stdout
        if all(m in src for m in must_contain):
            return src
    return ""


def parse_calls(src):
    """[(kind, {k: v})] for every tone()/noiseHit() call in a chunk of source."""
    calls = []
    for m in re.finditer(r"\b(tone|noiseHit)\(\{([^}]*)\}\)", src):
        args = {}
        for k, v in re.findall(r"(\w+):\s*([^,}]+)", m.group(2)):
            v = v.strip().strip('"')
            try:
                args[k] = float(v) if "." in v or "e" in v.lower() else int(v)
            except ValueError:
                args[k] = v
        calls.append((m.group(1), args))
    return calls


class MixerTests(unittest.TestCase):
    def setUp(self):
        self.doc = json.loads(read(AUDIO_JSON))
        self.js = read(AUDIO_JS)

    def test_the_buses_ship_transparent(self):
        """A bus at 1.0 is arithmetically transparent.

        This is what lets the mixer land without re-tuning the game by ear —
        and if somebody changes a default here, they are changing the shipped
        balance, which this makes them do on purpose.
        """
        for bus, spec in self.doc["mixer"]["buses"].items():
            if bus.startswith("_"):
                continue
            self.assertEqual(spec["gain"], 1.0,
                             f"bus '{bus}' does not ship transparent; the mix in "
                             f"the tuning notes assumes every bus is at unity")

    def test_every_bus_a_recipe_or_voice_names_exists(self):
        buses = {b for b in self.doc["mixer"]["buses"] if not b.startswith("_")}
        for rid, spec in self.doc["recipes"].items():
            if rid.startswith("_"):
                continue
            self.assertIn(spec["bus"], buses,
                          f"recipe '{rid}' plays on bus '{spec['bus']}', which does "
                          f"not exist — it would fall back to the master and be "
                          f"unmixable")
        for vid, spec in self.doc["voices"].items():
            if vid.startswith("_") or "bus" not in spec:
                continue
            self.assertIn(spec["bus"], buses, f"voice '{vid}' names a missing bus")

    def test_the_graph_is_voice_bus_master(self):
        self.assertIn("g.connect(master)", self.js,
                      "the buses must hang off the master, which is what mute and "
                      "the volume slider drive")
        self.assertIn("buses.sfx || master", self.js,
                      "a one-shot must fall back to the master if the buses have "
                      "not been built — `play` can be called before unlock")


class RecipeTests(unittest.TestCase):
    """Every step list, against the literals the module used to hold."""

    def setUp(self):
        self.doc = json.loads(read(AUDIO_JSON))
        self.old = git_show("src/game/audio.js",
                            ("menu_move:", "noiseHit({", "const RECIPES = {"))
        self.js = read(AUDIO_JS)

    def old_recipe(self, name):
        i = self.old.index(f"  {name}:")
        j = self.old.index("\n  ", i + len(name) + 4)
        while self.old[j:j + 4] == "\n   ":       # continuation lines
            j = self.old.index("\n  ", j + 3)
        return self.old[i:j]

    def test_every_migrated_recipe_kept_its_steps(self):  # noqa: C901
        """Step-for-step against the literals — with one caveat worth stating.

        `delivery` and `perfect` were written as `[523,659,784].forEach(...)`,
        i.e. ONE `tone(` call in the source that fires three notes. So a source
        scan sees one step where the registry has three, and both are right.
        Those two are compared by their NOTE SET instead; the audible proof for
        all ten is `tools/render-audio.mjs`, which renders each recipe offline
        and compares the envelope (see the module docstring).
        """
        if not self.old:
            self.skipTest("the literal version of audio.js is out of git reach")
        for name in [r for r in self.doc["recipes"] if not r.startswith("_")]:
            # UNA RECETA AUTORADA DESPUÉS no tiene literal contra el cual
            # compararse, y eso no es una migración rota: es sonido nuevo. Esta
            # prueba fija que la migración fue fiel, no que el juego dejara de
            # ganar sonidos — `bump`, el golpe contra un juego de la feria, es
            # el primero. Lo que sí sigue fallando es una receta que ESTABA y
            # ya no reproduce sus pasos.
            if f"  {name}:" not in self.old:
                continue
            src = self.old_recipe(name)
            was = parse_calls(src)
            now = [("tone", s["tone"]) if "tone" in s else ("noiseHit", s["noise"])
                   for s in self.doc["recipes"][name]["steps"]]
            looped = ".forEach" in src
            if not looped:
                self.assertEqual(len(was), len(now),
                                 f"'{name}': {len(was)} steps before, {len(now)} now")
                for i, ((k0, a0), (k1, a1)) in enumerate(zip(was, now)):
                    self.assertEqual(k0, k1, f"'{name}' step {i}: {k0} became {k1}")
                    for key, val in a0.items():
                        self.assertEqual(a1.get(key, 0 if key == "at" else val), val,
                                         f"'{name}' step {i}: {key} was {val}, now {a1.get(key)}")
            else:
                # every frequency the loop iterated over must still be played
                notes = {float(f) for f in re.findall(r"\[([\d,\s]+)\]\.forEach", src)[0].split(",")}
                played = {float(a.get("from")) for _, a in now if a.get("from")}
                self.assertTrue(notes <= played,
                                f"'{name}' lost {notes - played} from its arpeggio")

    def test_the_two_coded_recipes_are_still_code(self):
        """`horn` and `combo` are deliberately not data, and the registry says so.

        The horn loops over an interval table doubling each note with a twin
        detuned 0.6 % so the pair BEATS — that beating is what makes it read as
        air rather than a bass note. `combo` is a function of the streak. Both
        as JSON would be arithmetic in JSON.
        """
        self.assertNotIn("horn", [r for r in self.doc["recipes"] if not r.startswith("_")])
        self.assertNotIn("combo", [r for r in self.doc["recipes"] if not r.startswith("_")])
        self.assertIn("_coded", self.doc["recipes"], "the registry must say why they are absent")
        self.assertIn("horn:", self.js)
        self.assertIn("combo:", self.js)

    def test_the_interpreter_covers_both_step_kinds(self):
        # The step handling lives in the SHARED module now (src/audio/recipe.js),
        # so that is where to look — `playSteps` is one line of delegation.
        shared = read(os.path.join(ROOT, "src", "audio", "recipe.js"))
        body = shared.split("export function playRecipe", 1)[1].split("\n}", 1)[0]
        self.assertIn("step.tone", body)
        self.assertIn("step.noise", body)


class VoiceTests(unittest.TestCase):
    """The continuous voices: the numbers are data, the graph is not."""

    def setUp(self):
        self.doc = json.loads(read(AUDIO_JSON))["voices"]

    def test_the_beds_and_lfos_are_intact(self):
        # Each of these three is a specific claim about what the sound IS, and
        # dropping a bed is the difference between a fountain and a shower.
        self.assertEqual(len(self.doc["fountain"]["beds"]), 3,
                         "a fountain is THREE noise beds — jet, spray, body. With "
                         "two it reads as shower noise, which is what it used to be")
        self.assertEqual(len(self.doc["pool"]["beds"]), 2)
        self.assertEqual(len(self.doc["waves"]["beds"]), 2)
        # The surf's LFO is the number that turns a noise bed into waves.
        self.assertLess(self.doc["waves"]["lfo"]["hz"], 0.2,
                        "the swell must stay slow — a nine-second breath")
        self.assertGreater(self.doc["fountain"]["lfo"]["hz"], 1.0,
                           "the jet flutters fast and shallow; slow it down and it "
                           "reads as an engine, which it once did")

    def test_the_dj_is_filtered_not_faded(self):
        # DISTANCE IS A FILTER, NOT A FADER. From down the Paseo you get the
        # kick; only at the booth do you get the whole set.
        f = self.doc["dj"]["filter"]
        self.assertLess(f["farHz"], f["nearHz"])
        self.assertLess(f["farHz"], 500, "far away must be a kick, not a muffled set")


class SharedInterpreterTests(unittest.TestCase):
    """One synth, three consumers."""

    def setUp(self):
        self.js = read(AUDIO_JS)
        self.shared = read(os.path.join(ROOT, "src", "audio", "recipe.js"))

    def test_the_interpreter_is_pure(self):
        """No DOM, no window, no imports.

        `tools/render-audio.mjs` and the world editor both load this outside the
        game's module graph — the editor is a separate repo that reads the
        game's DATA and never its modules, and this file is the single aliased
        exception. It stops being loadable the moment it reaches for a global.
        """
        self.assertNotIn("import ", self.shared.split("export")[0],
                         "the shared interpreter must have no imports")
        for forbidden in ("window.", "document.", "localStorage"):
            self.assertNotIn(forbidden, self.shared,
                             f"the shared interpreter touches {forbidden}")

    def test_the_game_does_not_keep_its_own_copy(self):
        # `tone`/`noiseHit` survive as thin wrappers that bind this module's
        # live ctx and default destination; the SYNTHESIS must be the shared one.
        self.assertIn("toneStep(ctx,", self.js)
        self.assertIn("noiseStep(ctx,", self.js)
        self.assertNotIn("o.frequency.exponentialRampToValueAtTime", self.js,
                         "audio.js is building oscillators again instead of "
                         "calling the shared interpreter")


class AuthoredSoundTests(unittest.TestCase):
    """SONIDOS PERSONALIZADOS — a custom sound, without a rebuild."""

    def setUp(self):
        self.js = read(AUDIO_JS)
        self.remote = read(os.path.join(ROOT, "src", "content", "remote.js"))

    def test_authored_replaces_and_clearing_restores(self):
        self.assertIn("const BUILT_IN = { ...RECIPES };", self.js)
        body = self.js.split("export function applySounds", 1)[1].split("\n}", 1)[0]
        self.assertIn("BUILT_IN[id]", body,
                      "clearing an authored sound must put the built-in back, not "
                      "leave silence — the same rule applyTheme follows for a "
                      "cleared token")

    def test_an_authored_recipe_is_validated_before_it_reaches_webaudio(self):
        """It arrives over the network from content.json, so it is untrusted.

        A gain outside 0..1 or a duration that is not a positive number is
        dropped: a custom sound must not be a way to make somebody's speakers do
        something unexpected.
        """
        block = self.remote.split("ui.sounds", 1)[1][:2000]
        self.assertIn("num(v.gain, 0, 1", block, "gain is not clamped")
        self.assertIn("num(v.dur, 0.001, 5", block, "duration is not clamped")
        self.assertIn("num(v.from, 20, 20000", block, "frequency is not clamped")
        self.assertIn('["sine", "square", "sawtooth", "triangle"]', block,
                      "the oscillator type is not restricted to the four real ones")

    def test_the_render_prefers_the_authored_spec(self):
        # An export has to show what the game will PLAY. Reading the static
        # registry would export the stock sound while the game plays the custom.
        self.assertIn("AUTHORED[name] || AUDIO.recipes[name]", self.js)


class RadioTests(unittest.TestCase):
    """LA RADIO — `audio.json → stations/radio/mixer.groups` and `src/audio/radio.js`.

    The station is data and the band is code, so the checks here are the seam
    between them: a verb nobody implements, a pattern of the wrong length or a
    station with no name on screen all fail SILENTLY in the game — the track
    simply never plays, which sounds like a sparse arrangement, not a bug.
    """

    RADIO_JS = os.path.join(ROOT, "src", "audio", "radio.js")

    def setUp(self):
        self.doc = json.loads(read(AUDIO_JSON))
        self.radio = read(self.RADIO_JS)
        self.js = read(AUDIO_JS)
        m = re.search(r"export const RADIO_VERBS = \[([^\]]*)\]", self.radio)
        self.verbs = set(re.findall(r'"(\w+)"', m.group(1)))
        self.all = {k: v for k, v in self.doc["stations"].items() if not k.startswith("_")}
        # una emisora es una lista de canciones de la orquesta o una banda sintética con sus pistas
        self.stations = {k: v for k, v in self.all.items() if "playlist" not in v}

    def test_the_orchestra_recorded_every_song_it_is_asked_for(self):
        """Cada canción de una lista existe, y su grabación está y dura lo que dice su partitura: si se cambia el
        arreglo sin volver a grabar, el juego la cortaría a media frase."""
        party = self.doc["voices"]["dj"]["party"]["songs"]
        songs = {s["id"]: s for s in party + self.doc["radio"]["songs"]}
        for sid, st in self.all.items():
            for name in st.get("playlist", []):
                self.assertIn(name, songs, sid)
        for s in songs.values():
            path = os.path.join(ROOT, "public", s["recording"])
            self.assertTrue(os.path.exists(path), s["recording"])
            with open(path, "rb") as fh:
                raw = fh.read()
            rate = struct.unpack("<I", raw[raw.index(b"\x01vorbis") + 12:][:4])[0]
            last = raw.rindex(b"OggS")
            seconds = struct.unpack("<q", raw[last + 6:last + 14])[0] / rate
            bars = s.get("bars") or sum(p["bars"] for p in s["arrangement"])
            played = bars * 240 / s.get("bpm", self.doc["voices"]["dj"]["bpm"])
            self.assertTrue(0 < seconds - played < 4, f'{s["id"]}: {seconds:.1f} s grabados, {played:.1f} escritos')
            if "tracks" in s:
                tracks = {t["id"] for t in s["tracks"]}
                self.assertTrue(all(set(p["play"]) <= tracks for p in s["arrangement"]), s["id"])

    def test_the_cimarrona_alternates_its_songs(self):
        """En su emisora y en los parlantes del Faro, y cada una con pasos para bailarla."""
        songs = {s["id"]: s for s in self.doc["radio"]["songs"]}
        written = {"el_torito", "la_avispa", "la_pollera_colora", "sopa_de_caracol"}
        every = written | {"el_ano_viejo"}
        self.assertEqual(set(self.doc["stations"]["cimarrona"]["playlist"]), every)
        self.assertEqual(set(self.doc["villa"]["faro"]["playlist"]), every)
        with open(os.path.join(ROOT, "src", "content", "simulation.json"), encoding="utf-8") as fh:
            rhythms = json.load(fh)["newYearShow"]["djParty"]["rhythms"]
        self.assertLessEqual({songs[i]["rhythm"] for i in every}, set(rhythms))
        # escritas nota por nota: lo que dice el registro es lo que dura su papel
        score = read(os.path.join(ROOT, "tools", "orquesta", "cimarrona.py"))
        for sid in sorted(written):
            self.assertIn(f'Band("{sid}", {songs[sid]["bpm"]}, {songs[sid]["bars"]}, ', score)

    def test_the_stage_orchestra_has_the_papers_of_every_song(self):
        """La orquesta de la tarima toca lo que suena: cada canción suya viaja con sus notas, al tempo y del largo de su grabación, y todo
        músico lee algo de ese papel en alguna. El repertorio es el del Faro, incluida la anacrusa de «El Año Viejo»."""
        dj = self.doc["voices"]["dj"]
        songs = {s["id"]: s for s in dj["party"]["songs"] + self.doc["radio"]["songs"]}
        with open(os.path.join(ROOT, "src", "content", "simulation.json"), encoding="utf-8") as fh:
            rhythms = json.load(fh)["newYearShow"]["djParty"]["rhythms"]
        with open(os.path.join(ROOT, "src", "render", "c2d", "feriaAssets.json"), encoding="utf-8") as fh:
            players = json.load(fh)["dj"]["view3d"]["band"]["players"]
        names = dj["orchestra"]["playlist"]
        self.assertEqual(len(set(names)), len(names))
        self.assertEqual(names, self.doc["villa"]["faro"]["playlist"])
        self.assertEqual(names[0], "el_ano_viejo")
        self.assertGreater(dj["orchestra"]["restS"], 0)
        reads = {p["id"]: p.get("reads") or list(p["pieces"].values()) for p in players}
        idle = set(reads)
        for name in names:
            song = songs[name]
            self.assertIn(song["rhythm"], rhythms, name)
            with open(os.path.join(ROOT, "public", song["recording"].replace(".ogg", ".json")), encoding="utf-8") as fh:
                paper = json.load(fh)
            bars = song.get("bars") or sum(p["bars"] for p in song["arrangement"])
            self.assertEqual(paper["bpm"], song.get("bpm", dj["bpm"]), name)
            if name == "el_ano_viejo":
                # La grabación deja sonar la cola. El papel empieza en la anacrusa, 12 ms antes del ataque.
                self.assertAlmostEqual(paper["beats"], (bars - 2) * 4 + song["pickup"] + .012 * song["bpm"] / 60)
            else:
                self.assertEqual(paper["beats"], bars * 4, name)
            self.assertTrue(all(len(part) % 3 == 0 for part in paper["parts"].values()), name)
            busy = {p for p, rs in reads.items() if any(set(r) & set(paper["parts"]) for r in rs)}
            self.assertGreaterEqual(len(busy), 8, f"{name}: sólo tocan {sorted(busy)}")
            idle -= busy
        self.assertEqual(idle, set(), "músicos que no leen nada en ninguna canción")

    def test_every_station_in_the_order_exists_and_vice_versa(self):
        order = self.doc["radio"]["order"]
        self.assertEqual(set(order), set(self.all), "radio.order and stations disagree")
        self.assertIn(self.doc["radio"]["default"], order + ["off"])
        self.assertNotIn("off", self.stations, "'off' is the absence of a station, not one")

    def test_every_track_names_a_verb_the_band_implements(self):
        for sid, st in self.stations.items():
            for i, tr in enumerate(st["tracks"]):
                self.assertIn(tr["verb"], self.verbs, f"{sid} track {i}: unknown verb {tr['verb']}")
                self.assertIn(f"  {tr['verb']}(c, d, b, t, tr", self.radio,
                              f"verb {tr['verb']} is listed but has no player")

    def test_every_pattern_is_sixteen_steps_of_the_alphabet(self):
        for sid, st in self.stations.items():
            for i, tr in enumerate(st["tracks"]):
                pats = list(tr["patterns"]) + ([tr["fill"]] if "fill" in tr else [])
                self.assertTrue(tr["patterns"], f"{sid} track {i} has no pattern")
                for p in pats:
                    self.assertEqual(len(p), 16, f"{sid} track {i}: '{p}' is not 16 steps")
                    self.assertTrue(set(p) <= set("xX.-358og"), f"{sid} track {i}: '{p}' has a stray letter")

    def test_the_music_theory_is_in_range(self):
        for sid, st in self.stations.items():
            self.assertTrue(60 <= st["bpm"] <= 180, f"{sid}: bpm {st['bpm']}")
            self.assertTrue(24 <= st["root"] <= 84, f"{sid}: root is a MIDI note")
            self.assertEqual(st["scale"][0], 0, f"{sid}: a scale starts on its root")
            self.assertTrue(all(0 <= s < 12 for s in st["scale"]))
            self.assertTrue(st["progression"], f"{sid}: no chords")
            for tr in st["tracks"]:
                self.assertTrue(0 < tr.get("gain", 0.1) <= 0.6, f"{sid} {tr['verb']}: gain")

    def test_every_station_has_a_name_in_every_language(self):
        for lang in ("es", "en"):
            cat = json.loads(read(os.path.join(ROOT, "src", "i18n", f"{lang}.json")))
            for sid in list(self.all) + ["off"]:
                self.assertIn(f"radio.{sid}", cat, f"{lang}: no name for station {sid}")

    def test_every_bus_belongs_to_exactly_one_player_group(self):
        """Nothing escapes both sliders, and nothing answers to two."""
        groups = {k: v for k, v in self.doc["mixer"]["groups"].items() if not k.startswith("_")}
        self.assertEqual(set(groups), {"music", "sfx"})
        seen = [b for g in groups.values() for b in g["buses"]]
        buses = {b for b in self.doc["mixer"]["buses"] if not b.startswith("_")}
        self.assertEqual(sorted(seen), sorted(buses))

    def test_no_continuous_voice_skips_its_bus(self):
        """Every voice used to hang off the master, so a Music slider could not
        reach DJ Urtech. The only nodes connected to the master are the buses."""
        self.assertEqual(self.js.count("connect(master)"), 2,
                         "only the live and the offline bus loops may connect to the master")
        for vid, spec in self.doc["voices"].items():
            if not vid.startswith("_"):
                self.assertIn("bus", spec, f"voice {vid} names no bus")

    def test_the_band_is_pure(self):
        code = re.sub(r"/\*.*?\*/", "", self.radio, flags=re.S)
        code = re.sub(r"//[^\n]*", "", code)
        self.assertNotIn("import ", code)
        for forbidden in ("window", "document", "Math.random", "localStorage"):
            self.assertNotIn(forbidden, code, f"radio.js must not touch {forbidden}")


class VillaMusicTests(unittest.TestCase):
    """LA MÚSICA DE LA VILLA — `audio.json → villa` and `src/audio/carol.js`.

    A score is a transcription, and a transcription fails quietly: a bar one
    eighth short drifts every note after it off the drummer's beat, and a part
    naming an instrument the band does not have throws only in the browser.
    """

    CAROL_JS = os.path.join(ROOT, "src", "audio", "carol.js")
    VALUES = {"2": 2.0, "4": 1.0, "8": 0.5, "16": 0.25}

    def setUp(self):
        self.villa = json.loads(read(AUDIO_JSON))["villa"]
        self.carol = read(self.CAROL_JS)
        m = re.search(r"export const CAROL_VOICES = \[([^\]]*)\]", self.carol)
        self.voices = set(re.findall(r'"(\w+)"', m.group(1)))

    def beats(self, token):
        name, value = token.split(":")
        self.assertRegex(name, r"^(r|[A-G][#b]?\d)$", token)
        dotted = value.endswith(".")
        return self.VALUES[value.rstrip(".")] * (1.5 if dotted else 1)

    def test_the_playlist_names_songs_that_exist(self):
        songs = self.villa["songs"]
        self.assertIn("tamborilero", self.villa["playlist"])
        for sid in self.villa["playlist"]:
            self.assertIn(sid, songs)
            song = songs[sid]
            self.assertTrue(("file" in song) != ("bars" in song), f"{sid}: a recording OR a score")
            if "file" in song:
                self.assertTrue(os.path.exists(os.path.join(ROOT, "public", song["file"])), song["file"])

    def test_every_bar_fills_its_meter(self):
        for sid, song in self.villa["songs"].items():
            if "bars" not in song:
                continue
            if "recording" in song:
                self.assertTrue(os.path.exists(os.path.join(ROOT, "public", song["recording"])), song["recording"])
            n, d = song["meter"]
            # la melodía y cada parte que trae sus propios compases
            for line in [song["bars"]] + [part["bars"] for part in song["parts"] if "bars" in part]:
                self.assertEqual(len(line), len(song["bars"]), sid)
                for i, bar in enumerate(line, 1):
                    total = sum(self.beats(t) for t in bar.split())
                    self.assertAlmostEqual(total, n * 4 / d, msg=f"{sid} bar {i}: {bar}")
            self.assertEqual(len(song.get("chords", song["bars"])), len(song["bars"]))

    def test_every_part_names_an_instrument_the_band_has(self):
        for sid, song in self.villa["songs"].items():
            for part in song.get("parts", []) + [song.get(k) or {} for k in ("bass", "drum", "tambourine", "sleigh")]:
                if part:
                    self.assertIn(part["voice"], self.voices, f"{sid}: {part}")

    def test_villa_recordings_keep_the_drummers_beat(self):
        self.assertEqual(self.villa["playlist"], ["belen", "campana", "peces", "tamborilero"])
        songs = self.villa["songs"]
        for sid in self.villa["playlist"]:
            song = songs[sid]
            beat = song.get("beatS") or 60 / song["bpm"]
            self.assertAlmostEqual(beat, songs["tamborilero"]["beatS"], places=4)
            self.assertTrue(0 <= song["offsetS"] < beat)
            with open(os.path.join(ROOT, "public", song["file"]), "rb") as track:
                self.assertEqual(track.read(4), b"OggS", sid)

    def test_the_band_is_pure(self):
        code = re.sub(r"/\*.*?\*/", "", self.carol, flags=re.S)
        code = re.sub(r"//[^\n]*", "", code)
        self.assertNotIn("import ", code)
        for forbidden in ("window", "document", "Math.random", "localStorage"):
            self.assertNotIn(forbidden, code, f"carol.js must not touch {forbidden}")


class FeriaSoundTests(unittest.TestCase):
    """Las canciones de DJ Urtech y los juegos: lo que un arreglo o una forma nombra tiene que existir."""

    def setUp(self):
        with open(os.path.join(ROOT, "src", "assets", "audio.json"), encoding="utf-8") as fh:
            self.reg = json.load(fh)
        with open(os.path.join(ROOT, "src", "render", "c2d", "feriaAssets.json"), encoding="utf-8") as fh:
            self.feria = json.load(fh)

    def test_every_song_plays_tracks_it_has(self):
        dj = self.reg["voices"]["dj"]
        songs = dj["songs"] + dj["party"]["songs"]   # las de siempre y los ritmos de fin de año
        self.assertGreaterEqual(len(dj["party"]["songs"]), 3)
        self.assertEqual(len({s["id"] for s in songs}), len(songs))
        for song in songs:
            tracks = {t["id"] for t in song["tracks"]}
            for part in song["arrangement"]:
                self.assertEqual(set(part["play"]) - tracks, set(), song["id"])
            for t in song["tracks"]:
                steps = song.get("steps", 16)   # 12 en los de 6/8
                self.assertTrue(all(len(p) % steps == 0 for p in [*t.get("patterns", []), t.get("fill", "")]), f'{song["id"]}.{t["id"]}')

    def test_the_party_plays_and_dances_the_rhythms_of_the_country(self):
        """Cada canción de la fiesta y de los parlantes del Faro dice su ritmo, y cada ritmo tiene sus pasos."""
        with open(os.path.join(ROOT, "src", "content", "simulation.json"), encoding="utf-8") as fh:
            rhythms = json.load(fh)["newYearShow"]["djParty"]["rhythms"]
        faro = self.reg["villa"]["faro"]["playlist"]
        played = {s.get("rhythm") for s in self.reg["voices"]["dj"]["party"]["songs"] + [s for s in self.reg["radio"]["songs"] if s["id"] in faro]}
        self.assertEqual(played, set(rhythms))
        self.assertGreaterEqual(len(played), 4)
        for name, r in rhythms.items():
            self.assertEqual(len(r["pair"]), 2, name)
            self.assertTrue(r["loose"] and r["skirt"] and len(r["you"]) > 1, name)

    def test_every_ride_has_its_sound(self):
        rides = self.reg["voices"]["rides"]
        self.assertGreater(rides["reachM"], rides["nearM"])
        forms = {a["view3d"]["form"] for a in self.feria.values() if isinstance(a, dict) and a.get("view3d", {}).get("ride")}
        # la casa del terror se camina: no es una máquina
        self.assertEqual(forms - set(rides["forms"]) - {"ghosthouse"}, set())
        for form, spec in rides["forms"].items():
            if "beat" in spec:
                self.assertIn(spec["beat"], self.reg["recipes"], form)


class VehicleSoundTests(unittest.TestCase):
    """Cada vehículo suena a sí mismo (`vehicles.json → voice`), y las bicis no tienen motor."""

    def setUp(self):
        self.recipes = json.loads(read(AUDIO_JSON))["recipes"]
        self.vehicles = {k: v for k, v in json.loads(read(os.path.join(ROOT, "src", "assets", "vehicles.json")))["vehicles"].items()
                         if not k.startswith("_")}

    def test_the_bikes_have_no_motor(self):
        silent = {k for k, v in self.vehicles.items() if v["voice"].get("motor") is False}
        self.assertEqual(silent, {"bici", "chopper"})

    def test_each_vehicle_has_a_sound_of_its_own(self):
        calls = {k: v["voice"]["call"]["sound"] for k, v in self.vehicles.items() if "call" in v["voice"]}
        self.assertEqual(set(self.vehicles) - set(calls), {"cart"}, "el carrito lleva su cajita de música")
        self.assertEqual(len(set(calls.values())), len(calls), "dos vehículos comparten sonido")

    def test_every_sound_named_exists(self):
        for k, v in self.vehicles.items():
            for part in ("call", "roll", "gears"):
                if part in v["voice"]:
                    self.assertIn(v["voice"][part]["sound"], self.recipes, f"{k}: {part}")
                    lo_hi = v["voice"][part].get("everyS", [1, 1])
                    self.assertTrue(min(lo_hi) > 0, f"{k}: {part}")

    def test_the_cart_phrases_fit_before_the_next_one(self):
        cart = json.loads(read(AUDIO_JSON))["voices"]["icecream"]
        for phrase in cart["phrases"]:
            self.assertLess(max(at + dur for _hz, at, dur in phrase), cart["everyS"])
