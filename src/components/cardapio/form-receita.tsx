"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { salvarReceita } from "@/app/aventuras/cardapio-actions";
import { AcaoForm } from "@/components/acao-form";
import { SELECT } from "@/components/armazem/campos-item";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORIAS_RECEITA, type Ingrediente } from "@/lib/cardapio";
import { CATEGORIAS_ARMAZEM, UNIDADES_ARMAZEM } from "@/lib/finance/armazem";

export const TEXTAREA =
  "rounded-md border border-input bg-field px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm";

export type ValoresReceita = {
  id?: string;
  name: string;
  category: string;
  servings: number;
  prep_minutes: number | null;
  steps: string | null;
  notes: string | null;
  source_url: string | null;
  ingredientes: Ingrediente[];
};

type Linha = {
  chave: number;
  name: string;
  quantity: string;
  unit: string;
  category: string;
  note: string;
  is_alcoholic: boolean;
};

let proxima = 1;
const linhaVazia = (): Linha => ({
  chave: proxima++,
  name: "",
  quantity: "",
  unit: "kg",
  category: "",
  note: "",
  is_alcoholic: false,
});
const paraLinha = (i: Ingrediente): Linha => ({
  chave: proxima++,
  name: i.name,
  quantity: i.quantity == null ? "" : String(i.quantity).replace(".", ","),
  unit: i.unit,
  category: i.category ?? "",
  note: i.note ?? "",
  is_alcoholic: i.is_alcoholic,
});

/**
 * Formulário da receita do caderno. Ingredientes em unidades de compra (as mesmas do Armazém), para o
 * rendimento informado; quantidade vazia = "a gosto". Tudo vai em JSON e o servidor confere de novo.
 */
