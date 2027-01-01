// Las fotos viven aparte del progreso para no llenar localStorage ni serializarlas al ganar monedas.
function album(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("churchill-park", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("photos", { keyPath: "date" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("photos", mode);
        const request = action(tx.objectStore("photos"));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}
export const listPhotos = () => album("readonly", store => store.getAll());
export const getPhoto = date => album("readonly", store => store.get(date));
export const removePhoto = date => album("readwrite", store => store.delete(date));

// Consumir la solicitud dentro del cuadro, antes de que WebGL descarte el buffer.
export function capturePhoto(photo, canvas, place = "mora") {
  if (!photo?.pending) return;
  photo.pending = false;
  delete photo.failedBlob;
  let done;
  photo.ready = new Promise(resolve => { done = resolve; });
  const fail = () => { photo.status = "failed"; photo.show?.(null); done(null); };
  const subject = photo.subject;
  try {
    canvas.toBlob(blob => {
      if (!blob) return fail();
      const row = { date: photo.date ?? Date.now(), blob, subject, place, stamp: photo.stamp };
      photo.show?.(row);
      album("readwrite", store => store.add(row))
        .then(() => { photo.status = "saved"; done(row); }, () => { photo.failedBlob = blob; fail(); });
    }, "image/jpeg", 0.94);
  } catch { fail(); }
}
