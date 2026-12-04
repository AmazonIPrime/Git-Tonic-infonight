import { act, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { formaterHorodatage } from "@/lib/domain/qg";
import { Horodatage, MessageQg } from "./horodatage";

const DATE = "2026-12-03T23:30:00.000Z";

describe("horodatage du QG", () => {
  it("rend côté serveur un texte stable en UTC, qui ne dépend pas du fuseau du serveur", () => {
    expect(renderToString(<Horodatage date={DATE} />)).toBe('<time dateTime="2026-12-03T23:30:00.000Z">03/12 à 23:30 UTC</time>');
  });

  it("affiche l'heure du téléphone une fois dans le navigateur", () => {
    render(<Horodatage date={DATE} />);
    const heure = screen.getByText(formaterHorodatage(DATE));
    expect(heure).toHaveAttribute("dateTime", DATE);
    expect(heure).not.toHaveTextContent("UTC");
  });

  it("s'hydrate sans erreur puis passe à l'heure locale", async () => {
    const conteneur = document.createElement("div");
    conteneur.innerHTML = renderToString(<Horodatage date={DATE} />);
    const erreur = vi.fn();
    const racine = await act(async () => hydrateRoot(conteneur, <Horodatage date={DATE} />, { onRecoverableError: erreur }));
    expect(erreur).not.toHaveBeenCalled();
    expect(conteneur).toHaveTextContent(formaterHorodatage(DATE));
    expect(conteneur).not.toHaveTextContent("UTC");
    act(() => racine.unmount());
  });

  it("affiche l'heure seule sans le jour", () => {
    expect(renderToString(<Horodatage date={DATE} jour={false} />)).toBe('<time dateTime="2026-12-03T23:30:00.000Z">23:30 UTC</time>');
    render(<Horodatage date={DATE} jour={false} />);
    expect(screen.getByText(formaterHorodatage(DATE, { jour: false }))).toHaveAttribute("dateTime", DATE);
  });
});

describe("message du QG avec heures marquées", () => {
  it("rend les heures marquées à l'heure du navigateur et le reste tel quel", () => {
    render(<MessageQg message={`SOS à [[${DATE}]], position inconnue.`} />);
    expect(document.body).toHaveTextContent(`SOS à ${formaterHorodatage(DATE, { jour: false })}, position inconnue.`);
    expect(document.body).not.toHaveTextContent("UTC");
    expect(document.querySelector("time")).toHaveAttribute("dateTime", DATE);
  });

  it("le rend en UTC côté serveur", () => {
    expect(renderToString(<MessageQg message={`Pause jusqu'à [[${DATE}]].`} />)).toContain("23:30 UTC");
  });
});
