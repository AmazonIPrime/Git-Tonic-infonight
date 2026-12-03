// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decider } from "./actions";
import { appliquerDecision } from "./decisions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));
vi.mock("./decisions", () => ({ appliquerDecision: vi.fn() }));

function formulaire(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries({ signature: "1-2", choix: "corrigee", motif: "double", ...champs })) {
    f.set(cle, valeur);
  }
  return f;
}

describe("action de décision", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(appliquerDecision).mockReturnValue(true);
  });

  it("enregistre la décision avec la sortie affichée", async () => {
    await decider(formulaire({ heures: "2", difficulte: "facile" }));
    expect(appliquerDecision).toHaveBeenCalledWith(
      { signature: "1-2", choix: "corrigee", motif: "double" },
      { heures: 2, difficulte: "facile" },
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("refuse une décision sans motif et garde la sortie dans l'adresse", async () => {
    await expect(decider(formulaire({ motif: " ", heures: "2", difficulte: "facile" }))).rejects.toThrow(
      "redirection /sortie?heures=2&difficulte=facile&controle=refuse",
    );
    expect(appliquerDecision).not.toHaveBeenCalled();
  });

  it("signale une anomalie disparue", async () => {
    vi.mocked(appliquerDecision).mockReturnValue(false);
    await expect(decider(formulaire({}))).rejects.toThrow("redirection /sortie?controle=refuse");
  });

  it("efface le message de refus après une décision acceptée", async () => {
    await expect(decider(formulaire({ refus: "oui" }))).rejects.toThrow("redirection /sortie?");
    expect(appliquerDecision).toHaveBeenCalled();
  });
});
