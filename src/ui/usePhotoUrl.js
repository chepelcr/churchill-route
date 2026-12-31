import { useEffect, useState } from "react";

/** La dirección de una foto guardada mientras el componente la muestra. */
export function usePhotoUrl(photo) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!photo) return;
    const src = URL.createObjectURL(photo.blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  return url;
}
