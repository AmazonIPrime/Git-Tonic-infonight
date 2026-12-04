import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { consoliderEtat, type EntreesEtat } from "@/lib/domain/qg-etat";
import { etatDeTest } from "./etat-de-test";
import { TableauDeBord } from "./tableau-de-bord";

vi.mock("./carte-qg", () => ({ CarteQg: () => <p>carte du QG</p> }));
vi.mock("../alerte-sonore", () => ({
  AlerteSonore: ({ alerteNonAcquittee, cles }: { alerteNonAcquittee: boolean; cles: string[] }) => (
    <p>
      son : {String(alerteNonAcquittee)} {cles.join(",")}
    </p>
  ),
}));

const SOS = { cle: "sos:12", gravite: "alerte" as const, message: "SOS déclenché à 01:02.", acquittement: null };
const ALERTE = etatDeTest({ statut: "alerte", raison: SOS.message, constats: [SOS], alerteNonAcquittee: true });
const PRIS = etatDeTest({
  genereLe: "2026-12-04T01:00:30.000Z",
  statut: "alerte",
  raison: SOS.message,
  constats: [{ ...SOS, acquittement: { par: "Marie", le: "2026-12-04T01:00:20.000Z" } }],
  alerteNonAcquittee: false,
});

const fetchFaux = vi.fn();
const acquitter = vi.fn();
const clore = vi.fn();

function afficher(etat = ALERTE) {
  return render(<TableauDeBord etatInitial={etat} acquitter={acquitter} clore={clore} />);
}

function nommer(nom: string) {
  fireEvent.change(screen.getByLabelText("Ton nom d'opérateur"), { target: { value: nom } });
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
}

