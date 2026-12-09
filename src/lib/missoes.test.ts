import { describe, expect, it } from "vitest";

import { andamento, type EntradaMissoes, missoes } from "./missoes";

const evento = (over: Partial<EntradaMissoes["eventos"][number]> = {}): EntradaMissoes["eventos"][number] => ({
  id: "e1",
  name: "Serra",
  phase: "datas",
  date_vote_deadline: null,
  accommodation_vote_deadline: null,
  datas: [{ id: "d1" }, { id: "d2" }],
  reacoesDatas: [{ alvo_id: "d1", person_id: "eu", value: 1 }],
  estalagens: [],
  reacoesEstalagens: [],
  pessoasDoNucleo: 2,
  presencasPendentes: 0,
  depositoAtrasado: null,
  ...over,
});

const base = (over: Partial<EntradaMissoes> = {}): EntradaMissoes => ({
  eventos: [evento()],
  minhaPessoaId: "eu",
  podeCadastrarDatas: false,
  nucleoTemOrigem: true,
  pedidosDeFamilia: [],
  hoje: "2026-12-10",
  ...over,
});

describe("quadro de missões", () => {
  it("conta feitas e pendentes, com as feitas no fim", () => {
    const r = missoes(base());
    expect(r.total).toBe(3);
    expect(r.feitas).toBe(2);
    expect(r.lista.map((m) => [m.categoria, m.feita])).toEqual([
      ["datas", false],
      ["presenca", true],
      ["origem", true],
    ]);
    expect(r.lista[0].texto).toBe("Votar em 1 data candidata");
  });

  it("prazo em até 3 dias é urgente e vem primeiro", () => {
    const r = missoes(
      base({
        nucleoTemOrigem: false,
        eventos: [evento({ date_vote_deadline: "2026-12-12T23:59:00-03:00" })],
      }),
    );
    expect(r.lista[0]).toMatchObject({ categoria: "datas", urgente: true, prazo: "2026-12-12" });
    expect(r.lista.find((m) => m.categoria === "origem")?.urgente).toBe(false);
  });

  it("Baú é opcional e nunca urgente; pedido de família é urgente", () => {
    const r = missoes(
      base({
        eventos: [evento({ depositoAtrasado: "R$ 100,00" })],
        pedidosDeFamilia: [{ id: "p1", de: "Ana" }],
      }),
    );
    const bau = r.lista.find((m) => m.categoria === "bau");
    expect(bau).toMatchObject({ opcional: true, urgente: false });
    expect(r.lista[0]).toMatchObject({
      categoria: "familia",
      urgente: true,
      texto: "Responder ao pedido de família de Ana",
    });
  });

  it("estalagens indisponíveis não pedem voto; sem estalagem, sugerir uma", () => {
    const r = missoes(
      base({
        eventos: [
          evento({
            phase: "estalagens",
            estalagens: [{ id: "a1", unavailable_since: "2026-12-01" }],
          }),
        ],
      }),
    );
    expect(r.lista.find((m) => m.categoria === "estalagens")?.texto).toBe("Sugerir uma estalagem (hospedagem)");
  });

  it("aventuras encerradas não entram", () => {
    expect(missoes(base({ eventos: [evento({ phase: "concluida" })] })).total).toBe(0);
  });
});

describe("andamento da organização", () => {
  it("marca etapas feitas e a atual", () => {
    expect(andamento({ phase: "estalagens", start_date: "2027-01-01", chosen_accommodation_id: null })).toEqual({
      etapas: [
        { nome: "Datas", feita: true, atual: false },
        { nome: "Estalagem", feita: false, atual: true },
        { nome: "Presença", feita: false, atual: false },
        { nome: "Preparativos", feita: false, atual: false },
      ],
      pct: 25,
    });
    expect(andamento({ phase: "concluida", start_date: null, chosen_accommodation_id: null }).pct).toBe(100);
  });
});
