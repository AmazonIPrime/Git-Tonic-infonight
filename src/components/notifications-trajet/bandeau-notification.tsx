"use client";

import { useEffect, useState, type PointerEvent } from "react";
import { Bouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { NIVEAUX, type Niveau } from "@/components/ui/niveaux";
import type { NiveauNotification, NotificationTrajet } from "./file";

/** Balayage vers le haut (comme on range un bandeau de téléphone) ou sur le côté : au-delà, le bandeau est fermé. */
export const SEUIL_BALAYAGE_HAUT_PX = 40;
export const SEUIL_BALAYAGE_COTE_PX = 80;

/** Un déplacement du doigt ferme-t-il la notification ? */
export function balayageFerme(dx: number, dy: number): boolean {
  return dy <= -SEUIL_BALAYAGE_HAUT_PX || Math.abs(dx) >= SEUIL_BALAYAGE_COTE_PX;
}

const STYLE: Record<NiveauNotification, Niveau> = { urgence: "danger", important: "prudence", info: "info" };

type Doigt = { x: number; y: number; dx: number; dy: number };

/** Le bandeau glisse depuis le haut à l'apparition (sauf si l'utilisateur réduit les animations). */
function useEntree(): boolean {
  const [entre, setEntre] = useState(false);
  useEffect(() => {
    const image = requestAnimationFrame(() => setEntre(true));
    return () => cancelAnimationFrame(image);
  }, []);
  return entre;
}

/**
 * Bandeau d'une notification de trajet, posé au-dessus de la consigne : glisse depuis le haut, se ferme d'un balayage
 * (vers le haut ou sur le côté) ou du bouton, et disparaît seul (la file s'en charge). Les urgences sont lues
 * aussitôt par les lecteurs d'écran ; ce que la navigation annonce déjà n'est pas relu.
 */
export function BandeauNotification({ notification, surFermer }: Readonly<{ notification: NotificationTrajet; surFermer: () => void }>) {
  const entre = useEntree();
  const [doigt, setDoigt] = useState<Doigt | null>(null);
  const niveau = NIVEAUX[STYLE[notification.niveau]];
  const urgence = notification.niveau === "urgence";
  let role: "alert" | "status" | undefined;
  if (!notification.dejaSignalee) role = urgence ? "alert" : "status";

  function commencer(e: PointerEvent<HTMLElement>) {
    // Le bouton « Fermer » garde son clic : la capture du pointeur le lui retirerait.
    if (e.target instanceof Element && e.target.closest("button")) return;
    // jsdom (et de vieux navigateurs) n'ont pas la capture : le geste marche sans, il suit juste moins bien hors du bandeau.
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDoigt({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  }
  function bouger(e: PointerEvent<HTMLElement>) {
    if (doigt) setDoigt({ ...doigt, dx: e.clientX - doigt.x, dy: Math.min(0, e.clientY - doigt.y) });
  }
  function relacher() {
    if (doigt && balayageFerme(doigt.dx, doigt.dy)) surFermer();
    setDoigt(null);
  }

  return (
    <section
      role={role}
      aria-label={role ? undefined : "Notification"}
      data-niveau={notification.niveau}
      onPointerDown={commencer}
      onPointerMove={bouger}
      onPointerUp={relacher}
      onPointerCancel={() => setDoigt(null)}
      style={doigt ? { transform: `translate(${doigt.dx}px, ${doigt.dy}px)` } : undefined}
      className={cx(
        "pointer-events-auto flex touch-none items-start gap-3 rounded-2xl p-4 shadow-md motion-safe:transition-[transform,opacity] motion-safe:duration-300",
        niveau.alerte,
        !doigt && !entre && "motion-safe:-translate-y-[130%] motion-safe:opacity-0",
      )}
    >
      <Icone nom={niveau.icone} taille={24} className={cx("mt-0.5 shrink-0", niveau.iconeClasse)} />
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold">{notification.titre}</p>
        {notification.detail && <p className="mt-0.5 text-base">{notification.detail}</p>}
      </div>
      <Bouton variante="discret" taille="icone" aria-label="Fermer la notification" onClick={surFermer} className="-mt-1 -mr-1 shrink-0 text-current">
        <Icone nom="fermer" />
      </Bouton>
    </section>
  );
}