export function FormReceita({
  receita,
  eventoId,
  aoConcluir,
}: {
  receita?: ValoresReceita;
  eventoId: string;
  aoConcluir?: () => void;
}) {
  const [nome, setNome] = useState(receita?.name ?? "");
  const [categoria, setCategoria] = useState(receita?.category ?? "Prato principal");
  const [rendimento, setRendimento] = useState(String(receita?.servings ?? 10));
  const [tempo, setTempo] = useState(receita?.prep_minutes ? String(receita.prep_minutes) : "");
  const [link, setLink] = useState(receita?.source_url ?? "");
  const [preparo, setPreparo] = useState(receita?.steps ?? "");
  const [notas, setNotas] = useState(receita?.notes ?? "");
  const [linhas, setLinhas] = useState<Linha[]>(() =>
    receita?.ingredientes.length ? receita.ingredientes.map(paraLinha) : [linhaVazia(), linhaVazia(), linhaVazia()],
  );
  const p = receita?.id ?? "nova";

  const mudar = (chave: number, campo: Partial<Linha>) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...campo } : l)));
  const mover = (i: number, passo: number) =>
    setLinhas((ls) => {
      const j = i + passo;
      if (j < 0 || j >= ls.length) return ls;
      const n = [...ls];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const dados = JSON.stringify({
    name: nome,
    category: categoria,
    servings: rendimento,
    prep_minutes: tempo,
    source_url: link,
    steps: preparo,
    notes: notas,
    ingredientes: linhas.map(({ chave: _c, ...l }) => l),
  });

  return (
    <AcaoForm
      action={salvarReceita}
      textoBotao={receita?.id ? "Salvar receita" : "Adicionar ao caderno"}
      aoConcluir={aoConcluir}
    >
      {receita?.id && <input type="hidden" name="id" value={receita.id} />}
      <input type="hidden" name="evento" value={eventoId} />
      <input type="hidden" name="dados" value={dados} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`${p}-nome`}>Nome da receita</Label>
          <Input
            id={`${p}-nome`}
            required
            maxLength={120}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Farofa de bacon"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${p}-cat`}>Categoria</Label>
          <select id={`${p}-cat`} className={SELECT} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            {CATEGORIAS_RECEITA.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${p}-rend`}>Rende (pessoas)</Label>
            <Input
              id={`${p}-rend`}
              inputMode="numeric"
              required
              value={rendimento}
              onChange={(e) => setRendimento(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${p}-tempo`}>Preparo (min)</Label>
            <Input
              id={`${p}-tempo`}
              inputMode="numeric"
              value={tempo}
              onChange={(e) => setTempo(e.target.value)}
              placeholder="Ex.: 40"
            />
          </div>
        </div>
      </div>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Ingredientes (para o rendimento acima)</legend>
        <p className="text-xs text-muted-foreground">
          Use a unidade de compra (kg, g, L, unidade, pacote…). Deixe a quantidade vazia para “a gosto”.
        </p>
        <ol className="flex flex-col gap-2">
          {linhas.map((l, i) => (
            <li key={l.chave} className="flex flex-col gap-2 rounded-md border border-border bg-surface p-2">
              <div className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-center text-xs text-muted-foreground">{i + 1}</span>
                <Input
                  aria-label={`Ingrediente ${i + 1}: nome`}
                  className="min-w-0 flex-1"
                  maxLength={120}
                  value={l.name}
                  onChange={(e) => mudar(l.chave, { name: e.target.value })}
                  placeholder="Ex.: Farinha de mandioca"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  aria-label={`Subir ingrediente ${i + 1}`}
                  disabled={i === 0}
                  onClick={() => mover(i, -1)}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  aria-label={`Descer ingrediente ${i + 1}`}
                  disabled={i === linhas.length - 1}
                  onClick={() => mover(i, 1)}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-alert"
                  aria-label={`Tirar ingrediente ${i + 1}`}
                  onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 pl-7 sm:grid-cols-4">
                <Input
                  aria-label={`Ingrediente ${i + 1}: quantidade`}
                  inputMode="decimal"
                  value={l.quantity}
                  onChange={(e) => mudar(l.chave, { quantity: e.target.value })}
                  placeholder="Qtd."
                />
                <select
                  aria-label={`Ingrediente ${i + 1}: unidade`}
                  className={SELECT}
                  value={l.unit}
                  onChange={(e) => mudar(l.chave, { unit: e.target.value })}
                >
                  {UNIDADES_ARMAZEM.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nome}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Ingrediente ${i + 1}: categoria na lista de compras`}
                  className={SELECT}
                  value={l.category}
                  onChange={(e) => mudar(l.chave, { category: e.target.value })}
                >
                  <option value="">Categoria…</option>
                  {CATEGORIAS_ARMAZEM.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <Input
                  aria-label={`Ingrediente ${i + 1}: observação`}
                  maxLength={120}
                  value={l.note}
                  onChange={(e) => mudar(l.chave, { note: e.target.value })}
                  placeholder="Obs. (opcional)"
                />
                <label className="col-span-2 flex items-center gap-2 text-xs sm:col-span-4">
                  <input
                    type="checkbox"
                    className="size-4 accent-bottle"
                    checked={l.is_alcoholic}
                    onChange={(e) => mudar(l.chave, { is_alcoholic: e.target.checked })}
                  />
                  Bebida alcoólica (o custo vai só para quem bebe)
                </label>
              </div>
            </li>
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setLinhas((ls) => [...ls, linhaVazia()])}
        >
          <Plus aria-hidden /> Ingrediente
        </Button>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${p}-preparo`}>Modo de preparo</Label>
        <textarea
          id={`${p}-preparo`}
          rows={6}
          maxLength={8000}
          className={TEXTAREA}
          value={preparo}
          onChange={(e) => setPreparo(e.target.value)}
          placeholder={"1. Doure o bacon…\n2. Junte a farinha…"}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${p}-notas`}>Dicas e observações (opcional)</Label>
        <textarea
          id={`${p}-notas`}
          rows={2}
          maxLength={2000}
          className={TEXTAREA}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${p}-link`}>Link da receita original (opcional)</Label>
        <Input
          id={`${p}-link`}
          type="url"
          maxLength={500}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://"
        />
      </div>
    </AcaoForm>
  );
}
