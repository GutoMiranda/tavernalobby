import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { custoComConfirmados, tabelaCustoEstalagem } from "@/lib/custo-estalagem";

import { CustoPorPessoa } from "./custo-por-pessoa";
import { TextoLongo } from "./texto-longo";

afterEach(cleanup);

describe("Custo por pessoa na estalagem", () => {
  it("mostra a linha dos confirmados e a tabela de 10 a 16", () => {
    render(
      <CustoPorPessoa
        tabela={tabelaCustoEstalagem(460_000)}
        atual={custoComConfirmados(460_000, [null, null, null, null, null], 4)}
      />,
    );
    expect(screen.getByText(/adultos confirmados/).textContent).toMatch(/5\s*adultos confirmados agora: R\$\s920,00 cada/);
    expect(screen.getByText("10 pessoas").nextSibling?.textContent).toMatch(/R\$\s460,00/);
    expect(screen.getByText("16 pessoas").nextSibling?.textContent).toMatch(/R\$\s287,50/);
  });

  it("sem confirmados, avisa que ninguém confirmou", () => {
    render(<CustoPorPessoa tabela={tabelaCustoEstalagem(100_000)} atual={null} />);
    expect(screen.getByText("Ninguém confirmou presença ainda.")).toBeInTheDocument();
  });
});

describe("Texto longo da estalagem", () => {
  it("texto curto não ganha 'ver mais'; longo ganha e alterna", () => {
    const { rerender } = render(<TextoLongo texto="Casa boa." />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<TextoLongo texto={"linha\n".repeat(10)} />);
    const botao = screen.getByRole("button", { name: "ver mais" });
    fireEvent.click(botao);
    expect(screen.getByRole("button", { name: "ver menos" })).toHaveAttribute("aria-expanded", "true");
  });
});
