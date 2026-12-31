// Ensayo local de Vida Porteña. Solo categorías fijas y magnitudes, nunca los
// objetos del juego, nombres, posiciones, códigos, mensajes ni pilas de errores.
const KEY = "churchill_fase0_v1";
const DAY = 86400000;
const localDay = ms => Math.floor((ms - 6 * 3600000) / DAY); // Costa Rica, UTC−6 sin cambio estacional
const dateOf = day => new Date(day * DAY).toISOString().slice(0, 10);

export function cohort(storage, ms, id) {
  const today = localDay(ms);
  const first = { id, first: today };
  try {
    const old = JSON.parse(storage.getItem(KEY));
    if (/^[a-f0-9-]{36}$/.test(old?.id) && Number.isInteger(old.first)
        && today >= old.first && today - old.first <= 30) {
      return { installation: old.id, cohort: dateOf(old.first), day: today - old.first };
    }
    storage.setItem(KEY, JSON.stringify(first));
    return { installation: id, cohort: dateOf(today), day: 0 };
  } catch { return { installation: null, cohort: null, day: null }; }
}
export function forgetCohort(storage) { try { storage.removeItem(KEY); } catch { /* almacenamiento privado */ } }

export function createSession(meta, now = () => performance.now()) {
  const start = now(), events = [], attempts = new Map();
  let screen = "", paused = false, active = 0, previous = start, hidden = false, ended = false;
  let ready = false, tutorial = false, count = 0, frameStart = null, frames = 0, heartbeat = start;
  let dropped = 0, island = false, sampledRenderer;
  const updateTime = () => {
    const at = now();
    if (!hidden && !paused) active += at - previous;
    previous = at;
    return at;
  };
  const record = (name, fields = {}) => {
    if (ended) return;
    const at = updateTime();
    const row = { name, ms: Math.round(at - start), activeMs: Math.round(active), ...fields };
    // Mantener el comienzo del embudo y reservar sitio para el cierre.
    if (events.length < 1999 || name === "session_ended") events.push(row);
    else dropped++;
  };
  function finish(activity, reason) {
    const attempt = attempts.get(activity);
    if (!attempt) return;
    attempts.delete(activity);
    record(reason ? "activity_cancelled" : "activity_completed", { activity, attempt, ...(reason && { reason }) });
  }
  function begin(activity) {
    finish(activity, "restart");
    attempts.set(activity, ++count);
    record("activity_started", { activity, attempt: count });
  }
  function stopRun(reason) {
    for (const activity of attempts.keys()) finish(activity, reason);
    tutorial = false;
    island = false;
    frameStart = null;
  }
  record("session_started");
  return {
    screen(next, isPaused = next === "paused") {
      // Una ayuda o un sello detienen la partida sin cambiar de pantalla.
      if (next === screen) {
        if (isPaused !== paused) {
          updateTime();
          paused = isPaused;
          frameStart = null;
        }
        return;
      }
      record("screen_viewed", { screen: next });
      screen = next;
      paused = isPaused;
      frameStart = null;
      if (next === "tutbrief") record("activity_viewed", { activity: "driving_setup" });
      if (next === "brief" || next === "modebrief") record("activity_viewed", { activity: "run" });
      if (next === "over") stopRun("run_end");
    },
    visibility(value) {
      if (hidden === value) return;
      record(value ? "background" : "foreground");
      hidden = value;
      frameStart = null;
    },
    frame(mode, renderer) {
      if (hidden || ended) return;
      const at = now();
      if (at - heartbeat >= 30000) { heartbeat = at; record("heartbeat", { screen }); }
      if (screen !== "playing" || paused) return;
      if (!ready) { ready = true; record("world_ready", { mode, renderer }); }
      if (tutorial) { tutorial = false; begin("tutorial"); }
      if (frameStart === null || sampledRenderer !== renderer) {
        sampledRenderer = renderer;
        frameStart = at;
        frames = 0;
        return;
      }
      frames++;
      const elapsed = at - frameStart;
      if (elapsed < 5000) return;
      record("performance_sample", { renderer, mode, frames, elapsedMs: Math.round(elapsed),
        fps: Math.round(frames * 10000 / elapsed) / 10 });
      frameStart = at;
      frames = 0;
    },
    port(event) {
      if (event === "view") record("activity_viewed", { activity: "welcome" });
      if (event === "skip") record("welcome_skipped", { reason: "drive" });
      if (event === "start" && !attempts.has("passport")) begin("passport");
      if (event === "stop") finish("passport", "cancel");
      if (event === "finish") finish("passport");
      if (event === "achievement") record("achievement_unlocked");
    },
    tutorial() { tutorial = true; record("tutorial_started"); },
    step(index, total) {
      record("tutorial_step_completed", { step: index + 1 });
      if (index + 1 === total) finish("tutorial");
    },
    quit(isTutorial) {
      if (isTutorial) record("tutorial_skipped", { reason: "quit_to_title" });
      stopRun("quit");
    },
    restart() { stopRun("restart"); },
    pickup() { begin("delivery"); },
    delivery(spoiled) { finish("delivery", spoiled ? "spoiled" : null); },
    ride() { begin("ride"); },
    arrival(early) {
      if (!attempts.has("ride")) return;
      if (!early) record("ride_completed", { attempt: attempts.get("ride") });
      finish("ride", early ? "early_exit" : null);
    },
    visit() { if (!island) { island = true; record("island_visited"); } },
    discovery() { record("discovery"); },
    money(kind, coins, linked, saved, reason) {
      if (!saved) { record("client_error", { category: "storage" }); return; }
      const fields = { coins, source: linked ? "account_local" : "guest" };
      if (kind === "reward") {
        // También se pueden recoger monedas de calle en medio de una entrega.
        fields.reason = ["pickup", "delivery", "fish", "double", "penalties", "gift", "passport"].includes(reason) ? reason : "other";
        if (reason === "delivery" && attempts.has("delivery")) fields.attempt = attempts.get("delivery");
        record("reward_granted", fields);
      } else if (kind === "ride") record("ride_paid", fields);
      else {
        record("purchase_completed", fields);
        if (kind === "upgrade") record("vehicle_upgraded");
      }
    },
    error(rejection) { record("client_error", { category: rejection ? "promise" : "runtime" }); },
    end() {
      if (!ended) { record("session_ended"); ended = true; }
      return { schema: 1, ...meta, dropped, events: events.slice() };
    },
  };
}
