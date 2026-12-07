import { describe, expect, it } from "vitest";

import { atributosEfeitos, EFEITOS_PADRAO, NOMES_EFEITOS } from "./efeitos";

describe("atributosEfeitos", () => {
  it("gera um data-efeito-* por efeito, com os padrões ligados", () => {
    const attrs = atributosEfeitos(EFEITOS_PADRAO);
    expect(Object.keys(attrs)).toHaveLength(NOMES_EFEITOS.length);
    expect(attrs).toMatchObject({
      "data-efeito-abas": "faixa",
      "data-efeito-entrada": "cascata",
      "data-efeito-recolher": "lacre",
      "data-efeito-acao": "flutuante",
    });
    expect(Object.values(attrs)).not.toContain("desligado");
  });

  it("aceita desligar um efeito", () => {
    expect(atributosEfeitos({ ...EFEITOS_PADRAO, brilho: "desligado" })["data-efeito-brilho"]).toBe("desligado");
  });
});
