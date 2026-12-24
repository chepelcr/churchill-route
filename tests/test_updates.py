"""EL AVISO DE VERSIÓN NUEVA — `src/app/updates.js`, `ui/UpdateBanner.jsx`, `public/sw.js`, `vite.config.js`.

Recargar no alcanzaba para estrenar un despliegue: el `index.html` podía salir de una caché y una pestaña abierta
seguía con el build viejo. La cadena tiene cuatro eslabones y cada uno, si falta, la rompe EN SILENCIO: no hay
error, sólo un juego que nunca se entera de que hay otro."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
        return fh.read()


class UpdateChainTests(unittest.TestCase):
    def test_the_build_publishes_its_id_and_carries_the_same(self):
        """`/version.json` y `__BUILD_ID__` salen del MISMO valor: si fueran dos, el juego se creería viejo siempre."""
        cfg = read("vite.config.js")
        self.assertIn('fileName: "version.json"', cfg)
        self.assertRegex(cfg, r"__BUILD_ID__:\s*JSON\.stringify\(BUILD_ID\)")
        self.assertRegex(cfg, r"build:\s*BUILD_ID")

    def test_the_check_never_reads_a_cache(self):
        src = read("src", "app", "updates.js")
        self.assertIn('cache: "no-store"', src)
        self.assertIn("version.json?t=", src)

    def test_the_service_worker_does_not_keep_the_old_shell(self):
        """Una navegación se revalida, `version.json` no se guarda, y el SW que espera toma el mando al pedírselo."""
        sw = read("public", "sw.js")
        self.assertIn('"/version.json"', sw)
        self.assertIn('cache: "no-cache"', sw)
        self.assertIn("skip-waiting", sw)
        self.assertIn("skip-waiting", read("src", "app", "updates.js"))

    def test_the_root_is_asked_as_index_html(self):
        """El CDN guarda `/` aparte y se quedó en una versión vieja: el SW, el aviso y el botón piden `/index.html`."""
        self.assertIn('fetch("/index.html" + url.search', read("public", "sw.js"))
        src = read("src", "app", "updates.js")
        self.assertIn("/index.html?t=", src)
        self.assertIn('url.pathname = "/index.html"', src)
        self.assertIn("isNewer(build)", src)

    def test_the_deploy_check_asks_like_a_browser(self):
        """Sin compresión el CDN responde otra copia: la comprobación daba por buena una portada vieja."""
        sh = read(".github", "scripts", "check-live-site.sh")
        self.assertIn("Accept-Encoding", sh)
        self.assertIn("dist/index.html", sh)

    def test_the_banner_is_mounted_and_speaks_every_language(self):
        self.assertIn("<UpdateBanner />", read("src", "ui", "App.jsx"))
        keys = set(re.findall(r'"(update\.[a-zA-Z]+)"', read("src", "ui", "UpdateBanner.jsx")))
        self.assertTrue(keys)
        for lang in ("es", "en"):
            catalog = json.loads(read("src", "i18n", f"{lang}.json"))
            for key in keys:
                with self.subTest(lang=lang, key=key):
                    self.assertIn(key, catalog)

    def test_the_app_asks_its_own_branch(self):
        """El APK trae la página adentro: pregunta al sitio publicado de su rama, que tiene que ser https."""
        U = json.loads(read("src", "content", "services.json"))["updates"]
        self.assertGreaterEqual(U["pollMinutes"], 1)
        for branch in ("main", "development"):
            self.assertTrue(U["sites"][branch].startswith("https://"))


    def test_only_one_file_decides_whether_this_is_the_apk(self):
        """Importar `@capacitor/core` crea `window.Capacitor` también en la web: preguntar por el objeto a secas dejó al
        navegador sin pantalla completa, sin service worker y sin el enlace del APK. Se pregunta en `app/native.js`."""
        for folder, _, files in os.walk(os.path.join(ROOT, "src")):
            for name in files:
                path = os.path.join(folder, name)
                if not name.endswith((".js", ".jsx")) or path.endswith(os.path.join("app", "native.js")):
                    continue
                with open(path, encoding="utf-8") as fh:
                    code = re.sub(r"//.*|/\*.*?\*/", "", fh.read())
                self.assertNotRegex(code, r"(window|globalThis)\.Capacitor\b", path)


if __name__ == "__main__":
    unittest.main()
