import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CATEGORIAS, CONQUISTAS } from "./catalogo";
import { avisosParaMostrar, montarSalao } from "./salao";

describe("catálogo das conquistas", () => {
  it("tem 50, com ids únicos, 6 lendárias e 10 secretas", () => {
    expect(CONQUISTAS).toHaveLength(50);
    expect(new Set(CONQUISTAS.map((c) => c.id)).size).toBe(50);
    expect(CONQUISTAS.filter((c) => c.nivel === "lendaria")).toHaveLength(6);
    expect(CONQUISTAS.filter((c) => c.secreta)).toHaveLength(10);
    expect(CONQUISTAS.every((c) => CATEGORIAS.some((k) => k.id === c.categoria))).toBe(true);
    expect(CONQUISTAS.filter((c) => c.secreta).every((c) => c.dica)).toBe(true);
  });

  it("bate com a migração (ids, nomes e níveis)", () => {
    const sql = readFileSync(join(__dirname, "../../../supabase/migrations/20261210000200_conquistas.sql"), "utf8");
    const linhas = [...sql.matchAll(/^\s+\('([a-z_0-9]+)', '((?:[^']|'')+)', '([a-z]+)'\)/gm)].map((m) => ({
      id: m[1],
      nome: m[2].replace(/''/g, "'"),
      nivel: m[3],
    }));
    expect(linhas).toEqual(CONQUISTAS.map((c) => ({ id: c.id, nome: c.nome, nivel: c.nivel })));
  });

  it("nenhuma conquista do Baú fala em cobrar; todas dizem que é opcional", () => {
    const bau = CONQUISTAS.filter((c) => c.categoria === "bau");
    expect(bau.every((c) => /opcional/.test(c.como))).toBe(true);
  });
});

describe("Salão de Troféus", () => {
  it("conta feitas, por nível e progresso das metas", () => {
    const s = montarSalao(
      [
        { achievement_id: "bem_vindo", unlocked_at: "2026-11-24T10:00:00Z" },
        { achievement_id: "coruja", unlocked_at: "2026-12-05T06:00:00Z" },
      ],
      { mensagens: 37, itens: 4 },
    );
    expect(s.total).toBe(50);
    expect(s.feitas).toBe(2);
    expect(s.pct).toBe(4);
    expect(s.porNivel.bronze.feitas).toBe(1);
    expect(s.porNivel.prata.feitas).toBe(1);
    const todas = s.secoes.flatMap((x) => x.itens);
    expect(todas.find((c) => c.id === "bardo")?.progresso).toEqual({ atual: 37, alvo: 100, pct: 37 });
    expect(todas.find((c) => c.id === "coruja")?.estado).toBe("ganha");
    expect(todas.find((c) => c.id === "indeciso")?.estado).toBe("oculta");
    expect(todas.find((c) => c.id === "olheiro")?.estado).toBe("bloqueada");
    expect(s.maisPerto?.id).toBe("lista_10");
    expect(s.recentes.map((c) => c.id)).toEqual(["coruja", "bem_vindo"]);
  });

  it("progresso nunca passa da meta", () => {
    const s = montarSalao([], { mensagens: 5000 });
    const lenda = s.secoes.flatMap((x) => x.itens).find((c) => c.id === "lenda_falatorio");
    expect(lenda?.progresso).toEqual({ atual: 1000, alvo: 1000, pct: 100 });
  });
});

describe("avisos de conquista", () => {
  it("as antigas viram um aviso só; as novas, uma a uma com o número", () => {
    const { avisos, sobra } = avisosParaMostrar(
      [
        { achievement_id: "bem_vindo", unlocked_at: "2026-12-10T00:00:00Z", retroativa: true },
        { achievement_id: "primeiro_voto", unlocked_at: "2026-12-10T00:00:00Z", retroativa: true },
        { achievement_id: "olheiro", unlocked_at: "2026-12-10T10:00:00Z" },
      ],
      10,
    );
    expect(avisos).toEqual([
      { tipo: "resumo", quantidade: 2 },
      { tipo: "conquista", conquista: expect.objectContaining({ id: "olheiro" }), numero: 10 },
    ]);
    expect(sobra).toBe(0);
  });

  it("mostra no máximo 3 e conta o resto", () => {
    const ids = ["olheiro", "critico", "primeiro_voto", "arauto", "curioso"];
    const { avisos, sobra } = avisosParaMostrar(
      ids.map((id, i) => ({ achievement_id: id, unlocked_at: `2026-12-10T10:0${i}:00Z` })),
      5,
    );
    expect(avisos).toHaveLength(3);
    expect(avisos[0]).toMatchObject({ numero: 1 });
    expect(sobra).toBe(2);
  });

  it("ignora ids que não estão no catálogo", () => {
    expect(avisosParaMostrar([{ achievement_id: "nao_existe", unlocked_at: "x" }], 1).avisos).toEqual([]);
  });
});
