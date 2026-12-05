/** Brightness and sharpness of the live video, sampled twice a second on a tiny canvas (for the face quality guard). */
import { imageStats } from "@regain/vision";
import { useEffect, useRef, type RefObject } from "react";

export function useImageStats(videoRef: RefObject<HTMLVideoElement | null>, active: boolean) {
  const stats = useRef<{ brightness?: number; sharpness?: number }>({});
  useEffect(() => {
    if (!active) return;
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const h = setInterval(() => {
      const v = videoRef.current;
      if (!ctx || !v || v.readyState < 2) return;
      ctx.drawImage(v, 0, 0, 64, 64);
      stats.current = imageStats(ctx.getImageData(0, 0, 64, 64).data, 64, 64);
    }, 500);
    return () => clearInterval(h);
  }, [videoRef, active]);
  return stats;
}
