/** "Do it like this": a short example video when one is available locally (make exemplars). Silent, loops, never autoplays sound. */
import { useEffect, useState } from "react";
import { useT } from "../app/context";

export function Exemplar({ exercise }: { exercise: string }) {
  const { t } = useT();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`/exemplars/${exercise}.mp4`, { method: "HEAD" })
      .then((r) => alive && setOk(r.ok && (r.headers.get("content-type") ?? "").startsWith("video/")))
      .catch(() => alive && setOk(false));
    return () => { alive = false; };
  }, [exercise]);
  if (!ok) return null;
  return (
    <figure className="exemplar">
      <video src={`/exemplars/${exercise}.mp4`} muted loop playsInline controls preload="metadata" aria-label={t("ex.exemplar")} />
      <figcaption className="muted">{t("ex.exemplarCaption")}</figcaption>
    </figure>
  );
}
