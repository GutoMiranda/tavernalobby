"use client";

import { Clock, ExternalLink, Pencil, Plus, Trash2, Users, Wine } from "lucide-react";
import { useMemo, useState } from "react";

import { excluirReceita } from "@/app/aventuras/cardapio-actions";
import { AcaoForm } from "@/components/acao-form";
import { SELECT } from "@/components/armazem/campos-item";
import { FormReceita, type ValoresReceita } from "@/components/cardapio/form-receita";
import { Gaveta } from "@/components/gaveta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizar } from "@/lib/armazem-planilha";
import { CATEGORIAS_RECEITA, formatarQuantidade } from "@/lib/cardapio";

export type ReceitaDaLista = ValoresReceita & { id: string; podeExcluir: boolean; usadaEm: number };

export function tempoDePreparo(min: number | null) {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}

/** Caderno de receitas: busca, filtro por categoria, receitas recolhíveis e gaveta para criar ou editar. */
export function ListaReceitas({
  receitas,
  eventoId,
  podeEditar,
}: {
  receitas: ReceitaDaLista[];
  eventoId: string;
  podeEditar: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [gaveta, setGaveta] = useState<"nova" | string | null>(null);
  const [apagando, setApagando] = useState<string | null>(null);

  const visiveis = useMemo(() => {
    const b = normalizar(busca);
    return receitas.filter(
      (r) =>
        (!categoria || r.category === categoria) &&
        (!b || normalizar(r.name).includes(b) || r.ingredientes.some((i) => normalizar(i.name).includes(b))),
    );
  }, [receitas, busca, categoria]);
  const editando = gaveta && gaveta !== "nova" ? receitas.find((r) => r.id === gaveta) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="busca-receita" className="text-xs text-muted-foreground">
            Buscar por nome ou ingrediente
          </label>
          <Input
            id="busca-receita"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Ex.: farofa"
          />
        </div>
        <select
          aria-label="Filtrar por categoria"
          className={`${SELECT} w-auto`}
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
        >
          <option value="">Todas as categorias</option>
          {CATEGORIAS_RECEITA.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {podeEditar && (
          <Button type="button" onClick={() => setGaveta("nova")} data-acao-principal="Nova receita">
            <Plus aria-hidden /> Receita
          </Button>
        )}
      </div>

      {receitas.length === 0 ? (
        <p className="text-muted-foreground">
          O caderno ainda está vazio.{podeEditar && " Toque em “+ Receita” para escrever a primeira."}
        </p>
      ) : visiveis.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma receita com esse filtro.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visiveis.map((r) => (
            <li key={r.id} id={`receita-${r.id}`} className="scroll-mt-32">
              <details className="group rounded-md border border-border bg-surface">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-3">
                  <span className="min-w-0 font-semibold break-words">{r.name}</span>
                  <span className="text-xs text-muted-foreground">{r.category}</span>
                  <span className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" aria-hidden /> rende {r.servings}
                    </span>
                    {r.prep_minutes && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" aria-hidden /> {tempoDePreparo(r.prep_minutes)}
                      </span>
                    )}
                  </span>
                </summary>
                <div className="flex flex-col gap-3 border-t border-border p-3 text-sm">
                  <div>
                    <h4 className="mb-1 font-semibold">Ingredientes (para {r.servings} pessoas)</h4>
                    <ul className="flex flex-col gap-0.5">
                      {r.ingredientes.map((i, n) => (
                        <li key={n} className="break-words">
                          <strong>{formatarQuantidade(i.quantity, i.unit)}</strong> · {i.name}
                          {i.note && <span className="text-muted-foreground"> ({i.note})</span>}
                          {i.is_alcoholic && <Wine className="ml-1 inline size-3.5 text-wood" aria-label="alcoólico" />}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {r.steps && (
                    <div>
                      <h4 className="mb-1 font-semibold">Modo de preparo</h4>
                      <p className="whitespace-pre-line break-words">{r.steps}</p>
                    </div>
                  )}
                  {r.notes && <p className="whitespace-pre-line break-words text-muted-foreground">{r.notes}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    {r.source_url && (
                      <a
                        href={r.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-bottle underline"
                      >
                        <ExternalLink className="size-3.5" aria-hidden /> Receita original
                      </a>
                    )}
                    {r.usadaEm > 0 && (
                      <span className="text-xs text-muted-foreground">
                        No cardápio desta aventura: {r.usadaEm} {r.usadaEm === 1 ? "refeição" : "refeições"}
                      </span>
                    )}
                    {podeEditar && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="ml-auto"
                        onClick={() => setGaveta(r.id)}
                      >
                        <Pencil aria-hidden /> Editar
                      </Button>
                    )}
                    {r.podeExcluir &&
                      (apagando === r.id ? (
                        <AcaoForm
                          action={excluirReceita}
                          textoBotao="Confirmar: apagar"
                          variante="destructive"
                          tamanho="sm"
                        >
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="evento" value={eventoId} />
                          <p className="text-xs text-alert">
                            Apagar tira a receita do caderno e de todos os cardápios.
                          </p>
                        </AcaoForm>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-alert"
                          onClick={() => setApagando(r.id)}
                        >
                          <Trash2 aria-hidden /> Apagar
                        </Button>
                      ))}
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      {podeEditar && (
        <Gaveta
          id="gaveta-receita"
          titulo={editando ? `Editar: ${editando.name}` : "Nova receita no caderno"}
          aberta={gaveta != null}
          onFechar={() => setGaveta(null)}
        >
          <div className="p-4">
            {gaveta != null && (
              <FormReceita key={gaveta} receita={editando} eventoId={eventoId} aoConcluir={() => setGaveta(null)} />
            )}
          </div>
        </Gaveta>
      )}
    </div>
  );
}