describe("tableau de bord du QG", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchFaux);
    fetchFaux.mockResolvedValue({ ok: true, json: async () => PRIS } as Response);
    acquitter.mockResolvedValue(true);
    clore.mockResolvedValue(true);
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("assemble statut, carte, mesures, journal et son piloté par les alertes non prises en charge", () => {
    afficher();
    expect(screen.getByRole("alert")).toHaveTextContent("ALERTE");
    expect(screen.getByText("carte du QG")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Dernier signe de vie" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Journal" })).toBeInTheDocument();
    expect(screen.getByText("son : true sos:12")).toBeInTheDocument();
    expect(screen.getByText(/Mis à jour il y a/)).toBeInTheDocument();
  });

  it("met le statut avant la boîte de l'opérateur et du son, pour qu'il se lise d'un coup d'œil sur téléphone", () => {
    afficher();
    const statut = screen.getByRole("region", { name: "État de l'explorateur" });
    const operateur = screen.getByLabelText("Ton nom d'opérateur");
    const son = screen.getByText(/son : true/);
    expect(statut.compareDocumentPosition(operateur) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(statut.compareDocumentPosition(son) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("demande le nom de l'opérateur avant la prise en charge, puis acquitte et relit l'état", async () => {
    afficher();
    expect(screen.getByText(/Indique ton nom d'opérateur/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Prendre en charge/ })).toBeDisabled();
    nommer("Marie");
    expect(screen.getByText("Marie")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Prendre en charge/ })));
    expect(acquitter).toHaveBeenCalledWith("sos:12", "Marie");
    expect(fetchFaux).toHaveBeenCalledWith("/api/qg/etat", expect.anything());
    expect(screen.getByText(/Pris en charge par Marie/)).toBeInTheDocument();
    expect(screen.getByText("son : false")).toBeInTheDocument();
  });

  it("permet de changer de nom d'opérateur", () => {
    localStorage.setItem("qg-operateur", "Marie");
    afficher();
    fireEvent.click(screen.getByRole("button", { name: "Changer" }));
    nommer("Hakim");
    expect(screen.getByText("Hakim")).toBeInTheDocument();
  });

  it("dit quand la prise en charge est refusée ou impossible", async () => {
    localStorage.setItem("qg-operateur", "Marie");
    acquitter.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("réseau"));
    fetchFaux.mockResolvedValue({ ok: true, json: async () => ALERTE } as Response);
    afficher();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Prendre en charge/ })));
    expect(screen.getByText(/Prise en charge refusée/)).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Prendre en charge/ })));
    expect(screen.getByText(/Envoi impossible/)).toBeInTheDocument();
  });

  it("clôt un SOS ouvert depuis le journal", async () => {
    localStorage.setItem("qg-operateur", "Marie");
    clore.mockResolvedValueOnce(false);
    afficher(
      etatDeTest({
        journal: [
          { id: "sos:12", type: "sos", date: "2026-12-04T00:59:00.000Z", titre: "SOS", detail: null, gravite: "alerte", position: null, acquittement: null, clos: null, idEvenement: 12 },
        ],
      }),
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Clore : SOS" })));
    expect(clore).toHaveBeenCalledWith(12, "Marie");
    expect(screen.getByText(/Clôture refusée/)).toBeInTheDocument();
  });

  it("annonce que le QG est hors ligne quand la relecture échoue", async () => {
    fetchFaux.mockRejectedValue(new Error("hors ligne"));
    afficher();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Actualiser" })));
    expect(screen.getByText(/QG hors ligne : dernière donnée de/)).toBeInTheDocument();
  });

  it("dit honnêtement que rien n'a été reçu sur une base vide", () => {
    afficher(etatDeTest());
    expect(screen.getByRole("alert")).toHaveTextContent("À SURVEILLER");
    expect(screen.getByText(/Aucune donnée reçue du téléphone/)).toBeInTheDocument();
    expect(screen.getByText(/Le journal est vide/)).toBeInTheDocument();
  });

  describe("avec l'état produit par les vraies règles du statut (consoliderEtat)", () => {
    const MAINTENANT = new Date("2026-12-04T01:00:00.000Z");
    const VIDE: EntreesEtat = {
      tests: [],
      derniersSignes: [],
      signesRecents: [],
      relances: [],
      battements: [],
      evenements: [],
      acquittements: [],
      chaleur: null,
      robots: [],
      trajet: null,
      contacts: { liste: [], misAJourLe: null },
    };

    it("base vide : À SURVEILLER, la raison une seule fois, rien d'inventé", () => {
      afficher(consoliderEtat(VIDE, MAINTENANT));
      expect(screen.getByRole("alert")).toHaveTextContent("À SURVEILLER");
      expect(screen.getAllByText(/Aucune donnée reçue du téléphone/)).toHaveLength(1);
      expect(screen.queryByRole("list", { name: "Autres constats" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Prendre en charge/ })).not.toBeInTheDocument();
    });

    it("SOS ouvert : un seul « Pris en charge » sous la raison, « Clore » au journal, le son prévenu", () => {
      localStorage.setItem("qg-operateur", "Marie");
      const etat = consoliderEtat(
        {
          ...VIDE,
          derniersSignes: [{ type: "checkin", date: "2026-12-04T00:55:00.000Z" }],
          evenements: [
            { id: 12, type: "sos", date: "2026-12-04T00:58:00.000Z", position: { lat: -24.7, lon: 15.3, precisionM: 8, mesureeLe: "2026-12-04T00:58:00.000Z" }, jusqua: null, cible: null, clos: null },
          ],
        },
        MAINTENANT,
      );
      afficher(etat);
      expect(screen.getByRole("alert")).toHaveTextContent("ALERTE");
      const boutons = screen.getAllByRole("button", { name: /Prendre en charge/ });
      expect(boutons).toHaveLength(1);
      const autres = screen.queryByRole("list", { name: "Autres constats" });
      if (autres) expect(within(autres).queryByRole("button", { name: /Prendre en charge/ })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Clore/ })).toBeEnabled();
      expect(screen.getByText(/son : true sos:/)).toBeInTheDocument();
    });
  });
});
