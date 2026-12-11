// PORT DE TSURU — leé src/avatar/ORIGEN.md antes de tocarlo.
// Fuente: chepelcr/tsuru-design-system @ 8a63da5 (2026-10-30), src/avatar/schema.ts,
// transpilado con el tsc de Tsuru (ES2022, comentarios conservados). Lo que el juego le
// agrega va marcado «CHURCHILL:»; todo lo demás tiene que seguir saliendo idéntico al
// original, y `pnpm smoke:avatar` lo compara cuadro por cuadro.

import catalogData from "./catalog.json" with { type: "json" };
export const catalog = catalogData;
const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (value) => typeof value === "string" && HEX.test(value);
export const item = (slot, id) => catalog.slots[slot].find((entry) => entry.id === id);
/** The colour a piece is drawn in: its own when the item can be tinted, else the catalog's. */
export const pieceColor = (slot, piece) => {
    const entry = item(slot, piece?.id);
    if (entry?.tint !== false && isHex(piece?.color))
        return piece.color.toLowerCase();
    return (entry?.color ?? "#9aa3a6");
};
/** The avatar in the approved client-panel sketch: long wavy hair, green jacket, jeans. */
export const DEFAULT_AVATAR = {
    v: 2,
    body: "standard",
    height: 0,
    weight: 0,
    skin: "#d8a47b",
    facial_hair: "none",
    hair: { style: "wavy", color: "#47302a" },
    top: { id: "jacket", color: "#3f7a4a" },
    bottom: { id: "jeans", color: "#33507a" },
    dress: null,
    shoes: { id: "sneakers", color: "#f4f1ea" },
    bag: null,
    accessories: [],
    wheelchair: { enabled: false, model: "classic", color: "#2b2f36" },
};
const OUTFITS = {
    forest: { top: { id: "jacket", color: "#3f7a4a" }, bottom: { id: "jeans", color: "#33507a" } },
    earth: { top: { id: "sweater", color: "#9c6a3f" }, bottom: { id: "trousers", color: "#5a4632" } },
    ocean: { top: { id: "tee", color: "#346477" }, bottom: { id: "jeans", color: "#33507a" } },
};
/** Maps a first-version avatar onto version 2, keeping what the person chose. */
export const migrateV1 = (old) => {
    const outfit = OUTFITS[old.outfit ?? "forest"] ?? OUTFITS.forest;
    const hair = old.hair === "long" ? "wavy" : old.hair === "curly" ? "curly" : "short";
    return {
        ...DEFAULT_AVATAR,
        hair: { style: hair, color: DEFAULT_AVATAR.hair.color },
        ...outfit,
        dress: null,
        bag: old.accessory === "bag" ? { id: "crossbody", color: "#8a5a33" } : null,
        accessories: old.accessory === "hat" ? [{ id: "hat" }] : [],
        wheelchair: { ...DEFAULT_AVATAR.wheelchair, enabled: old.accessory === "wheelchair" },
    };
};
const proportionOf = (name, value) => {
    const { min, max } = catalog.proportions[name];
    return typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : 0;
};
const piece = (slot, value) => {
    if (!value || typeof value !== "object")
        return null;
    const { id, color } = value;
    const entry = typeof id === "string" ? item(slot, id) : undefined;
    if (!entry)
        return null;
    return isHex(color) && entry.tint !== false ? { id: entry.id, color: color.toLowerCase() } : { id: entry.id };
};
/**
 * Any stored value → a drawable version-2 avatar. Version 1 is upgraded; unknown
 * IDs fall back to the default piece; at most one accessory per group and the
 * catalog limit are kept; a dress replaces top and bottom.
 */
