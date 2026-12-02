import { describe, expect, it } from "vitest";

import {
  arredondarCompra,
  avaliarDespensa,
  type ItemAvaliar,
  publicoPersonalizado,
  referenciaDoItem,
} from "./avaliador-despensa";

let seq = 0;
const item = (name: string, unit: string, quantity: number | null, extra: Partial<ItemAvaliar> = {}): ItemAvaliar => ({
  id: `i${++seq}`,
  name,
  unit,
  quantity,
  quantity_per_person: null,
  is_alcoholic: false,
  unit_price_cents: null,
  ...extra,
});

// 10 pessoas comendo, 4 bebendo, 3 dias.
const publico = publicoPersonalizado(10, 4, 3);

describe("referenciaDoItem", () => {
  it("acha pelo nome e unidade", () => {
    expect(referenciaDoItem("Picanha", "kg")).toEqual({ grupo: "carnes", rotulo: "Carnes", consumoMil: 400 });
  });
  it("converte unidades exatas (kg ↔ g, L ↔ mL, dúzia → un)", () => {
    expect(referenciaDoItem("Linguiça toscana", "g")?.consumoMil).toBe(400_000);
    expect(referenciaDoItem("Café", "kg")?.consumoMil).toBe(15);
    expect(referenciaDoItem("Água", "mL")?.consumoMil).toBe(1_500_000);
  });
  it("sem referência devolve null", () => {
    expect(referenciaDoItem("Vela de aniversário", "un")).toBeNull();
  });
});

describe("arredondarCompra", () => {
  it("kg e L em 1 casa, demais inteiros, sempre para cima", () => {
    expect(arredondarCompra(8_401, "kg")).toBe(8.5);
    expect(arredondarCompra(8_400, "kg")).toBe(8.4);
    expect(arredondarCompra(450, "g")).toBe(1);
    expect(arredondarCompra(13_200, "lata")).toBe(14);
  });
});

