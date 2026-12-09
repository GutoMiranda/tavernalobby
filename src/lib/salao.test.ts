import { describe, expect, it } from "vitest";

import { pendenciasDaAventura } from "./salao";

const pessoas = [
  { id: "a", is_child: false, user_id: "u1" },
  { id: "b", is_child: false, user_id: "u2" },
  { id: "c", is_child: false, user_id: "u3" },
  { id: "k", is_child: true, user_id: null },
];
const base = {
  id: "ev",
  nome: "Feriadão",
  fase: "estalagens" as const,
  dataDefinida: true,
  estalagemDefinida: false,
  pessoas,
  presencas: [
    { person_id: "a", status: "vai" },
    { person_id: "b", status: "nao_vai" },
    { person_id: "c", status: "pendente" },
  ],
  votaramDatas: new Set<string>(),
  votaramEstalagens: new Set(["a"]),
  podeVerPresenca: true,
};

describe("Pendências do Salão do Mestre", () => {
  it("mostra quem falta votar na fase e quem não respondeu a presença (crianças contam na presença)", () => {
    expect(pendenciasDaAventura(base)).toEqual([
      { texto: "Feriadão: 2 de 3 ainda não votaram nas estalagens", href: "/mestre/aventuras/ev/estalagens" },
      { texto: "Feriadão: 2 pessoas sem resposta na presença", href: "/mestre/aventuras/ev/presenca" },
    ]);
  });

  it("estalagem definida encerra a cobrança de votos; aventura concluída não pede nada", () => {
    expect(pendenciasDaAventura({ ...base, estalagemDefinida: true }).map((p) => p.href)).toEqual([
      "/mestre/aventuras/ev/presenca",
    ]);
    expect(pendenciasDaAventura({ ...base, fase: "concluida" })).toEqual([]);
  });

  it("sem permissão de ver presença, não mostra a linha de presença", () => {
    expect(pendenciasDaAventura({ ...base, podeVerPresenca: false })).toHaveLength(1);
  });
});
