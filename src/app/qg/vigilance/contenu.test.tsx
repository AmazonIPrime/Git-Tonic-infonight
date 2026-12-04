import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connection } from "next/server";
import { listerTests } from "@/lib/data/qg";
import { ContenuVigilance, TESTS_LUS } from "./contenu";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/qg", () => ({ listerTests: vi.fn() }));
vi.mock("./test-vigilance", () => ({
  TestVigilance: ({ precedents }: { precedents: unknown[] }) => <pre>{JSON.stringify(precedents)}</pre>,
}));

describe("contenu de la page de vigilance", () => {
  it("attend la requête, lit les 20 derniers tests et les passe sans leur id", async () => {
    vi.mocked(listerTests).mockReturnValue([{ id: 7, date: "2026-12-04T00:00:00.000Z", tempsMedianMs: 320, fauxDeparts: 1, niveau: "moyenne" }]);
    render(await ContenuVigilance());
    expect(connection).toHaveBeenCalled();
    expect(listerTests).toHaveBeenCalledWith(TESTS_LUS);
    expect(JSON.parse(screen.getByText(/tempsMedianMs/).textContent ?? "")).toEqual([
      { date: "2026-12-04T00:00:00.000Z", tempsMedianMs: 320, fauxDeparts: 1, niveau: "moyenne" },
    ]);
  });
});
