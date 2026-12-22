import { describe, expect, it } from "vitest";

import { fraseDoRobo,
  FRASES_DO_VEREDITO, lerLeva, ranking, reacoesLiberadas } from "./plateia";
import type { Pedido } from "./regras";
import { alturaDe, captacaoDe, type Instante, nivelDoSom, notaDoRobo, ouvidoDaVez, PISO, POR_SEGUNDO, SOM_FRACO, volumeDe } from "./robo";

const TAXA = 48000;
const tom = (hz: number, forca = 0.3) => Float32Array.from({ length: 2048 }, (_, i) => forca * Math.sin((2 * Math.PI * hz * i) / TAXA));

describe("ouvido do bardo", () => {
  it.each([110, 220, 440, 700])("reconhece a altura de %i Hz", (hz) => {
    expect(Math.abs(alturaDe(tom(hz), TAXA)! - hz) / hz).toBeLessThan(0.02);
  });

  it("reconhece a nota de uma voz com harmônicos, sem cair uma oitava", () => {
    const voz = tom(200).map((v, i) => v + tom(400, 0.25)[i] + tom(600, 0.15)[i]);
    expect(alturaDe(voz, TAXA)!).toBeCloseTo(200, -1);
  });

  it("silêncio e chiado não são voz", () => {
    let semente = 1;
    const chiado = Float32Array.from({ length: 2048 }, () => ((semente = (semente * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
    expect(alturaDe(new Float32Array(2048), TAXA)).toBeNull();
    expect(alturaDe(chiado, TAXA)).toBeNull();
    expect(volumeDe(tom(200))).toBeCloseTo(0.3 / Math.SQRT2, 2);
  });
});

describe("notaDoRobo", () => {
  /** Um minuto: canta 6 de cada 10 segundos. */
  const cantar = (voz: (i: number) => Instante) =>
    Array.from({ length: 60 * POR_SEGUNDO }, (_, i): Instante => (i % 100 < 60 ? voz(i) : { volume: 0.02, altura: null }));

  it("menos de 10 segundos não dá para julgar", () => {
    expect(notaDoRobo(cantar(() => ({ volume: 0.2, altura: 200 })).slice(0, 99))).toBeNull();
  });

  it("voz firme e forte vai bem; voz tremida perde pontos; quem não canta, ou está longe, fica no piso", () => {
    const firme = notaDoRobo(cantar(() => ({ volume: 0.3, altura: 220 })))!;
    const tremida = notaDoRobo(cantar((i) => ({ volume: 0.3, altura: i % 2 ? 220 : 300 })))!;
    const calado = notaDoRobo(cantar(() => ({ volume: 0.02, altura: 220 })))!;
    expect(firme).toBeGreaterThanOrEqual(90);
    expect(tremida).toBeLessThan(firme - 13);
    expect(calado).toBeGreaterThanOrEqual(PISO);
    expect(calado).toBeLessThan(PISO + 4);
  });

  it("cantar mais aumenta a nota e nunca sai de 0 a 100", () => {
    const pouco = notaDoRobo(cantar((i) => (i % 100 < 12 ? { volume: 0.3, altura: 220 } : { volume: 0.02, altura: null })))!;
    const muito = notaDoRobo(cantar(() => ({ volume: 1, altura: 220 })))!;
    expect(pouco).toBeGreaterThan(PISO + 5);
    expect(pouco).toBeLessThan(muito);
    expect(muito).toBeLessThanOrEqual(100);
  });
});

describe("medidor de som", () => {
  it("a régua vai de 0 a 1 e separa captando, baixo e nada", () => {
    expect(nivelDoSom(0)).toBe(0);
    expect(nivelDoSom(1)).toBe(1);
    expect(nivelDoSom(0.05)).toBeLessThan(nivelDoSom(0.2));
    expect([0.2, SOM_FRACO, 0.006, 0.001, 0].map((v) => captacaoDe(nivelDoSom(v)))).toEqual(["captando", "captando", "baixo", "nada", "nada"]);
  });
});

describe("ouvidoDaVez", () => {
  const atual = (status: string) => ({ status, pedido_por: "ana", cantores: [{ pessoa_id: "beto" }, { pessoa_id: null }] });

  it("quem canta ou pediu ouve desde a chamada; os outros são reserva durante a música", () => {
    for (const eu of ["ana", "beto"]) {
      expect(ouvidoDaVez(atual("chamando"), eu)).toBe("palco");
      expect(ouvidoDaVez(atual("cantando"), eu)).toBe("palco");
    }
    expect(ouvidoDaVez(atual("chamando"), "caio")).toBeNull();
    expect(ouvidoDaVez(atual("cantando"), "caio")).toBe("reserva");
  });

  it("no veredito, ninguém ouve", () => {
    for (const eu of ["ana", "caio"]) expect(ouvidoDaVez(atual("veredito"), eu)).toBeNull();
  });
});

describe("plateia", () => {
  it("modo tímido e zoeiras desligadas tiram o que é arremessado", () => {
    expect(reacoesLiberadas(true, false)).toContain("tomate");
    for (const l of [reacoesLiberadas(true, true), reacoesLiberadas(false, false)]) {
      expect(l).toEqual(["aplauso", "coracao", "cerveja", "rosa", "moeda"]);
    }
  });

  it("leva de reações: descarta o que não conhece e corta o exagero", () => {
    expect(lerLeva({ pedido: "x", reacoes: { tomate: 99, bomba: 3, aplauso: -1, constructor: 2 } })).toEqual({
      pedido: "x",
      reacoes: Array(5).fill("tomate"),
    });
    for (const ruim of [null, {}, { pedido: 1, reacoes: {} }, { pedido: "x", reacoes: { bomba: 1 } }]) expect(lerLeva(ruim)).toBeNull();
  });

  it("a frase acompanha a nota e não muda para a mesma música", () => {
    expect(fraseDoRobo("abc", 3, 95)).toBe(fraseDoRobo("abc", 3, 91));
    expect(new Set([95, 75, 50, 10, null].map((n) => fraseDoRobo("abc", 3, n))).size).toBe(5);
    expect(fraseDoRobo("abc", 3, 95, 8)).not.toBe(fraseDoRobo("abc", 3, 95));
  });

  it("frases do veredito: sem repetir na noite e curtas para a TV", () => {
    expect(new Set(Array.from({ length: 20 }, (_, i) => fraseDoRobo("abc", i, 80))).size).toBe(20);
    const todas = Object.values(FRASES_DO_VEREDITO).flat();
    expect(new Set(todas).size).toBe(todas.length);
    expect(todas.filter((f) => f.length > 64)).toEqual([]);
  });

  it("ranking guarda a melhor nota de cada um e ignora música sem nota", () => {
    const p = (nome: string, final: number | null) =>
      ({ titulo: `${nome}-${final}`, cantores: [{ pessoa_id: null, nome }], nota: { final } }) as Pedido;
    const r = ranking({ cantadas: [p("Bia", 60), p("Gus", 80), p("bia", 90), p("Caio", null)], atual: p("Lu", 85) });
    expect(r.map((c) => [c.nome, c.nota])).toEqual([
      ["bia", 90],
      ["Lu", 85],
      ["Gus", 80],
    ]);
  });
});
