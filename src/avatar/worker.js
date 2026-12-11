// src/avatar/worker.js — EL TALLADO, FUERA DEL CUADRO.
//
// Recibe { key, profile } y devuelve { key, carved } con los búferes TRANSFERIDOS (no copiados): una malla
// de dos mil triángulos son unos cien kilobytes, y copiarlos de vuelta costaría lo que se quería ahorrar.
import { carveAvatar } from "./voxel.js";

self.onmessage = ({ data }) => {
  const { key, profile } = data;
  try {
    const carved = carveAvatar(profile);
    self.postMessage({ key, carved }, [carved.positions.buffer, carved.normals.buffer, carved.colors.buffer,
      carved.skin.buffer, carved.indices.buffer]);
  } catch (error) {
    self.postMessage({ key, error: String(error?.stack || error) });
  }
};
