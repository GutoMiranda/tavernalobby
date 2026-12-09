import { describe, expect, it } from "vitest";

import { custoComConfirmados, tabelaCustoEstalagem } from "./custo-estalagem";

describe("Custo por pessoa da estalagem", () => {
  it("tabela de 10 a 16 adultos (R$ 4.600,00)", () => {
    expect(tabelaCustoEstalagem(460_000).map((l) => [l.adultos, l.centavos])).toEqual([
      [10, 46_000],
      [11, 41_818],
      [12, 38_333],
      [13, 35_385],
      [14, 32_857],
      [15, 30_667],
      [16, 28_750],
    ]);
  });

  it("confirmados de agora: 5 adultos o período todo de 4 dias pagam R$ 920,00 (igual a Custos)", () => {
    expect(custoComConfirmados(460_000, [null, null, null, null, null], 4)).toEqual({
      adultos: 5,
      diasPessoa: 20,
      periodoTodoCentavos: 92_000,
      temQuemFicaMenos: false,
    });
  });

  it("exemplo do escopo: R$ 3.000, 9 adultos × 3 dias e 1 × 1 dia → quem fica tudo paga R$ 321,43", () => {
    const r = custoComConfirmados(300_000, [...Array(9).fill(null), 1], 3)!;
    expect(r.diasPessoa).toBe(28);
    expect(r.periodoTodoCentavos).toBe(32_143);
    expect(r.temQuemFicaMenos).toBe(true);
  });

  it("ninguém confirmado: sem linha", () => {
    expect(custoComConfirmados(460_000, [], 4)).toBeNull();
  });
});
