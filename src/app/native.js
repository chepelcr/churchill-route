// ¿ESTO ES EL APK O EL NAVEGADOR? Un solo dueño de la pregunta. `window.Capacitor` a secas NO la contesta: importar
// `@capacitor/core` crea ese objeto también en la web, y con eso el navegador se creía la app instalada — sin pantalla
// completa, sin aviso de girar el teléfono, sin service worker, sin el enlace del APK. `tests/test_updates.py` lo cuida.
export const isNative = () => !!globalThis.Capacitor?.isNativePlatform?.();
