import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const importar = vi.fn(async (..._args: unknown[]) => ({
  ok: "Importação concluída: 1 item adicionado e 1 substituído.",
}));
vi.mock("@/app/aventuras/armazem-actions", () => ({
  importarItensArmazem: (...args: unknown[]) => importar(...args),
}));

import { gerarExportacao } from "@/lib/armazem-excel";
import type { ItemExistente } from "@/lib/armazem-planilha";

import { PlanilhaArmazem, resumoItem } from "./planilha-armazem";

const picanha: ItemExistente = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "Picanha",
  category: "Carnes",
  unit: "kg",
  unit_price_cents: 6990,
  quantity: 2,
  quantity_per_person: null,
  is_alcoholic: false,
  cost_cents: 13980,
};

afterEach(cleanup);

async function arquivo(itens: ItemExistente[]) {
  const buf = await (await gerarExportacao(itens)).xlsx.writeBuffer();
  const f = new File([buf], "lista.xlsx");
  // jsdom não implementa File.arrayBuffer em todas as versões.
  Object.defineProperty(f, "arrayBuffer", { value: async () => buf });
  return f;
}

describe("resumoItem", () => {
  it("mostra quantidade, preço e categoria em pt-BR", () => {
    expect(resumoItem(picanha)).toBe("2 kg · R$ 69,90 por kg · Carnes");
  });
});

describe("PlanilhaArmazem", () => {
  it("mostra o duplicado, deixa escolher substituir e importa", async () => {
    render(<PlanilhaArmazem eventoId="e" itens={[picanha]} />);
    fireEvent.click(screen.getByRole("button", { name: "Planilha" }));
    const novo = { ...picanha, id: "x", name: "Carvão", category: "Outros", unit_price_cents: 1250 };
    const f = await arquivo([{ ...picanha, quantity: 3, unit_price_cents: 7490 }, novo]);
    fireEvent.change(document.getElementById("planilha-arquivo")!, { target: { files: [f] } });

    expect(await screen.findByText(/Picanha já está na lista/)).toBeInTheDocument();
    expect(screen.getByText("2 kg · R$ 69,90 por kg · Carnes")).toBeInTheDocument();
    expect(screen.getByText("3 kg · R$ 74,90 por kg · Carnes")).toBeInTheDocument();
    // Padrão é manter o atual.
    expect(screen.getByRole("button", { name: "Importar (1 novo, 0 substituições)" })).toBeEnabled();

    fireEvent.click(screen.getByRole("radio", { name: "Substituir" }));
    fireEvent.click(screen.getByRole("button", { name: "Importar (1 novo, 1 substituição)" }));

    await waitFor(() => expect(importar).toHaveBeenCalledTimes(1));
    const [evento, novos, trocas] = importar.mock.calls[0] as [string, { name: string }[], { id: string }[]];
    expect(evento).toBe("e");
    expect(novos.map((n) => n.name)).toEqual(["Carvão"]);
    expect(trocas).toEqual([
      {
        id: picanha.id,
        item: expect.objectContaining({ name: "Picanha", quantity: 3, unit_price_cents: 7490 }),
      },
    ]);
    expect(await screen.findByText(/Importação concluída/)).toBeInTheDocument();
  });
});
