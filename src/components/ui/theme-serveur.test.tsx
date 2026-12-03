// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BoutonTheme, ScriptTheme } from "./theme";

describe("thème au rendu serveur", () => {
  it("émet un script exécutable (text/javascript) pour poser la classe avant la peinture", () => {
    const html = renderToString(<ScriptTheme />);
    expect(html).toContain('type="text/javascript"');
    expect(html).toContain("localStorage.getItem");
  });

  it("rend la bascule en clair, comme le premier rendu du client", () => {
    expect(renderToString(<BoutonTheme />)).toContain('aria-pressed="false"');
  });
});
