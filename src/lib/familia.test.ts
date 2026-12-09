import { describe, expect, it } from "vitest";

import { membroComMesmoNome, normalizarNome } from "./familia";

describe("família", () => {
  it("normaliza nomes sem acento, caixa e espaços", () => {
    expect(normalizarNome("  José   Antônio ")).toBe("jose antonio");
  });

  it("acha membro com login e mesmo nome em outra família", () => {
    const membros = [
      { name: "Beto", household_id: "h2", user_id: "u2" },
      { name: "Lia", household_id: "h3", user_id: null },
      { name: "Ana", household_id: "h1", user_id: "u1" },
    ];
    expect(membroComMesmoNome("beto", membros, "h1")?.name).toBe("Beto");
    expect(membroComMesmoNome("Lia", membros, "h1")).toBeNull();
    expect(membroComMesmoNome("Ana", membros, "h1")).toBeNull();
    expect(membroComMesmoNome("", membros, "h1")).toBeNull();
  });
});