export const normalizeAvatar = (value) => {
    if (!value || typeof value !== "object")
        return structuredClone(DEFAULT_AVATAR);
    const raw = value;
    if (raw.v !== 2)
        return migrateV1(raw);
    const d = DEFAULT_AVATAR;
    const hair = (raw.hair ?? {});
    const chair = (raw.wheelchair ?? {});
    const dress = piece("dress", raw.dress);
    const groups = new Set();
    const accessories = [];
    for (const entry of Array.isArray(raw.accessories) ? raw.accessories : []) {
        const p = piece("accessory", entry);
        const group = p && item("accessory", p.id)?.group;
        if (!p || !group || groups.has(group) || accessories.length >= catalog.limits.accessories)
            continue;
        groups.add(group);
        accessories.push(p);
    }
    const broad = raw.body === "broad" && raw.weight === undefined;
    return {
        v: 2,
        body: broad ? "standard" : item("body", raw.body)?.id ?? d.body,
        height: proportionOf("height", raw.height),
        weight: broad ? 1 : proportionOf("weight", raw.weight),
        skin: isHex(raw.skin) ? raw.skin.toLowerCase() : d.skin,
        facial_hair: item("facial_hair", raw.facial_hair)?.id ?? d.facial_hair,
        hair: {
            style: item("hair", hair.style)?.id ?? d.hair.style,
            color: isHex(hair.color) ? hair.color.toLowerCase() : d.hair.color,
        },
        top: dress ? null : piece("top", raw.top) ?? d.top,
        bottom: dress ? null : piece("bottom", raw.bottom) ?? d.bottom,
        dress,
        shoes: piece("shoes", raw.shoes) ?? d.shoes,
        bag: piece("bag", raw.bag),
        accessories,
        wheelchair: {
            enabled: chair.enabled === true,
            model: item("wheelchair", chair.model)?.id ?? d.wheelchair.model,
            color: isHex(chair.color) ? chair.color.toLowerCase() : d.wheelchair.color,
        },
    };
};
/** Reasons a profile would be refused by the server (empty = valid). */
export const validateAvatar = (value) => {
    const errors = [];
    const known = (slot, id) => (id && item(slot, id) ? null : `${slot}: ${id ?? "∅"}`);
    if (value.v !== 2)
        errors.push("v: must be 2");
    for (const problem of [
        known("body", value.body),
        known("facial_hair", value.facial_hair),
        known("hair", value.hair?.style),
        known("shoes", value.shoes?.id),
        known("wheelchair", value.wheelchair?.model),
        value.bag ? known("bag", value.bag.id) : null,
    ])
        if (problem)
            errors.push(`unknown ${problem}`);
    if (value.dress) {
        if (value.top || value.bottom)
            errors.push("a dress replaces top and bottom");
        const problem = known("dress", value.dress.id);
        if (problem)
            errors.push(`unknown ${problem}`);
    }
    else {
        if (!value.top || known("top", value.top.id))
            errors.push("top is required without a dress");
        if (!value.bottom || known("bottom", value.bottom.id))
            errors.push("bottom is required without a dress");
    }
    for (const [name, hex] of [
        ["skin", value.skin],
        ["hair.color", value.hair?.color],
        ["wheelchair.color", value.wheelchair?.color],
    ])
        if (!isHex(hex))
            errors.push(`${name}: not #RRGGBB`);
    for (const p of [value.top, value.bottom, value.dress, value.shoes, value.bag, ...(value.accessories ?? [])])
        if (p?.color !== undefined && !isHex(p.color))
            errors.push(`${p.id}.color: not #RRGGBB`);
    if ((value.accessories ?? []).length > catalog.limits.accessories)
        errors.push("too many accessories");
    for (const name of ["height", "weight"]) {
        const { min, max } = catalog.proportions[name];
        const v = value[name];
        if (!Number.isInteger(v) || v < min || v > max)
            errors.push(`${name}: integer ${min}…${max}`);
    }
    const groups = new Set();
    for (const a of value.accessories ?? []) {
        const group = item("accessory", a.id)?.group;
        if (!group)
            errors.push(`unknown accessory: ${a.id}`);
        else if (groups.has(group))
            errors.push(`one accessory per group: ${group}`);
        else
            groups.add(group);
    }
    return errors;
};
/** The pose an avatar uses: a wheelchair always means seated. */
export const poseFor = (profile, wanted = "stand") => profile.wheelchair.enabled ? "sit" : wanted;
/** A stable key for caches and for "has this changed?" checks. */
export const avatarKey = (profile) => JSON.stringify(profile);
