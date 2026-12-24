// LOS PASES DE LA FERIA GUARDADOS EN LA CUENTA — quien entró con su cuenta los tiene en el servidor, no en el aparato.
//
// El servidor es la autoridad (`churchill-route-backend/migrations/…_launch_gifts.sql`): se le dice qué enlace o a qué juego, y
// él contesta qué queda. Lo de aquí es una COPIA para pintar el botón; cambiarla en la consola no da ni un pase, porque
// montarse con uno espera la respuesta de `use` (`economy.redeem`). Sin cuenta, los pases siguen en el progreso del aparato.

export function accountPasses(client) {
  let passes = [], gifts = [];
  const call = async (fn, args) => {
    const { data, error } = await client.rpc(fn, args);
    if (error || !Array.isArray(data?.passes)) throw new Error("feria.passes.unavailable");
    passes = data.passes; if (Array.isArray(data.gifts)) gifts = data.gifts;
    return data;
  };
  return {
    get passes() { return passes; },
    get gifts() { return gifts; },
    load: () => call("my_ride_passes"),
    /** `used`: los que ya gastó en este aparato antes de entrar a su cuenta; el servidor sólo los puede restar. */
    claim: async (link, used = []) => !!(await call("claim_launch", { link, already_used: used })).granted,
    use: async (ride) => !!(await call("use_ride_pass", { ride })).used,
  };
}
