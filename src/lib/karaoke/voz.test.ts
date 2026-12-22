import { describe, expect, it } from "vitest";

import {
  acharApito,
  apito,
  atrasoMedido,
  avaliarAtraso,
  desvioDaMusica,
  diferencaDoRelogio,
  lerOla,
  lerPosicao,
  lerSom,
  pareceMicrofonia,
  Ritmo,
  segundoDaTv,
  volumeDaTv,
} from "./voz";

const TAXA = 16000;
/** Barulho repetível, para o teste não depender de sorte. */
function barulho(n: number, forca: number) {
  let s = 7;
  return Float32Array.from({ length: n }, () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647 - 0.5) * 2 * forca;
  });
}

describe("medida do atraso", () => {
  it.each([5, 48, 180, 420])("acha o apito %i ms depois, mesmo baixinho e com barulho", (ms) => {
    const modelo = apito(TAXA);
    const som = barulho(TAXA * 0.65, 0.02);
    const inicio = Math.round((TAXA * ms) / 1000);
    modelo.forEach((v, i) => (som[inicio + i] += v * 0.08));
    expect(Math.abs(acharApito(som, modelo)! - inicio)).toBeLessThan(TAXA * 0.002);
  });
  it("só barulho ou silêncio não vira medida", () => {
    expect(acharApito(barulho(TAXA * 0.65, 0.1), apito(TAXA))).toBeNull();
    expect(acharApito(new Float32Array(TAXA * 0.65), apito(TAXA))).toBeNull();
  });
  it("pede duas medidas que concordem", () => {
    expect(atrasoMedido([200, 47, 51])).toBe(49);
    expect(atrasoMedido([200, null, 50])).toBeNull();
    expect(atrasoMedido([])).toBeNull();
  });
  it("cabo é ótimo e bluetooth é alto", () => {
    expect(avaliarAtraso(40).nota).toBe("otimo");
    expect(avaliarAtraso(100).nota).toBe("bom");
    expect(avaliarAtraso(300).nota).toBe("alto");
  });
});

describe("microfonia", () => {
  const espectro = (picos: Record<number, number>) => Float32Array.from({ length: 512 }, (_, i) => picos[i] ?? -90);
  it("tom puro e forte é microfonia", () => expect(pareceMicrofonia(espectro({ 60: -15, 61: -22 }))).toBe(true));
  it("voz com harmônicos não é", () => expect(pareceMicrofonia(espectro({ 10: -20, 20: -28, 30: -35 }))).toBe(false));
  it("tom fraco não é", () => expect(pareceMicrofonia(espectro({ 60: -50 }))).toBe(false));
});

describe("ritmo com a TV", () => {
  it("acerta o relógio pela resposta mais rápida", () => {
    const idas = [
      { saiu: 0, voltou: 900, tv: 5800 },
      { saiu: 1000, voltou: 1100, tv: 6050 },
    ];
    expect(diferencaDoRelogio(idas)).toBe(5000);
    expect(diferencaDoRelogio([])).toBeNull();
    expect(segundoDaTv({ t: 30, em: 6000 }, 1500, 5000)).toBe(30.5);
  });

  it.each([0.05, 0.4, 0.9])("aprende o atraso de carregar (%f s) e fica firme sem soluçar", (carregar) => {
    const ritmo = new Ritmo();
    let diferenca = -2.4; // a TV começou antes
    let pulos = 0;
    for (let i = 0; i < 60; i++) {
      const extra = ritmo.passo(diferenca + (i % 2 ? 0.02 : -0.02));
      if (extra == null) continue;
      pulos++;
      diferenca = extra - carregar;
    }
    expect(ritmo.firme).toBe(true);
    expect(Math.abs(diferenca)).toBeLessThan(0.1);
    expect(pulos).toBeLessThanOrEqual(3);
  });

  it("com a TV de guia, a música espera a voz ficar pronta", () => {
    expect(desvioDaMusica(true, 60, 0)).toBeCloseTo(-0.06);
    expect(desvioDaMusica(false, 60, 50)).toBeCloseTo(0.05);
  });
});

describe("mensagens e volume da TV", () => {
  const ola = { id: "abcdef12-3456", nome: " Bia ", saida: "tudo_na_caixa", tocando: true, guia: false };
  it("lê o que é válido e recusa o resto", () => {
    expect(lerOla(ola)).toEqual({ ...ola, nome: "Bia" });
    expect(lerOla({ ...ola, saida: "outra" })).toBeNull();
    expect(lerOla({ ...ola, id: "<b>" })).toBeNull();
    expect(lerOla(null)).toBeNull();
    expect(lerPosicao({ pedido: "a", t: 1, em: 2, tocando: true })).toEqual({ pedido: "a", t: 1, em: 2, tocando: true });
    expect(lerPosicao({ pedido: "a", t: NaN, em: 2 })).toBeNull();
  });
  it("a TV só abaixa quando a música já toca no celular", () => {
    const m = lerOla(ola)!;
    expect(volumeDaTv([])).toBe(100);
    expect(volumeDaTv([{ ...m, tocando: false }])).toBe(100);
    expect(volumeDaTv([{ ...m, saida: "voz_na_caixa" }])).toBe(100);
    expect(volumeDaTv([m])).toBe(0);
    expect(volumeDaTv([{ ...m, guia: true }])).toBe(18);
  });
});

describe("lerSom", () => {
  it("aceita só um número de 0 a 1 com identificação curta", () => {
    expect(lerSom({ id: "a", nivel: 0.4, extra: 1 })).toEqual({ id: "a", nivel: 0.4 });
    for (const ruim of [null, {}, { id: "", nivel: 0 }, { id: "a", nivel: 2 }, { id: "a", nivel: NaN }, { id: "x".repeat(41), nivel: 0 }])
      expect(lerSom(ruim)).toBeNull();
  });
});
