import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { balayageFerme, BandeauNotification, SEUIL_BALAYAGE_COTE_PX, SEUIL_BALAYAGE_HAUT_PX } from "./bandeau-notification";
import type { NotificationTrajet } from "./file";

const notif = (extra: Partial<NotificationTrajet> = {}): NotificationTrajet => ({ id: 1, cle: "k", niveau: "info", titre: "Étape Camp 2", detail: "À moins de 200 m", ...extra });

describe("balayageFerme", () => {
  it("ferme vers le haut ou sur le côté au-delà du seuil, pas pour un simple effleurement", () => {
    expect(balayageFerme(0, -SEUIL_BALAYAGE_HAUT_PX)).toBe(true);
    expect(balayageFerme(0, -(SEUIL_BALAYAGE_HAUT_PX - 1))).toBe(false);
    expect(balayageFerme(SEUIL_BALAYAGE_COTE_PX, 0)).toBe(true);
    expect(balayageFerme(-SEUIL_BALAYAGE_COTE_PX, -5)).toBe(true);
    expect(balayageFerme(SEUIL_BALAYAGE_COTE_PX - 1, 0)).toBe(false);
    // Vers le bas : on ne ferme pas (le bandeau est collé en haut).
    expect(balayageFerme(0, 120)).toBe(false);
  });
});

describe("BandeauNotification", () => {
  it("affiche le titre et le détail ; une urgence est lue aussitôt, une info poliment", () => {
    const { rerender } = render(<BandeauNotification notification={notif({ niveau: "urgence", titre: "Signal GPS perdu" })} surFermer={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Signal GPS perdu");
    expect(screen.getByRole("alert")).toHaveTextContent("À moins de 200 m");
    rerender(<BandeauNotification notification={notif({ niveau: "important" })} surFermer={vi.fn()} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Étape Camp 2")).toBeInTheDocument();
  });

  it("n'est pas relue par les lecteurs d'écran quand la navigation l'a déjà annoncée", () => {
    render(<BandeauNotification notification={notif({ niveau: "important", dejaSignalee: true })} surFermer={vi.fn()} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("region", { name: "Notification" })).toHaveTextContent("Étape Camp 2");
  });

  it("se ferme au bouton, sans que le balayage s'en mêle", () => {
    const surFermer = vi.fn();
    render(<BandeauNotification notification={notif()} surFermer={surFermer} />);
    const bouton = screen.getByRole("button", { name: "Fermer la notification" });
    fireEvent.pointerDown(bouton, { pointerId: 1, clientX: 10, clientY: 100 });
    fireEvent.pointerUp(bouton, { pointerId: 1, clientX: 10, clientY: 100 });
    fireEvent.click(bouton);
    expect(surFermer).toHaveBeenCalledTimes(1);
  });

  it("se ferme d'un balayage vers le haut et suit le doigt pendant le geste", () => {
    const surFermer = vi.fn();
    render(<BandeauNotification notification={notif()} surFermer={surFermer} />);
    const bandeau = screen.getByRole("status");
    fireEvent.pointerDown(bandeau, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 105, clientY: 70 });
    expect(bandeau.style.transform).toBe("translate(5px, -30px)");
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 105, clientY: 40 });
    fireEvent.pointerUp(bandeau, { pointerId: 1, clientX: 105, clientY: 40 });
    expect(surFermer).toHaveBeenCalledTimes(1);
    expect(bandeau.style.transform).toBe("");
  });

  it("se ferme d'un balayage sur le côté", () => {
    const surFermer = vi.fn();
    render(<BandeauNotification notification={notif()} surFermer={surFermer} />);
    const bandeau = screen.getByRole("status");
    fireEvent.pointerDown(bandeau, { pointerId: 1, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 90, clientY: 102 });
    fireEvent.pointerUp(bandeau, { pointerId: 1, clientX: 90, clientY: 102 });
    expect(surFermer).toHaveBeenCalledTimes(1);
  });

  it("revient en place sans fermer si le geste est trop court, annulé ou vers le bas", () => {
    const surFermer = vi.fn();
    render(<BandeauNotification notification={notif()} surFermer={surFermer} />);
    const bandeau = screen.getByRole("status");
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 0, clientY: 0 });
    expect(bandeau.style.transform).toBe("");
    fireEvent.pointerDown(bandeau, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 100, clientY: 90 });
    fireEvent.pointerUp(bandeau, { pointerId: 1, clientX: 100, clientY: 90 });
    fireEvent.pointerDown(bandeau, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 100, clientY: 20 });
    fireEvent.pointerCancel(bandeau, { pointerId: 1 });
    fireEvent.pointerDown(bandeau, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bandeau, { pointerId: 1, clientX: 100, clientY: 300 });
    fireEvent.pointerUp(bandeau, { pointerId: 1, clientX: 100, clientY: 300 });
    expect(surFermer).not.toHaveBeenCalled();
    expect(bandeau.style.transform).toBe("");
  });
});
