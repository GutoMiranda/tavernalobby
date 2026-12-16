"use client";

import { Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { salvarRefeicao } from "@/app/aventuras/cardapio-actions";
import { AcaoForm } from "@/components/acao-form";
import { SELECT } from "@/components/armazem/campos-item";
import { TEXTAREA } from "@/components/cardapio/form-receita";
import { Gaveta } from "@/components/gaveta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizar } from "@/lib/armazem-planilha";
import { CATEGORIAS_RECEITA, REFEICOES } from "@/lib/cardapio";

export type OpcaoReceita = { id: string; name: string; category: string; servings: number };
export type RefeicaoEditavel = {
  id: string;
  meal: string;
  people: number;
  cooks: string | null;
  notes: string | null;
  receitas: string[];
};

/** Gaveta para montar uma refeição do dia: qual refeição, para quantas pessoas, quem cozinha e as receitas. */
export function GavetaRefeicao({
  eventoId,
  dia,
  rotuloDia,
  receitas,
  ocupadas,
  pessoasPadrao,
  refeicao,
}: {
  eventoId: string;
  dia: number;
  rotuloDia: string;
  receitas: OpcaoReceita[];
  /** Refeições que o dia já tem (não dá para repetir). */
  ocupadas: string[];
  pessoasPadrao: number;
  refeicao?: RefeicaoEditavel;
}) {
  const [aberta, setAberta] = useState(false);
  const [busca, setBusca] = useState("");
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(refeicao?.receitas ?? []));
  const livres = REFEICOES.filter((r) => r.id === refeicao?.meal || !ocupadas.includes(r.id));
  const id = `gaveta-refeicao-${dia}-${refeicao?.id ?? "nova"}`;

  const grupos = useMemo(() => {
    const b = normalizar(busca);
    return CATEGORIAS_RECEITA.map((c) => ({
      categoria: c,
      itens: receitas.filter((r) => r.category === c && (!b || normalizar(r.name).includes(b))),
    })).filter((g) => g.itens.length);
  }, [receitas, busca]);

  if (!refeicao && livres.length === 0) return null;
  const alternar = (rid: string) =>
    setMarcadas((s) => {
      const n = new Set(s);
      if (n.has(rid)) n.delete(rid);
      else n.add(rid);
      return n;
    });

  return (
    <>
      {refeicao ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setAberta(true)} aria-controls={id}>
          <Pencil aria-hidden /> Editar
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => setAberta(true)} aria-controls={id}>
          <Plus aria-hidden /> Refeição
        </Button>
      )}
      <Gaveta
        id={id}
        titulo={`${refeicao ? "Editar refeição" : "Nova refeição"} · Dia ${dia}${rotuloDia ? ` (${rotuloDia})` : ""}`}
        aberta={aberta}
        onFechar={() => setAberta(false)}
      >
        <div className="p-4">
          <AcaoForm
            action={salvarRefeicao}
            textoBotao={refeicao ? "Salvar refeição" : "Adicionar ao dia"}
            aoConcluir={() => {
              setAberta(false);
              if (!refeicao) setMarcadas(new Set());
            }}
          >
            <input type="hidden" name="evento" value={eventoId} />
            <input type="hidden" name="dia" value={dia} />
            {refeicao && <input type="hidden" name="id" value={refeicao.id} />}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-ref`}>Refeição</Label>
                <select
                  id={`${id}-ref`}
                  name="refeicao"
                  className={SELECT}
                  defaultValue={refeicao?.meal ?? livres[0]?.id}
                >
                  {livres.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.emoji} {r.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-pessoas`}>Para quantas pessoas</Label>
                <Input
                  id={`${id}-pessoas`}
                  name="pessoas"
                  inputMode="numeric"
                  required
                  defaultValue={refeicao?.people ?? pessoasPadrao}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-coz`}>Quem cozinha (opcional)</Label>
              <Input
                id={`${id}-coz`}
                name="cozinheiros"
                maxLength={200}
                defaultValue={refeicao?.cooks ?? ""}
                placeholder="Ex.: Gus na churrasqueira, Bia na farofa"
              />
            </div>

            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">
                Receitas do caderno ({marcadas.size} {marcadas.size === 1 ? "marcada" : "marcadas"})
              </legend>
              {receitas.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  O caderno de receitas está vazio. Cadastre receitas no Caderno para montar o cardápio.
                </p>
              ) : (
                <>
                  <Input
                    aria-label="Buscar receita"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar receita…"
                  />
                  {/* As marcadas que o filtro esconde continuam indo no formulário. */}
                  {[...marcadas]
                    .filter((rid) => !grupos.some((g) => g.itens.some((r) => r.id === rid)))
                    .map((rid) => (
                      <input key={rid} type="hidden" name="receita" value={rid} />
                    ))}
                  {grupos.map((g) => (
                    <div key={g.categoria}>
                      <p className="text-xs font-semibold text-muted-foreground uppercase">{g.categoria}</p>
                      <ul className="mt-1 flex flex-col gap-1">
                        {g.itens.map((r) => (
                          <li key={r.id}>
                            <label className="flex items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-surface">
                              <input
                                type="checkbox"
                                name="receita"
                                value={r.id}
                                checked={marcadas.has(r.id)}
                                onChange={() => alternar(r.id)}
                                className="size-5 shrink-0 accent-bottle"
                              />
                              <span className="min-w-0 break-words">{r.name}</span>
                              <span className="ml-auto shrink-0 text-xs text-muted-foreground">rende {r.servings}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </fieldset>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-notas`}>Observação (opcional)</Label>
              <textarea
                id={`${id}-notas`}
                name="notas"
                rows={2}
                maxLength={500}
                className={TEXTAREA}
                defaultValue={refeicao?.notes ?? ""}
                placeholder="Ex.: acender a churrasqueira às 18h"
              />
            </div>
          </AcaoForm>
        </div>
      </Gaveta>
    </>
  );
}
