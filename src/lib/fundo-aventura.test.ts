import { describe, expect, it } from "vitest";

import { caminhoDeFundoValido, tamanhoDoFundo } from "./fundo-aventura";

const ev = "11111111-1111-1111-1111-111111111111";
const outro = "33333333-3333-3333-3333-333333333333";
const arq = "22222222-2222-2222-2222-222222222222.webp";

describe("fundo da carta da aventura", () => {
  it("aceita vazio, o atual ou um novo na pasta da própria aventura", () => {
    expect(caminhoDeFundoValido("", ev, `${ev}/${arq}`)).toBeNull();
    expect(caminhoDeFundoValido(`${ev}/${arq}`, ev, null)).toBe(`${ev}/${arq}`);
    expect(caminhoDeFundoValido("x/y.webp", ev, "x/y.webp")).toBe("x/y.webp");
  });
  it("recusa pasta de outra aventura e caminhos fora do padrão", () => {
    expect(caminhoDeFundoValido(`${outro}/${arq}`, ev, null)).toBe(false);
    expect(caminhoDeFundoValido(`${ev}/../x.webp`, ev, null)).toBe(false);
    expect(caminhoDeFundoValido(`${ev}/${arq.replace("webp", "png")}`, ev, null)).toBe(false);
  });
  it("reduz imagens grandes mantendo a proporção e não aumenta as pequenas", () => {
    expect(tamanhoDoFundo(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(tamanhoDoFundo(1080, 1920)).toEqual({ largura: 900, altura: 1600 });
    expect(tamanhoDoFundo(800, 450)).toEqual({ largura: 800, altura: 450 });
  });
});
