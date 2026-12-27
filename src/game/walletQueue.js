// LA COLA DE LA CUENTA — lo que se ganó, compró y usó en este aparato y Tsuru todavía no confirma. Con cuenta el juego usa siempre
// este camino, haya internet o no: se anota aquí, se ve de una vez, y sale cuando hay conexión.
//
// Lo que se muestra es SIEMPRE lo último que Tsuru confirmó más lo que está en la cola (`shown`). Cada anotación lleva su propio
// número: mandarla dos veces no la cobra ni la paga doble. Los campos con `_` son de aquí y no se mandan. Puro: ni DOM ni red.

const MOST = 200;                       // cuántas van por envío
const TIMES = 5000;                     // cuántas ganancias iguales caben en una anotación
const wire = (op) => Object.fromEntries(Object.entries(op).filter(([k]) => !k.startsWith("_")));

/** `saved`: lo guardado antes ({ wallet, ops }); `mark`: algo único de esta corrida, para que dos pestañas no numeren igual. */
export function walletQueue(saved, mark) {
  let wallet = saved?.wallet || { coins: 0, owed: 0, version: 0, inventory: {}, equipped: {}, gifts: [] };
  let ops = [...(saved?.ops || [])], n = 0;
  const done = new Set();
  const add = (op) => { ops.push({ id: `${mark}-${String(++n).padStart(4, "0")}`, ...op }); };
  return {
    get wallet() { return wallet; },
    get ops() { return ops; },
    get pending() { return ops.length; },
    earn(coins, reason) {
      const last = ops.at(-1);
      // las monedas seguidas del mismo origen se juntan, mientras no se hayan mandado
      if (last?.kind === "earn" && last.reason === reason && !last._sent && (last.times || 1) < TIMES) { last.coins += coins; last.times = (last.times || 1) + 1; } else add({ kind: "earn", reason, coins });
    },
    spend(coins, reason) { if (coins > 0) add({ kind: "spend", reason, coins }); },
    /** `paid`: lo que se descontó aquí; `gives`/`takes`: lo que trae además y lo que gasta (el crédito de un color). */
    buy(sku, paid, { level, catalog, many, gives = [], takes = [] } = {}) {
      add({ kind: "buy", sku, ...(level && { level }), ...(catalog && { catalog }), _paid: paid, ...(many && { _many: true }), ...(gives.length && { _gives: gives }), ...(takes.length && { _takes: takes }) });
    },
    use(sku) { add({ kind: "use", sku }); },
    gift(gift, coins = 0) { add({ kind: "gift", gift, _coins: coins }); },

    /** Lo que sigue por mandar. Lo que ya salió una vez no se vuelve a juntar con nada: Tsuru puede haberlo recibido. */
    batch() { const out = ops.slice(0, MOST); for (const op of out) op._sent = true; return out.map(wire); },
    /** Lo que contestó Tsuru. `later`: todavía no conoce esos precios; se queda en la cola. */
    settle({ results = [], wallet: fresh }) {
      for (const r of results) if (r.status !== "later") done.add(r.id);
      ops = ops.filter((op) => !done.has(op.id));
      if (fresh && fresh.version >= wallet.version) wallet = fresh;
      return results.filter((r) => ["refused", "capped", "owned", "empty"].includes(r.status));
    },
    /** Otra pestaña guardó: se suma lo suyo que aquí no estaba. */
    merge(other) {
      const mine = new Set(ops.map((op) => op.id));
      ops = [...(other?.ops || []).filter((op) => !mine.has(op.id) && !done.has(op.id)), ...ops];
      if ((other?.wallet?.version || 0) > wallet.version) wallet = other.wallet;
    },
    save: () => ({ wallet, ops }),
    /** Lo que ve el jugador: { coins, owed, inventory, gifts }. */
    shown() {
      const have = { ...wallet.inventory }, gifts = new Set(wallet.gifts);
      let coins = wallet.coins - wallet.owed;
      for (const op of ops) {
        if (op.kind === "earn") coins += op.coins;
        else if (op.kind === "spend") coins -= op.coins;
        else if (op.kind === "use") have[op.sku] = Math.max(0, (have[op.sku] || 0) - 1);
        else if (op.kind === "gift") { if (!gifts.has(op.gift)) { gifts.add(op.gift); coins += op._coins || 0; } }
        else {
          // lo mismo comprado también en otro lado queda una vez y no se cobra otra
          const had = have[op.sku] || 0;
          if (!op._many && had >= (op.level || 1)) continue;
          coins -= op._paid;
          have[op.sku] = had + 1;
          for (const sku of op._gives || []) have[sku] = Math.max(1, have[sku] || 0);
          for (const sku of op._takes || []) have[sku] = 0;
        }
      }
      return { coins: Math.max(0, coins), owed: Math.max(0, -coins), inventory: Object.fromEntries(Object.entries(have).filter(([, q]) => q > 0)), gifts: [...gifts] };
    },
  };
}
