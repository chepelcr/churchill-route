// LA SESIÓN DE TSURU ACCOUNT, hablando directo con Cognito por `fetch`: cargar Amplify entero para seis llamadas pesa más que el
// menú. La cuenta es la misma de Tsuru; el cliente es el del juego, público y sin secreto. Aquí no hay pantallas ni mundo: `fetch`
// y el almacenamiento entran por parámetro (`tools/test-account.mjs`).
//
// Se guarda sólo la sesión (`churchill_session_v1`). La contraseña y los códigos no se guardan nunca.

export const SESSION_KEY = "churchill_session_v1";
// `tsuru-cognito-templates`: el primer reto se contesta con esto para PEDIR el enlace; el enlace y el pase de Google contestan el suyo
const REQUEST_LINK = "__request_link__";
const EARLY_S = 120;   // se renueva un poco antes de que venza

export class AccountError extends Error { constructor(code, status = 0) { super("account.error." + code); this.code = code; this.status = status; } }
const CODES = {
  NotAuthorizedException: "credentials", UserNotFoundException: "credentials", UserNotConfirmedException: "unconfirmed", UsernameExistsException: "exists",
  CodeMismatchException: "code", ExpiredCodeException: "expired", InvalidPasswordException: "password", InvalidParameterException: "invalid",
  LimitExceededException: "limit", TooManyRequestsException: "limit", TooManyFailedAttemptsException: "limit",
};

