// src/render/three/avatars.js — LA GENTE DE TSURU EN 3D: la capa es la del paquete compartido (un esqueleto por persona, la
// malla por aspecto); de aquí sale sólo a qué ritmo salta la gente del puerto (`actors.json → person3d.jumpRate`).
import { buildGeometry, createAvatarLayer as createLayer } from "@chepelcr/tsuru-design-system/avatar3d/three";
import "../../avatar/index.js";
import ACTORS from "../../assets/actors.json" with { type: "json" };

export { buildGeometry };
export const createAvatarLayer = (parent, applyLamps) => createLayer(parent, applyLamps, { jumpRate: ACTORS.person3d.jumpRate });
