import { describe, expect, it } from "vitest";

import { bardoNoCelular, fraseDoRobo, FRASES_DO_VEREDITO, lerLeva, ranking, reacoesLiberadas } from "./plateia";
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
  type Cantor = { canta: number; erro: number; treme: number; foraDaEscala: number; volume: number; fundo?: number; notaSo?: boolean };

  /** Uns 3 minutos de um cantor inventado, com sorteio fixo: frases e pausas, melodia em escala maior. */
  function apresentacao(c: Cantor, semente: number): Instante[] {
    let z = semente;
    const sorte = () => (z = (z * 16807) % 2147483647) / 2147483647;
    const sino = () => Math.sqrt(-2 * Math.log(sorte())) * Math.cos(2 * Math.PI * sorte());
    const fundo = (): Instante => ({
      volume: (c.fundo ?? 0.02) * Math.exp(sino() * 0.2),
      altura: sorte() < 0.25 ? 100 + sorte() * 500 : null,
    });
    const base = 50 + sorte();
    const som: Instante[] = [];
    let grau = 7;
    while (som.length < 180 * POR_SEGUNDO) {
      const fim = som.length + 25 + sorte() * 30;
      const canta = sorte() < c.canta;
      while (som.length < fim) {
        grau = Math.max(0, Math.min(14, grau + Math.round(sino() * 2)));
        const certa = base + 12 * Math.floor(grau / 7) + [0, 2, 4, 5, 7, 9, 11][grau % 7];
        const nota = c.notaSo ? base : certa + sino() * c.erro + (sorte() < c.foraDaEscala ? 1 : 0);
        for (let q = 2 + Math.floor(sorte() * sorte() * 14); q > 0; q--) {
          const altura = 440 * 2 ** ((nota + sino() * c.treme - 69) / 12);
          som.push(canta && sorte() > 0.08 ? { volume: c.volume * Math.exp(sino() * 0.4), altura } : fundo());
        }
      }
      for (let k = 15 + sorte() * 25; k > 0; k--) som.push(fundo());
    }
    return som;
  }
  /** Nota do meio em 15 apresentações: uma só pode ter sorte ou azar. */
  const tipica = (c: Cantor) =>
    Array.from({ length: 15 }, (_, i) => notaDoRobo(apresentacao(c, 1000 + i * 77))!).sort((a, b) => a - b)[7];

  const otimo: Cantor = { canta: 1, erro: 0.17, treme: 0.2, foraDaEscala: 0.02, volume: 0.25 };
  const amigo: Cantor = { canta: 0.9, erro: 0.3, treme: 0.35, foraDaEscala: 0.1, volume: 0.15 };
  const desafinado: Cantor = { canta: 0.8, erro: 0.6, treme: 0.7, foraDaEscala: 0.3, volume: 0.12 };

  it("menos de 10 segundos não dá para julgar", () => {
    expect(notaDoRobo(apresentacao(otimo, 1).slice(0, 99))).toBeNull();
  });

  it("as notas se espalham: quase perfeito, ótimo, mediano, desafinado e quem quase não cantou", () => {
    expect(tipica({ ...otimo, erro: 0.08, treme: 0.12, foraDaEscala: 0 })).toBeGreaterThanOrEqual(97);
    const [a, b, c] = [otimo, amigo, desafinado].map(tipica);
    expect(a).toBeGreaterThanOrEqual(82);
    expect(a).toBeLessThan(97);
    expect(b).toBeGreaterThanOrEqual(50);
    expect(b).toBeLessThan(72);
    expect(c).toBeLessThan(PISO);
    expect(tipica({ ...desafinado, canta: 0.12, volume: 0.2 })).toBeLessThan(20);
  });

  it("uma nota só, por mais firme que seja, não é cantar bem", () => {
    expect(tipica({ ...otimo, notaSo: true, erro: 0 })).toBeLessThan(65);
  });

  it("celular longe ou voz perdida no fundo: ninguém fica abaixo do piso, e quem canta bem ainda vai bem", () => {
    const longe = { volume: 0.007, fundo: 0.002 };
    expect(tipica({ ...desafinado, ...longe })).toBeGreaterThanOrEqual(PISO - 3);
    expect(tipica({ ...otimo, ...longe })).toBeGreaterThan(75);
    expect(notaDoRobo(Array.from({ length: 600 }, () => ({ volume: 0.02, altura: 220 })))).toBe(PISO);
  });

  it("do som à nota: a mesma melodia com voz de verdade, afinada e desafinada", () => {
    const cantar = (erro: (n: number) => number) => {
      const ouvido: Instante[] = [];
      for (let n = 0; n < 40; n++) {
        const hz = 440 * 2 ** ((48 + [0, 4, 7, 9, 12, 11, 7, 5][n % 8] + erro(n) - 69) / 12);
        const voz = Float32Array.from({ length: 2048 }, (_, i) => {
          const f = (2 * Math.PI * hz * i) / TAXA;
          return 0.2 * Math.sin(f) + 0.12 * Math.sin(2 * f) + 0.06 * Math.sin(3 * f) + 0.02 * Math.sin((2 * Math.PI * 97 * i) / TAXA);
        });
        const instante = { volume: volumeDe(voz), altura: alturaDe(voz, TAXA) };
        ouvido.push(...Array<Instante>(5).fill(instante), ...Array<Instante>(4).fill({ volume: 0.014, altura: null }));
      }
      return notaDoRobo(ouvido)!;
    };
    expect(cantar(() => 0)).toBeGreaterThanOrEqual(95);
    expect(cantar((n) => ((n * 7) % 10) / 10)).toBeLessThan(75);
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

  it("o bardo do celular dorme sem noite, faz suspense antes da nota e reage a ela", () => {
    const noite = (status: string, final?: number) =>
      ({ atual: { status, cantores: [{ nome: "Bia" }], nota: final == null ? null : { final } } }) as unknown as Parameters<typeof bardoNoCelular>[0];
    expect(bardoNoCelular(null).humor).toBe("surdo");
    expect(bardoNoCelular({ atual: null }).humor).toBe("bom");
    expect(bardoNoCelular(noite("chamando")).fala).toContain("Bia");
    expect(bardoNoCelular(noite("veredito")).humor).toBe("tambores");
    expect([95, 75, 50, 10].map((n) => bardoNoCelular(noite("veredito", n)).humor)).toEqual(["lenda", "bom", "medio", "ruim"]);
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
