import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SlotDataDetective } from "./data-detective";
import { outilsMcpPrevus } from "./ia";
import { SlotCasino } from "./ux";

describe("points d'accroche des défis", () => {
  it("les slots vides ne rendent rien", () => {
    const { container } = render(
      <>
        <SlotDataDetective resultatId="x" libelle="x" />
        <SlotCasino contexte="sortie" />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });
  it("le défi IA annonce au moins 3 tools", () => {
    expect(outilsMcpPrevus.length).toBeGreaterThanOrEqual(3);
  });
});
