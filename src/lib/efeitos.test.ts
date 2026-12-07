import { describe, expect, it } from "vitest";

import { atributosEfeitos, EFEITOS_PADRAO, lerEfeitos } from "./efeitos";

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
    expect(atributosEfeitos(EFEITOS_PADRAO)).toEqual({
      "data-efeito-abas": "faixa",
      "data-efeito-entrada": "cascata",
      "data-efeito-brilho": "vela",
      "data-efeito-numeros": "contando",
      "data-efeito-botoes": "selo",
    });
  });
});
