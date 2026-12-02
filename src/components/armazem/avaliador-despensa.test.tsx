import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/aventuras/armazem-actions", () => ({
  aplicarAjustesArmazem: vi.fn(async () => ({})),
  criarItemArmazem: vi.fn(async () => ({})),
  usarSugestao: vi.fn(async () => ({})),
}));

import { AvaliadorDespensa } from "./avaliador-despensa";

const itens = [
  {
    id: "1",
    name: "Picanha",
    unit: "kg",
    quantity: 6,
    quantity_per_person: null,
    is_alcoholic: false,
    unit_price_cents: 7990,
  },
];

afterEach(cleanup);

describe("AvaliadorDespensa", () => {
  it("abre a análise com o resumo e o que falta", () => {
    render(
      <AvaliadorDespensa
        eventoId="e"
        itens={itens}
        presenca={{ pessoasDiaComida: 30, pessoasDiaAlcool: 0, pessoas: 10, bebem: 0 }}
        membros={12}
        dias={3}
        fonteDias="fechada"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Avaliar despensa/ }));
    // 6 kg ÷ 0,4 = 15 pessoas-dia → 5 pessoas por 3 dias.
    expect(screen.getByText(/A comida da lista dá para até/).textContent).toContain("5 pessoas por 3 dias");
    expect(screen.getByText(/6 kg/).textContent).toContain("12 kg");
    expect(screen.getByText("Carvão")).toBeTruthy();
  });

  it("recalcula para outra quantidade de pessoas", () => {
    render(
      <AvaliadorDespensa
        eventoId="e"
        itens={itens}
        presenca={{ pessoasDiaComida: 30, pessoasDiaAlcool: 0, pessoas: 10, bebem: 0 }}
        membros={12}
        dias={3}
        fonteDias="mais_votada"
      />,
    );
    fireEvent.click(screen.getByLabelText(/Outra quantidade/));
    fireEvent.change(screen.getByLabelText("Pessoas"), { target: { value: "5" } });
    expect(screen.getByText("Na medida")).toBeTruthy();
    expect(screen.getByText(/Vocês precisam para 5 pessoas/).textContent).toContain("100%");
    expect(screen.getByText(/data mais votada, prévia/)).toBeTruthy();
  });
});
