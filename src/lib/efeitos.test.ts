import { describe, expect, it } from "vitest";

import { atributosEfeitos, BLOCOS_EFEITOS, EFEITOS, EFEITOS_PADRAO, lerEfeitos, NOMES_EFEITOS } from "./efeitos";

describe("lerEfeitos", () => {
  it("usa o padrão quando o aparelho não guardou nada", () => {
    expect(lerEfeitos(null)).toEqual(EFEITOS_PADRAO);
    expect(lerEfeitos("")).toEqual(EFEITOS_PADRAO);
  });

  it("aplica só as variações válidas guardadas no aparelho", () => {
    const c = lerEfeitos(JSON.stringify({ abas: "icones", brilho: "turbo", numeros: "desligado", outro: "x" }));
    expect(c.abas).toBe("icones");
    expect(c.brilho).toBe(EFEITOS_PADRAO.brilho);
    expect(c.numeros).toBe("desligado");
    expect(c).not.toHaveProperty("outro");
  });

  it("ignora JSON quebrado ou que não é objeto", () => {
    expect(lerEfeitos("{quebrado")).toEqual(EFEITOS_PADRAO);
    expect(lerEfeitos("42")).toEqual(EFEITOS_PADRAO);
    expect(lerEfeitos(JSON.stringify({ abas: "constructor" }))).toEqual(EFEITOS_PADRAO);
  });
});

describe("atributosEfeitos", () => {
  it("gera um data-efeito-* por efeito", () => {
    const attrs = atributosEfeitos(EFEITOS_PADRAO);
    expect(Object.keys(attrs)).toHaveLength(NOMES_EFEITOS.length);
    expect(attrs).toMatchObject({
      "data-efeito-abas": "faixa",
      "data-efeito-entrada": "cascata",
      "data-efeito-recolher": "lacre",
      "data-efeito-acao": "flutuante",
    });
  });

  it("todo padrão é uma variação existente e todo efeito tem bloco", () => {
    for (const nome of NOMES_EFEITOS) {
      expect(Object.keys(EFEITOS[nome].variacoes)).toContain(EFEITOS_PADRAO[nome]);
      expect(Object.keys(BLOCOS_EFEITOS)).toContain(EFEITOS[nome].bloco);
    }
  });
});