export const claimsOf = (jwt) => {
  const raw = atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
};
/** El enlace del correo: `#u=<usuario>&t=<pase>`. */
export function readLink(hash) {
  const q = new URLSearchParams(String(hash || "").replace(/^#/, "")), u = q.get("u"), token = q.get("t");
  return u && token ? { username: u, token } : null;
}

export function cognito({ clientId, region, fetch: ask = (...a) => fetch(...a), storage = localStorage, now = Date.now }) {
  const read = () => { try { return JSON.parse(storage.getItem(SESSION_KEY)); } catch { return null; } };
  let session = read(), renewing = null;
  if (!session?.refresh || !session.sub) session = null;
  const write = (next) => {
    session = next;
    try { if (next) storage.setItem(SESSION_KEY, JSON.stringify(next)); else storage.removeItem(SESSION_KEY); } catch { /* modo privado: dura lo que dure la página */ }
  };
  async function call(target, body) {
    let res, data;
    try {
      res = await ask(`https://cognito-idp.${region}.amazonaws.com/`, {
        method: "POST", headers: { "Content-Type": "application/x-amz-json-1.1", "X-Amz-Target": "AWSCognitoIdentityProviderService." + target },
        body: JSON.stringify({ ClientId: clientId, ...body }),
      });
      data = await res.json().catch(() => ({}));
    } catch { throw new AccountError("offline"); }
    if (res.ok) return data;
    const name = String(data.__type || "").split("#").pop(), message = String(data.message || data.Message || "");
    // el pool no manda dos correos en menos de un minuto (`tsuru-cognito-templates`)
    throw new AccountError(message.includes("VerificationCodeRateLimited") ? "wait" : CODES[name] || "unavailable", res.status);
  }
  const start = (AuthFlow, AuthParameters, extra) => call("InitiateAuth", { AuthFlow, AuthParameters, ...extra });
  const reply = (challenge, username, answers, extra) => call("RespondToAuthChallenge", {
    ChallengeName: challenge.ChallengeName, Session: challenge.Session,
    ChallengeResponses: { USERNAME: challenge.ChallengeParameters?.USERNAME || username, ...answers }, ...extra,
  });
  function enter(answer) {
    const got = answer.AuthenticationResult;
    if (!got?.IdToken || !got.RefreshToken) throw new AccountError("unavailable");
    const me = claimsOf(got.IdToken);
    write({ id: got.IdToken, refresh: got.RefreshToken, until: now() + got.ExpiresIn * 1000, sub: me.sub, email: me.email });
    return session;
  }
  async function custom(username, answer, extra) {
    const asked = await start("CUSTOM_AUTH", { USERNAME: username });
    if (asked.ChallengeName !== "CUSTOM_CHALLENGE") throw new AccountError("unavailable");
    return reply(asked, username, { ANSWER: answer }, extra);
  }

  return {
    get session() { return session; },
    /** El token vigente; lo renueva si está por vencer. `signedOut` si la cuenta cerró la sesión; `offline` si no hay red. */
    async token() {
      if (!session) throw new AccountError("signedOut", 401);
      if (session.until - now() > EARLY_S * 1000) return session.id;
      const mine = session;
      return renewing ??= start("REFRESH_TOKEN_AUTH", { REFRESH_TOKEN: mine.refresh }).then(({ AuthenticationResult: got }) => {
        if (session !== mine) throw new AccountError("signedOut", 401);
        write({ ...mine, id: got.IdToken, refresh: got.RefreshToken || mine.refresh, until: now() + got.ExpiresIn * 1000 });
        return session.id;
      }, (error) => { throw error.code === "credentials" ? new AccountError("signedOut", 401) : error; }).finally(() => { renewing = null; });
    },
    async password(email, password) {
      let got = await start("USER_AUTH", { USERNAME: email, PREFERRED_CHALLENGE: "PASSWORD", PASSWORD: password });
      if (got.ChallengeName === "SELECT_CHALLENGE") got = await reply(got, email, { ANSWER: "PASSWORD", PASSWORD: password });
      else if (got.ChallengeName === "PASSWORD") got = await reply(got, email, { PASSWORD: password });
      return enter(got);
    },
    /** Pide un código por correo. Devuelve lo que hay que pasarle a `code`. */
    async askCode(email) {
      let got = await start("USER_AUTH", { USERNAME: email, PREFERRED_CHALLENGE: "EMAIL_OTP" });
      if (got.ChallengeName === "SELECT_CHALLENGE") got = await reply(got, email, { ANSWER: "EMAIL_OTP" });
      if (got.ChallengeName !== "EMAIL_OTP") throw new AccountError("unavailable");
      return { ...got, email };
    },
    async code(asked, digits) {
      const got = await reply(asked, asked.email, { EMAIL_OTP_CODE: digits });
      if (got.ChallengeName) { Object.assign(asked, got); throw new AccountError("code"); }   // se equivocó y todavía puede probar otra vez
      return enter(got);
    },
    /** Un correo sin cuenta contesta lo mismo que uno con cuenta: aquí no se averigua quién tiene. */
    async askLink(email, site) {
      try { await custom(email, REQUEST_LINK, { ClientMetadata: { mode: "request", redirect: site } }); } catch (error) { if (error.code !== "credentials") throw error; }
    },
    /** El enlace del correo, o el pase de un minuto que da el servicio de Google. Sirve una sola vez. */
    async link(username, token) {
      let got;
      try { got = await custom(username, token); } catch (error) { throw error.code === "credentials" ? new AccountError("link") : error; }
      if (got.ChallengeName) throw new AccountError("link");
      return enter(got);
    },
    async signUp({ email, password, firstName, lastName, locale }) {
      const Value = { email, given_name: firstName, family_name: lastName, locale };
      await call("SignUp", { Username: email, Password: password, UserAttributes: Object.entries(Value).map(([Name, V]) => ({ Name, Value: V })) });
    },
    resend: (email) => call("ResendConfirmationCode", { Username: email }),
    /** Confirma el correo y entra sin pedir la contraseña otra vez. `null` si quedó confirmada pero hay que entrar a mano. */
    async confirm(email, digits) {
      const { Session } = await call("ConfirmSignUp", { Username: email, ConfirmationCode: digits });
      if (!Session) return null;
      try { return enter(await start("USER_AUTH", { USERNAME: email }, { Session })); } catch { return null; }
    },
    async forgot(email) { try { await call("ForgotPassword", { Username: email }); } catch (error) { if (error.code !== "credentials") throw error; } },
    reset: (email, digits, password) => call("ConfirmForgotPassword", { Username: email, ConfirmationCode: digits, Password: password }),
    /** Cierra la sesión en el aparato siempre, y en el servidor si hay red. */
    async signOut() {
      const old = session; write(null);
      if (old) await call("RevokeToken", { Token: old.refresh }).catch(() => {});
    },
  };
}

// Las mismas reglas del pool (`customer-cognito.yml`) y de Tsuru Account
export const PASSWORD_RULES = { length: (s) => s.length >= 8, lower: (s) => /[a-z]/.test(s), upper: (s) => /[A-Z]/.test(s), number: (s) => /\d/.test(s), symbol: (s) => /[^a-zA-Z0-9\s]/.test(s) };
export const passwordOk = (s) => s.length <= 256 && !/\s/.test(s) && Object.values(PASSWORD_RULES).every((ok) => ok(s));
