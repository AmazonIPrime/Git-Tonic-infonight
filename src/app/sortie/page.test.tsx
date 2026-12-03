import { render, screen } from "@testing-library/react";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import PageSortie from "./page";

vi.mock("./contenu", () => ({ ContenuSortie: () => null }));
vi.mock("./batterie", () => ({
  BatterieTelephone: ({ heuresPrevues }: Readonly<{ heuresPrevues: number | null }>) => <p>Batterie pour {String(heuresPrevues)}</p>,
}));

type Bloc = ReactElement<{ children?: ReactNode }, (props: object) => Promise<ReactElement>>;

function page(searchParams: Record<string, string>) {
  return PageSortie({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) });
}

/** Le bloc batterie est un composant serveur async (dernier Suspense) : on l'exécute comme le ferait Next. */
async function afficherBatterie(searchParams: Record<string, string>) {
  const suspense = Children.toArray(page(searchParams).props.children).at(-1) as Bloc;
  const bloc = suspense.props.children;
  if (!isValidElement<object>(bloc) || typeof bloc.type !== "function") throw new Error("bloc batterie introuvable");
  const composant = bloc.type as (props: object) => Promise<ReactElement>;
  render(await composant(bloc.props));
}

describe("page Préparer une sortie", () => {
  it("affiche son titre", () => {
    render(page({}));
    expect(screen.getByRole("heading", { level: 1, name: "Préparer une sortie" })).toBeInTheDocument();
  });

  it("passe la durée choisie au bloc batterie", async () => {
    await afficherBatterie({ heures: "6", difficulte: "facile" });
    expect(screen.getByText("Batterie pour 6")).toBeInTheDocument();
  });

  it("laisse le bloc batterie demander la durée si elle manque", async () => {
    await afficherBatterie({});
    expect(screen.getByText("Batterie pour null")).toBeInTheDocument();
  });
});
