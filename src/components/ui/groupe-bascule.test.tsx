import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GroupeBascule } from "./groupe-bascule";

describe("GroupeBascule", () => {
  it("presse le choix courant et rappelle avec la valeur touchée", () => {
    const surChoix = vi.fn();
    const { container } = render(
      <GroupeBascule
        libelle="Mode"
        valeur="trajet"
        surChoix={surChoix}
        options={[
          { valeur: "trajet", nom: "Tracer un trajet", icone: "trace" },
          { valeur: "lieu", nom: "Poser un lieu" },
        ]}
      />,
    );
    expect(screen.getByRole("group", { name: "Mode" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tracer un trajet" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Poser un lieu" })).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelectorAll("svg")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Poser un lieu" }));
    expect(surChoix).toHaveBeenCalledWith("lieu");
  });
});
