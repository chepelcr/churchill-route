"""LA ECONOMÍA — `src/content/economy.json`.

The catalog moved out of `src/game/economy.js` on 2026-08-14: prices, names,
icons, the effect ladders, the paint swatches and the IAP product ids. What
stayed is the wallet, and `ensureEconomy` in particular, which is a MIGRATION —
it fills in the fields an old localStorage save does not have, and getting it
wrong loses somebody's coins.

Three things here are worth a gate, and one of them involves real money.
"""
import json
import os
import re
import unittest

from churchill.world.config import ROOT

CATALOG = os.path.join(ROOT, "src", "content", "economy.json")
ECONOMY_JS = os.path.join(ROOT, "src", "game", "economy.js")
VEHICLES = os.path.join(ROOT, "src", "assets", "vehicles.json")


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.cat = json.loads(read(CATALOG))
        self.js = read(ECONOMY_JS)

    def test_an_upgrade_has_one_more_level_than_it_has_prices(self):
        """Index 0 is 'none', so N prices buy N levels on top of it.

        Get this wrong by one and the shop sells a level whose effect is the
        same as the level below — the player pays and nothing happens.
        """
        for line, u in self.cat["upgrades"].items():
            if line.startswith("_"):
                continue
            self.assertEqual(len(u["levels"]), len(u["prices"]) + 1,
                             f"{line}: {len(u['levels'])} levels for "
                             f"{len(u['prices'])} prices")

    def test_an_upgrade_ladder_moves_in_one_direction(self):
        # A ladder that reverses means a level makes you WORSE, which no shop
        # copy explains and no player would guess.
        for line, u in self.cat["upgrades"].items():
            if line.startswith("_"):
                continue
            lv = u["levels"]
            up = all(b >= a for a, b in zip(lv, lv[1:]))
            down = all(b <= a for a, b in zip(lv, lv[1:]))
            self.assertTrue(up or down, f"{line}'s ladder changes direction: {lv}")
            self.assertTrue(all(b > a for a, b in zip(u["prices"], u["prices"][1:])),
                            f"{line}'s prices do not rise: {u['prices']}")

    def test_the_iap_product_ids_are_unique_and_well_formed(self):
        """REAL MONEY. A `productId` must match a Play Console entry exactly;
        a typo is a purchase that takes the money and credits nothing."""
        ids = [p["productId"] for p in self.cat["coinPacks"]["list"]]
        self.assertEqual(len(ids), len(set(ids)), f"duplicate product ids: {ids}")
        for p in self.cat["coinPacks"]["list"]:
            self.assertRegex(p["productId"], r"^[a-z0-9_]+$",
                             "a Play product id is lowercase, digits and underscores")
            self.assertGreater(p["coins"], 0, f"{p['productId']} credits nothing")
        # more money should never buy fewer coins
        packs = sorted(self.cat["coinPacks"]["list"], key=lambda p: p["coins"])
        rates = [p["coins"] / float(p["usd"].lstrip("$")) for p in packs]
        self.assertTrue(all(b >= a for a, b in zip(rates, rates[1:])),
                        f"a bigger pack is worse value: {rates}")

    def test_the_colours_are_unique(self):
        ids = [c["id"] for c in self.cat["colors"]["list"]]
        hexes = [c["hex"] for c in self.cat["colors"]["list"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(hexes), len(set(hexes)),
                         "two swatches with the same hex are two things to buy "
                         "that look identical on the vehicle")

    def test_every_vehicle_has_its_own_paints_and_a_stock_swatch(self):
        vehicles = json.loads(read(VEHICLES))["vehicles"]
        colors = self.cat["colors"]
        swatches = {c["id"]: c["hex"] for c in colors["list"]}
        self.assertEqual(set(colors["palettes"]), set(vehicles))
        selections = set()
        for key, ids in colors["palettes"].items():
            hex_code = vehicles[key]["color"]
            if len(hex_code) == 4:
                hex_code = "#" + "".join(c * 2 for c in hex_code[1:])
            self.assertIn(hex_code, swatches.values())
            self.assertEqual(len(set(ids)), len(ids))
            self.assertNotIn(hex_code, [swatches[i] for i in ids])
            selections.add(frozenset(ids))
        self.assertEqual(len(selections), len(vehicles))
        mixes = set()
        # LAS PREMIUM SON DE CADA VEHÍCULO: ninguna se repite en otro, ni la mezcla ni el nombre
        self.assertEqual(set(colors["premium"]), set(vehicles))
        with open(os.path.join(ROOT, "src/render/vehicleModels.js"), encoding="utf-8") as f:
            patterns = f.read().split("PATTERNS", 1)[1]
        ids, names = set(), set()
        for key, designs in colors["premium"].items():
            self.assertGreaterEqual(len(designs), 3, key)
            for design in designs:
                self.assertGreater(design["price"], max(c["price"] for c in colors["list"]))
                self.assertNotIn(design["id"], ids)
                self.assertNotIn(design["name"], names)
                ids.add(design["id"]); names.add(design["name"])
                self.assertRegex(patterns, r"\b" + design["pattern"] + r"\b", key)
                self.assertEqual(len(set(design["inks"])), 3)
                self.assertNotIn(tuple(design["inks"]), mixes)
                mixes.add(tuple(design["inks"]))
                for ink in design["inks"]:
                    self.assertRegex(ink, r"^#[0-9a-f]{6}$")
        self.assertIn("rasta", [d["id"].split("_")[0] for d in colors["premium"]["bici"]])

    def test_the_wallet_stayed_in_the_engine(self):
        # `ensureEconomy` is a save migration, not content.
        self.assertIn("export function ensureEconomy", self.js)
        self.assertNotRegex(self.js, r"COINS_PER_DELIVERY = \d",
                            "an earn rate is a literal in the module again")
        self.assertNotRegex(self.js, r'\{ id: "col_',
                            "the paint swatches are back in the module")

    def test_vehicle_prices_are_not_here(self):
        """They belong to the VEHICLE. Two hand-kept lists meant 'does this
        vehicle exist' and 'what does it cost' lived in different files and
        could disagree — a price for a key with no vehicle simply did nothing."""
        self.assertNotIn("VEHICLE_PRICES = {", self.js)
        self.assertIn("price", read(VEHICLES))


class AccessoryTests(unittest.TestCase):
    """Los accesorios de la tienda: cada uno existe, y ninguno se cobra dos veces."""

    def setUp(self):
        self.acc = json.loads(read(CATALOG))["accessories"]
        self.wear = json.loads(read(os.path.join(ROOT, "src", "assets", "avatars.json")))["wear"]
        tsuru = json.loads(read(os.path.join(ROOT, "node_modules", "@chepelcr", "tsuru-design-system", "dist", "avatar-catalog.json")))
        self.ids = {e["id"] for e in tsuru["slots"]["accessory"]}

    def test_every_accessory_exists(self):
        self.assertEqual([k for k in self.acc["urtech"] if k not in self.wear], [])
        self.assertEqual([k for k in [*self.acc["free"], *self.acc["classic"]] if k not in self.ids], [])

    def test_free_ones_have_no_price(self):
        self.assertEqual(set(self.acc["free"]) & {*self.acc["classic"], *self.acc["urtech"]}, set())
        self.assertTrue(all(p > 0 for g in ("classic", "urtech") for p in self.acc[g].values()))
