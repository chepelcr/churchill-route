import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/index.js";
import { AGE_MAX, NAME_MAX, cleanName, nameProblem, typedName, validAge } from "../../game/profile.js";

// La primera visita y la pestaña Titular validan y guardan los mismos datos.
export function useHolder(player) {
  const initial = useRef(player).current;
  const [draft, setDraft] = useState(initial?.name || "");
  const [draftAge, setDraftAge] = useState(String(initial?.age ?? ""));
  const age = draftAge === "" ? null : Number(draftAge);
  const problem = nameProblem(draft);
  const badAge = age !== null && !validAge(age);
  const name = cleanName(draft);
  const patch = {};
  if (initial && name !== initial.name) patch.name = name;
  if (initial && age !== initial.age) patch.age = age;
  const reset = () => {
    setDraft(initial?.name || "");
    setDraftAge(String(initial?.age ?? ""));
  };
  return { draft, setDraft, draftAge, setDraftAge, problem, badAge, patch, reset,
    invalid: !!initial && (!!problem || badAge) };
}

export function HolderFields({ holder, saving, commit, firstTime = false }) {
  const { draft, setDraft, draftAge, setDraftAge, problem, badAge } = holder;
  const t = useT(), input = useRef(null);
  useEffect(() => { if (firstTime) input.current?.focus({ preventScroll: true }); }, [firstTime]);
  return (
    <div className="profile-name-edit">
      <input ref={input} className="profile-name-input" value={draft} spellCheck={false} disabled={saving}
        autoComplete="nickname" enterKeyHint={firstTime ? "next" : "done"}
        placeholder={t("profile.namePlaceholder")} aria-label={t("profile.namePlaceholder")}
        aria-invalid={!!draft && !!problem}
        onFocus={(e) => e.target.scrollIntoView?.({ block: "center" })}
        onChange={(e) => setDraft(typedName(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") void commit();
        }} />
      {draft && problem && <span className="profile-hint">{t(`profile.name.${problem}`, { n: NAME_MAX })}</span>}
      <label className="profile-age">
        {t("profile.age.optional")}
        <input className="profile-name-input profile-age-input" inputMode="numeric" maxLength={3}
          value={draftAge} disabled={saving} aria-invalid={badAge}
          onChange={(e) => setDraftAge(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => { if (e.key === "Enter") void commit(); }} />
      </label>
      {badAge && <span className="profile-hint">{t("profile.age.range", { n: AGE_MAX })}</span>}
    </div>
  );
}
