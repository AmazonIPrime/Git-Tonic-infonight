// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import {
  codeConfirmation,
  confirmationValide,
  creerLimiteur,
  egalConstant,
  FENETRE_CONFIRMATION_MS,
  jetonConfigure,
  origineAcceptee,
  porteLeJeton,
} from "./securite";

const JETON = "jeton-de-test-assez-long";

describe("sécurité MCP", () => {
  afterEach(() => {
    delete process.env.MCP_TOKEN;
    delete process.env.MCP_ORIGINES;
  });

  it("refuse un jeton absent ou trop court", () => {
    expect(jetonConfigure()).toBeNull();
    process.env.MCP_TOKEN = "court";
    expect(jetonConfigure()).toBeNull();
    process.env.MCP_TOKEN = ` ${JETON} `;
    expect(jetonConfigure()).toBe(JETON);
  });

  it("compare le jeton porté par l'en-tête Authorization", () => {
    expect(egalConstant("a", "a")).toBe(true);
    expect(egalConstant("a", "ab")).toBe(false);
    expect(porteLeJeton(`Bearer ${JETON}`, JETON)).toBe(true);
    expect(porteLeJeton(`bearer ${JETON}`, JETON)).toBe(true);
    for (const entete of [null, "", "Bearer", JETON, `Basic ${JETON}`, `Bearer ${JETON}x`, `Bearer ${JETON} x`]) {
      expect(porteLeJeton(entete, JETON)).toBe(false);
    }
  });

  it("n'accepte que les origines déclarées", () => {
    expect(origineAcceptee(null)).toBe(true);
    expect(origineAcceptee("https://ailleurs.test")).toBe(false);
    expect(origineAcceptee("")).toBe(false);
    process.env.MCP_ORIGINES = "https://site.test, https://autre.test";
    expect(origineAcceptee("https://autre.test")).toBe(true);
    expect(origineAcceptee("https://ailleurs.test")).toBe(false);
  });

  it("donne un code de confirmation propre à l'action et au jeton", () => {
    const code = codeConfirmation({ nom: "Radio" }, JETON);
    expect(code).toMatch(/^[0-9a-f]{16}$/);
    expect(codeConfirmation({ nom: "Radio" }, JETON)).toBe(code);
    expect(codeConfirmation({ nom: "Gourde" }, JETON)).not.toBe(code);
    expect(codeConfirmation({ nom: "Radio" }, `${JETON}2`)).not.toBe(code);
  });

  it("n'accepte un code que pour son action, son jeton et pendant 5 à 10 minutes", () => {
    const action = { nom: "Radio" };
    const apercu = 7 * FENETRE_CONFIRMATION_MS + 1000;
    const code = codeConfirmation(action, JETON, apercu);
    expect(confirmationValide(code, action, JETON, apercu)).toBe(true);
    expect(confirmationValide(code, action, JETON, apercu + FENETRE_CONFIRMATION_MS)).toBe(true);
    expect(confirmationValide(code, action, JETON, apercu + 2 * FENETRE_CONFIRMATION_MS)).toBe(false);
    expect(confirmationValide(code, action, JETON, apercu - FENETRE_CONFIRMATION_MS)).toBe(false);
    expect(confirmationValide(code, { nom: "Gourde" }, JETON, apercu)).toBe(false);
    expect(confirmationValide(code, action, `${JETON}2`, apercu)).toBe(false);
    for (const invalide of [undefined, 42, "", code.toUpperCase()]) {
      expect(confirmationValide(invalide, action, JETON, apercu)).toBe(false);
    }
    expect(confirmationValide(codeConfirmation(action, JETON), action, JETON)).toBe(true);
  });

  it("limite le nombre de passages par période", () => {
    let instant = 1000;
    const autoriser = creerLimiteur(2, 100, () => instant);
    expect([autoriser(), autoriser(), autoriser()]).toEqual([true, true, false]);
    instant += 100;
    expect(autoriser()).toBe(true);
    expect(creerLimiteur(1, 100)()).toBe(true);
  });
});