describe("avaliarDespensa", () => {
  it("carnes do mesmo grupo somam e dizem até quantas pessoas servem", () => {
    // 0,4 kg/pessoa/dia × 30 pessoas-dia = 12 kg. Lista: 6 + 3 = 9 kg → 22,5 pessoas-dia → 7 pessoas por 3 dias.
    const a = avaliarDespensa([item("Picanha", "kg", 6), item("Linguiça", "kg", 3)], publico);
    const carnes = a.grupos.find((g) => g.rotulo === "Carnes")!;
    expect(carnes.situacao).toBe("falta");
    expect(carnes.coberturaPessoasDia).toBe(22.5);
    expect(carnes.necessidadePessoasDia).toBe(30);
    expect(carnes.servePessoas).toBe(7);
    // Ajuste mantém a proporção: 6 × 30/22,5 = 8 e 3 × 30/22,5 = 4.
    expect(carnes.itens.map((i) => i.proposta)).toEqual([8, 4]);
    expect(a.limite).toEqual({ rotulo: "Carnes", servePessoas: 7 });
  });

  it("exemplo exato: 0,3 × 28 pessoas-dia = 8,4 sem erro de ponto flutuante", () => {
    const a = avaliarDespensa([item("Suco", "L", 8.4, { quantity_per_person: 0.3 })], {
      pessoasDiaComida: 28,
      pessoasDiaAlcool: 0,
      dias: 3,
    });
    expect(a.grupos[0].situacao).toBe("na_medida");
    expect(a.grupos[0].coberturaPessoasDia).toBe(28);
    expect(a.grupos[0].itens[0].proposta).toBe(8.4);
  });

  it("até 25% acima está na medida; acima disso sobra e propõe reduzir", () => {
    // Necessidade 45 L de água (1,5 × 30). 56 L = 124% → na medida. 60 L = 133% → sobra.
    expect(avaliarDespensa([item("Água", "L", 56)], publico).grupos[0].situacao).toBe("na_medida");
    const sobra = avaliarDespensa([item("Água", "L", 60)], publico).grupos[0];
    expect(sobra.situacao).toBe("sobra");
    expect(sobra.itens[0].proposta).toBe(45);
  });

  it("alcoólicos usam só quem bebe e não se misturam com sem álcool", () => {
    // 4 pessoas × 3 dias × 4 latas = 48 latas.
    const a = avaliarDespensa([item("Cerveja", "lata", 24, { is_alcoholic: true })], publico);
    const cerveja = a.grupos[0];
    expect(cerveja.alcoolico).toBe(true);
    expect(cerveja.necessidadePessoasDia).toBe(12);
    expect(cerveja.servePessoas).toBe(2);
    expect(cerveja.itens[0].proposta).toBe(48);
    expect(a.limiteAlcool).toEqual({ rotulo: "Cerveja", servePessoas: 2 });
    expect(a.limite).toBeNull();
  });

  it("sem ninguém para beber, o grupo alcoólico fica sem público e a proposta é zero", () => {
    const a = avaliarDespensa([item("Cerveja", "lata", 24, { is_alcoholic: true })], publicoPersonalizado(10, 0, 2));
    expect(a.grupos[0].situacao).toBe("sem_publico");
    expect(a.grupos[0].itens[0].proposta).toBe(0);
  });

  it("item sem quantidade recebe a necessidade do grupo", () => {
    const a = avaliarDespensa([item("Carvão", "kg", null)], publico);
    expect(a.grupos[0].situacao).toBe("falta");
    expect(a.grupos[0].itens[0].proposta).toBe(9);
  });

  it("item sem referência e sem consumo informado vai para a lista de não avaliados", () => {
    const a = avaliarDespensa([item("Vela", "un", 2)], publico);
    expect(a.semReferencia).toEqual([{ id: expect.any(String), nome: "Vela", unidade: "un" }]);
    expect(a.grupos).toHaveLength(0);
  });

  it("calcula o custo atual e o custo com os ajustes, em centavos", () => {
    // Picanha R$ 79,90/kg: 6 kg = R$ 479,40; ajustada para 12 kg = R$ 958,80. Vela R$ 2,50 × 2 continua.
    const a = avaliarDespensa(
      [item("Picanha", "kg", 6, { unit_price_cents: 7990 }), item("Vela", "un", 2, { unit_price_cents: 250 })],
      publico,
    );
    expect(a.custoAtualCentavos).toBe(47940 + 500);
    expect(a.custoAjustadoCentavos).toBe(95880 + 500);
  });

  it("sugere o básico que falta, com quantidade para o público", () => {
    const a = avaliarDespensa([item("Picanha", "kg", 12)], publico);
    const nomes = a.sugestoes.map((s) => s.grupo);
    expect(nomes).toEqual(expect.arrayContaining(["agua", "carvao", "gelo", "cafe", "cerveja"]));
    expect(nomes).not.toContain("carnes");
    expect(a.sugestoes.find((s) => s.grupo === "carvao")?.quantidade).toBe(9);
    expect(a.sugestoes.find((s) => s.grupo === "cafe")?.quantidade).toBe(450);
    expect(a.sugestoes.find((s) => s.grupo === "cerveja")?.quantidade).toBe(48);
  });

  it("não sugere carvão sem carne nem café para um dia só", () => {
    const a = avaliarDespensa([item("Água", "L", 15)], publicoPersonalizado(10, 0, 1));
    const nomes = a.sugestoes.map((s) => s.grupo);
    expect(nomes).not.toContain("carvao");
    expect(nomes).not.toContain("cafe");
    expect(nomes).not.toContain("cerveja");
  });
});

describe("publicoPersonalizado", () => {
  it("quem bebe nunca passa de quem vai", () => {
    expect(publicoPersonalizado(5, 9, 2)).toEqual({ pessoasDiaComida: 10, pessoasDiaAlcool: 10, dias: 2 });
  });
});
