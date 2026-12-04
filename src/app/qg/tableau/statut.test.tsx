import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ConstatQg } from "@/lib/domain/qg-contrat";
import { formaterHorodatage } from "@/lib/domain/qg";
import { Statut } from "./statut";

const SOS: ConstatQg = { cle: "sos:12", gravite: "alerte", message: "SOS déclenché à 01:02.", acquittement: null };
const INACTIVITE: ConstatQg = { cle: "inactivite:x", gravite: "alerte", message: "Aucun signe de vie depuis 40 min.", acquittement: null };
const BATTERIE: ConstatQg = { cle: "batterie:x", gravite: "surveiller", message: "Batterie à 15 %.", acquittement: null };

function afficher(statut: "ok" | "surveiller" | "alerte", raison: string, constats: ConstatQg[], operateur = "Marie", enCours: string | null = null) {
  const surPrendreEnCharge = vi.fn();
  render(<Statut etat={{ statut, raison, constats }} operateur={operateur} enCours={enCours} surPrendreEnCharge={surPrendreEnCharge} />);
  return surPrendreEnCharge;
}

describe("statut du QG", () => {
  it("OK : le mot et la raison, sans liste ni bouton", () => {
    afficher("ok", "Tout va bien : dernier signe de vie il y a 3 min.", []);
    expect(screen.getByRole("alert")).toHaveTextContent("OK");
    expect(screen.getByText("Tout va bien : dernier signe de vie il y a 3 min.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("À SURVEILLER : la raison seule, sans prise en charge (rien ne sonne)", () => {
    afficher("surveiller", BATTERIE.message, [BATTERIE]);
    expect(screen.getByRole("alert")).toHaveTextContent("À SURVEILLER");
    expect(screen.getByText("Batterie à 15 %.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("ALERTE : la raison, les autres constats, un bouton « Pris en charge » par alerte", () => {
    const prendre = afficher("alerte", SOS.message, [SOS, INACTIVITE, BATTERIE]);
    expect(screen.getByRole("alert")).toHaveTextContent("ALERTE");
    expect(screen.getAllByText(SOS.message)).toHaveLength(1);
    const autres = within(screen.getByRole("list", { name: "Autres constats" })).getAllByRole("listitem");
    expect(autres.map((li) => li.textContent)).toEqual([expect.stringContaining("Alerte : Aucun signe de vie depuis 40 min."), "À surveiller : Batterie à 15 %."]);
    const boutons = screen.getAllByRole("button", { name: /Prendre en charge/ });
    expect(boutons).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: `Prendre en charge : ${SOS.message}` }));
    expect(prendre).toHaveBeenCalledWith("sos:12");
  });

  it("montre qui a pris en charge et quand", () => {
    afficher("alerte", SOS.message, [{ ...SOS, acquittement: { par: "Marie", le: "2026-12-04T01:05:00.000Z" } }]);
    expect(screen.getByText(/Pris en charge par Marie à/)).toHaveTextContent(formaterHorodatage("2026-12-04T01:05:00.000Z", { jour: false }));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("bloque la prise en charge sans nom d'opérateur, et pendant un envoi", () => {
    afficher("alerte", SOS.message, [SOS], "");
    expect(screen.getByRole("button", { name: /Prendre en charge/ })).toBeDisabled();
  });

  it("indique l'envoi en cours sur le bon constat", () => {
    afficher("alerte", SOS.message, [SOS, INACTIVITE], "Marie", "sos:12");
    expect(screen.getByRole("button", { name: `Prendre en charge : ${SOS.message}` })).toHaveTextContent("Envoi…");
    expect(screen.getByRole("button", { name: `Prendre en charge : ${INACTIVITE.message}` })).toBeDisabled();
  });

  it("liste tous les constats quand la raison n'en reprend aucun", () => {
    afficher("surveiller", "Autre raison.", [BATTERIE]);
    expect(within(screen.getByRole("list", { name: "Autres constats" })).getByText("Batterie à 15 %.")).toBeInTheDocument();
  });
});
