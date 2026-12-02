"use client";

import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { importarItensArmazem } from "@/app/aventuras/armazem-actions";
import { Gaveta } from "@/components/gaveta";
import { Button } from "@/components/ui/button";
import { type Analise, analisarPlanilha, type ItemExistente, type ItemPlanilha } from "@/lib/armazem-planilha";
import { formatarCentavos } from "@/lib/format";

const qtd = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

/** "3 kg · R$ 74,90 por kg · Carnes · com álcool" */
export function resumoItem(i: ItemPlanilha): string {
  const u = i.unit;
  return [
    i.quantity != null ? `${qtd.format(i.quantity)} ${u}` : "sem quantidade",
    i.unit_price_cents != null ? `${formatarCentavos(i.unit_price_cents)} por ${u}` : "sem preço",
    i.quantity_per_person != null ? `${qtd.format(i.quantity_per_person)} ${u} por pessoa/dia` : null,
    i.category ?? "sem categoria",
    i.is_alcoholic ? "com álcool" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function hojeTexto() {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date()).replaceAll("/", "-");
}

/** Botão "Planilha": baixar modelo, exportar a lista e importar um .xlsx com prévia e escolha nos duplicados. */
export function PlanilhaArmazem({ eventoId, itens }: { eventoId: string; itens: ItemExistente[] }) {
  const [aberta, setAberta] = useState(false);
  const [gerando, setGerando] = useState<"modelo" | "lista" | "lendo" | null>(null);
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [arquivo, setArquivo] = useState("");
  const [substituir, setSubstituir] = useState<Record<string, boolean>>({});
  const [mensagem, setMensagem] = useState<{ ok?: string; erro?: string }>({});
  const [importando, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);

  async function baixar(tipo: "modelo" | "lista") {
    setGerando(tipo);
    setMensagem({});
    try {
      const excel = await import("@/lib/armazem-excel");
      if (tipo === "modelo") await excel.baixarModelo();
      else await excel.baixarExportacao(itens, hojeTexto());
    } catch {
      setMensagem({ erro: "Não consegui gerar a planilha. Tente de novo." });
    } finally {
      setGerando(null);
    }
  }

  async function ler(f: File) {
    setGerando("lendo");
    setMensagem({});
    setAnalise(null);
    setArquivo(f.name);
    try {
      if (f.size > 5 * 1024 * 1024) {
        setMensagem({ erro: "Arquivo grande demais (máximo 5 MB)." });
        return;
      }
      const { lerPlanilha } = await import("@/lib/armazem-excel");
      const linhas = await lerPlanilha(await f.arrayBuffer());
      const r = "erroGeral" in linhas ? linhas : analisarPlanilha(linhas, itens);
      if ("erroGeral" in r) setMensagem({ erro: r.erroGeral });
      else {
        setAnalise(r);
        setSubstituir({});
      }
    } catch {
      setMensagem({ erro: "Não consegui ler o arquivo. Use o modelo em .xlsx." });
    } finally {
      setGerando(null);
      if (entrada.current) entrada.current.value = "";
    }
  }

  function marcarTodos(valor: boolean) {
    if (!analise) return;
    setSubstituir(Object.fromEntries(analise.duplicados.map((d) => [d.existente.id, valor])));
  }

  const trocas = analise?.duplicados.filter((d) => substituir[d.existente.id]) ?? [];
  const totalAcoes = (analise?.novos.length ?? 0) + trocas.length;

  function importar() {
    if (!analise) return;
    iniciar(async () => {
      const r = await importarItensArmazem(
        eventoId,
        analise.novos.map((n) => n.item),
        trocas.map((d) => ({ id: d.existente.id, item: d.novo })),
      );
      setMensagem(r);
      if (r.ok) setAnalise(null);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setAberta(true)}
        aria-controls="gaveta-planilha"
        aria-expanded={aberta}
      >
        <FileSpreadsheet aria-hidden /> Planilha
      </Button>
      <Gaveta id="gaveta-planilha" titulo="Planilha do Armazém" aberta={aberta} onFechar={() => setAberta(false)}>
        <div className="flex flex-col gap-4 p-4">
          <p className="text-sm text-muted-foreground">
            Preencha o modelo no Excel ou no Google Planilhas e importe aqui. Você vê uma prévia antes de gravar.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" disabled={gerando != null} onClick={() => baixar("modelo")}>
              <Download aria-hidden /> {gerando === "modelo" ? "Gerando…" : "Baixar modelo"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={gerando != null || itens.length === 0}
              onClick={() => baixar("lista")}
            >
              <Download aria-hidden /> {gerando === "lista" ? "Gerando…" : "Exportar lista"}
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <input
              ref={entrada}
              id="planilha-arquivo"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && ler(e.target.files[0])}
            />
            <Button type="button" disabled={gerando != null || importando} onClick={() => entrada.current?.click()}>
              <Upload aria-hidden /> {gerando === "lendo" ? "Lendo arquivo…" : "Importar arquivo .xlsx"}
            </Button>
          </div>

          {mensagem.ok && (
            <p role="status" className="text-bottle">
              {mensagem.ok}
            </p>
          )}
          {mensagem.erro && (
            <p role="alert" className="font-medium text-alert">
              {mensagem.erro}
            </p>
          )}

          {analise && (
            <section aria-label="Prévia da importação" className="flex flex-col gap-3 border-t border-border pt-3">
              <h3 className="font-display text-lg">Prévia · {arquivo}</h3>
              <ul className="text-sm">
                <li>
                  <strong>{analise.novos.length}</strong> {analise.novos.length === 1 ? "item novo" : "itens novos"}
                </li>
                <li>
                  <strong>{analise.duplicados.length}</strong> já{" "}
                  {analise.duplicados.length === 1 ? "existe" : "existem"} na lista com valores diferentes
                </li>
                {analise.iguais.length > 0 && (
                  <li>
                    <strong>{analise.iguais.length}</strong> {analise.iguais.length === 1 ? "igual" : "iguais"} ao que
                    já está na lista (nada muda)
                  </li>
                )}
                {analise.erros.length > 0 && (
                  <li className="text-alert">
                    <strong>{analise.erros.length}</strong> {analise.erros.length === 1 ? "linha" : "linhas"} com erro
                    (ficam de fora)
                  </li>
                )}
              </ul>

              {analise.erros.length > 0 && (
                <ul className="flex flex-col gap-1 rounded-md bg-surface p-2 text-sm">
                  {analise.erros.map((e) => (
                    <li key={e.linha}>
                      <span className="font-medium">Linha {e.linha}:</span> {e.mensagem}
                    </li>
                  ))}
                </ul>
              )}

              {analise.duplicados.length > 0 && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="flex-1 text-sm font-medium">Itens que já existem:</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => marcarTodos(true)}>
                      Substituir todos
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => marcarTodos(false)}>
                      Manter todos
                    </Button>
                  </div>
                  {analise.duplicados.map((d) => {
                    const troca = !!substituir[d.existente.id];
                    return (
                      <fieldset key={d.existente.id} className="rounded-md border border-border p-2 text-sm">
                        <legend className="px-1 font-medium">
                          {d.existente.name} já está na lista (linha {d.linha})
                        </legend>
                        <p>
                          <span className="text-muted-foreground">Na lista:</span> {resumoItem(d.existente)}
                        </p>
                        <p>
                          <span className="text-muted-foreground">No arquivo:</span> {resumoItem(d.novo)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-4">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name={`dup-${d.existente.id}`}
                              checked={troca}
                              onChange={() => setSubstituir((s) => ({ ...s, [d.existente.id]: true }))}
                              className="size-4 accent-bottle"
                            />
                            Substituir
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name={`dup-${d.existente.id}`}
                              checked={!troca}
                              onChange={() => setSubstituir((s) => ({ ...s, [d.existente.id]: false }))}
                              className="size-4 accent-bottle"
                            />
                            Manter o atual
                          </label>
                        </div>
                      </fieldset>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={totalAcoes === 0 || importando} onClick={importar}>
                  {importando
                    ? "Importando…"
                    : totalAcoes === 0
                      ? "Nada para importar"
                      : `Importar (${analise.novos.length} ${analise.novos.length === 1 ? "novo" : "novos"}, ${trocas.length} ${trocas.length === 1 ? "substituição" : "substituições"})`}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setAnalise(null)} disabled={importando}>
                  Cancelar
                </Button>
              </div>
            </section>
          )}
        </div>
      </Gaveta>
    </>
  );
}
