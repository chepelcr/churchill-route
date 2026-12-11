import { useState } from "react";
import { normalizeAvatar } from "../avatar/index.js";

const url = import.meta.env.VITE_PROFILE_BACKEND_URL;
const key = import.meta.env.VITE_PROFILE_PUBLISHABLE_KEY;
const columns = "name,age,avatar,revision";
export const profileAccountsEnabled = !!(url && key);

const table = (client) => client.from("player_profiles");
function profileOf(row) {
  return row && { ...row, avatar: normalizeAvatar(row.avatar) };
}

async function readProfile(client) {
  const { data, error } = await table(client).select(columns).maybeSingle();
  if (error) throw new Error("profile.account.unavailable");
  return profileOf(data);
}

export default function useProfileAccount() {
  const [account, setAccount] = useState(null);

  async function signIn(email, password) {
    const { createClient } = await import("@aws-amplifygen3/backend-client-js");
    // Cada inicio tiene su propio cliente. La sesión y el perfil de cuenta se
    // olvidan al cerrar o recargar, también dentro del WebView.
    const client = createClient(url, key, { auth: { authMode: "token", sessionStore: "memory" } });
    const { data, error } = await client.auth.signIn.email({ email, password });
    if (error || !data?.session) {
      throw new Error(error?.status === 401 || error?.code === "INVALID_EMAIL_OR_PASSWORD"
        ? "profile.account.invalid" : "profile.account.unavailable");
    }
    try {
      setAccount({ client, email, profile: await readProfile(client) });
    } catch (failure) {
      await client.auth.signOut().catch(() => {});
      throw failure;
    }
  }

  async function signOut() {
    setAccount(null);
    try {
      const { error } = await account.client.auth.signOut();
      if (error) throw error;
    } catch {
      throw new Error("profile.account.signedOutLocally");
    }
  }

  async function upload({ name, avatar, age }) {
    const { data, error } = await table(account.client).insert({ name, avatar, age })
      .select(columns).single();
    if (error && error.code !== "WRITE_CONFLICT" && error.code !== "23505") {
      throw new Error("profile.account.unavailable");
    }
    const profile = error ? await readProfile(account.client) : profileOf(data);
    if (!profile) throw new Error("profile.account.unavailable");
    setAccount({ ...account, profile });
  }

  async function update(patch) {
    const { client, profile } = account;
    const { data, error } = await table(client).update(patch).eq("revision", profile.revision)
      .select(columns).maybeSingle();
    if (error) throw new Error("profile.account.unavailable");
    const latest = data ? profileOf(data) : await readProfile(client);
    if (latest) setAccount({ ...account, profile: latest });
    if (!data) throw new Error("profile.account.conflict");
  }

  return { account, signIn, signOut, upload, update };
}
