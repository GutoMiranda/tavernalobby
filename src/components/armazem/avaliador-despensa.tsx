"use client";

import { Scale } from "lucide-react";
import { useMemo, useState } from "react";

import { aplicarAjustesArmazem, criarItemArmazem, usarSugestao } from "@/app/aventuras/armazem-actions";
import { AcaoForm } from "@/components/acao-form";
import { Gaveta } from "@/components/gaveta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type AjusteItem,
  avaliarDespensa,
  type AvaliacaoGrupo,
  FOLGA_PERCENTUAL,
  type ItemAvaliar,
  type Publico,
  publicoPersonalizado,
} from "@/lib/finance/avaliador-despensa";
import { formatarCentavos } from "@/lib/format";

const qtd = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const num = (n: number) => qtd.format(n);

export type DadosPresenca = {
  pessoasDiaComida: number;
  pessoasDiaAlcool: number;
  /** Quem confirmou que vai (inclui crianças). */
  pessoas: number;
  bebem: number;
};

type Props = {
  eventoId: string;
  itens: ItemAvaliar[];
  presenca: DadosPresenca;
  /** Membros aprovados (para a prévia enquanto ninguém confirmou). */
  membros: number;
  dias: number | null;
  fonteDias: "fechada" | "mais_votada" | null;
};

const SITUACAO: Record<AvaliacaoGrupo["situacao"], { titulo: string; cor: string }> = {
  falta: { titulo: "Falta", cor: "border-alert/60 bg-alert/5" },
  sobra: { titulo: "Sobra", cor: "border-gold/60 bg-gold/5" },
  sem_publico: { titulo: "Ninguém para consumir", cor: "border-border bg-surface" },
  na_medida: { titulo: "Na medida", cor: "border-bottle/50 bg-bottle/5" },
};

/** Botão "Avaliar despensa": confere a lista contra o público e o período e propõe ajustes. Só regras, sem IA. */
export function AvaliadorDespensa({ eventoId, itens, presenca, membros, dias, fonteDias }: Props) {
  const [aberta, setAberta] = useState(false);
  const semConfirmados = presenca.pessoas === 0;
  const [modo, setModo] = useState<"presenca" | "outra">(semConfirmados ? "outra" : "presenca");
  const [pessoas, setPessoas] = useState(String(semConfirmados ? membros : presenca.pessoas));
  const [bebem, setBebem] = useState(String(presenca.bebem));
  const periodo = dias ?? 1;

  const publico: Publico = useMemo(
    () =>
      modo === "presenca"
        ? { pessoasDiaComida: presenca.pessoasDiaComida, pessoasDiaAlcool: presenca.pessoasDiaAlcool, dias: periodo }
        : publicoPersonalizado(Number(pessoas) || 0, Number(bebem) || 0, periodo),
    [modo, presenca, pessoas, bebem, periodo],
  );
  const a = useMemo(() => avaliarDespensa(itens, publico), [itens, publico]);
  const paraAjustar = a.grupos
    .filter((g) => g.situacao === "falta" || g.situacao === "sobra")
    .flatMap((g) => g.itens)
    .filter((i) => i.proposta > 0 && i.proposta !== i.atual);
  const diferenca = a.custoAjustadoCentavos - a.custoAtualCentavos;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setAberta(true)}
        aria-controls="gaveta-avaliador"
        aria-expanded={aberta}
      >
        <Scale aria-hidden /> Avaliar despensa
      </Button>
      <Gaveta
        id="gaveta-avaliador"
        titulo="Avaliador da despensa · conferir a lista"
        aberta={aberta}
        onFechar={() => setAberta(false)}
      >
        <div className="flex flex-col gap-4 p-4 text-sm">
          <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-3">
            <legend className="px-1 font-semibold">Para quem?</legend>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="avaliador-modo"
                className="mt-1 accent-bottle"
                checked={modo === "presenca"}
                disabled={semConfirmados}
                onChange={() => setModo("presenca")}
              />
              <span>
                Lista de presença:{" "}
                {semConfirmados
                  ? "ninguém confirmou ainda"
                  : `${presenca.pessoas} ${presenca.pessoas === 1 ? "pessoa" : "pessoas"} (${presenca.pessoasDiaComida} pessoas-dia), ${presenca.bebem} ${presenca.bebem === 1 ? "bebe" : "bebem"} álcool`}
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="avaliador-modo"
                className="mt-1 accent-bottle"
                checked={modo === "outra"}
                onChange={() => setModo("outra")}
              />
              <span>Outra quantidade (todos ficam o período todo)</span>
            </label>
            {modo === "outra" && (
              <div className="grid grid-cols-2 gap-3 pl-6">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="av-pessoas">Pessoas</Label>
                  <Input
                    id="av-pessoas"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={pessoas}
                    onChange={(e) => setPessoas(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="av-bebem">Bebem álcool</Label>
                  <Input
                    id="av-bebem"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={500}
                    value={bebem}
                    onChange={(e) => setBebem(e.target.value)}
                  />
                </div>
              </div>
            )}
            <p className="text-muted-foreground">
              Período: {periodo} {periodo === 1 ? "dia" : "dias"}
              {fonteDias === "fechada"
                ? " (data definida)"
                : fonteDias === "mais_votada"
                  ? " (data mais votada, prévia)"
                  : " (sem data ainda, conta 1 dia)"}
              .
            </p>
          </fieldset>

          <section aria-labelledby="av-resumo" className="rounded-lg border border-gold/50 bg-surface p-3">
            <h3 id="av-resumo" className="font-semibold">
              Resumo
            </h3>
            {a.limite ? (
              <p>
                A comida da lista dá para até <strong>{a.limite.servePessoas}</strong>{" "}
                {a.limite.servePessoas === 1 ? "pessoa" : "pessoas"} por {periodo} {periodo === 1 ? "dia" : "dias"}.
                Acaba primeiro: <strong>{a.limite.rotulo}</strong>.
              </p>
            ) : (
              <p className="text-muted-foreground">Ainda não há comida com quantidade para medir.</p>
            )}
            {a.limiteAlcool && (
              <p>
                A bebida alcoólica dá para até <strong>{a.limiteAlcool.servePessoas}</strong>{" "}
                {a.limiteAlcool.servePessoas === 1 ? "pessoa" : "pessoas"} que bebem (acaba primeiro:{" "}
                {a.limiteAlcool.rotulo}).
              </p>
            )}
            <p className="mt-2">
              Custo hoje: <strong>{formatarCentavos(a.custoAtualCentavos)}</strong>. Com os ajustes:{" "}
              <strong>{formatarCentavos(a.custoAjustadoCentavos)}</strong>
              {diferenca !== 0 && (
                <span className={diferenca > 0 ? "text-alert" : "text-bottle"}>
                  {" "}
                  ({diferenca > 0 ? "+" : "−"}
                  {formatarCentavos(Math.abs(diferenca))})
                </span>
              )}
              .
            </p>
            {paraAjustar.length > 1 && (
              <AcaoForm
                action={aplicarAjustesArmazem}
                textoBotao={`Aplicar os ${paraAjustar.length} ajustes`}
                tamanho="sm"
                className="mt-2"
              >
                <input type="hidden" name="evento" value={eventoId} />
                {paraAjustar.map((i) => (
                  <span key={i.id} hidden>
                    <input type="hidden" name="id" value={i.id} />
                    <input type="hidden" name="quantidade" value={String(i.proposta)} />
                  </span>
                ))}
              </AcaoForm>
            )}
          </section>

          {a.grupos.length > 0 && (
            <section aria-labelledby="av-itens" className="flex flex-col gap-2">
              <h3 id="av-itens" className="font-semibold">
                Item por item
              </h3>
              {a.grupos.map((g) => (
                <Grupo key={g.grupo} g={g} eventoId={eventoId} dias={periodo} modo={modo} />
              ))}
            </section>
          )}

          {a.sugestoes.length > 0 && (
            <section aria-labelledby="av-falta" className="flex flex-col gap-2">
              <h3 id="av-falta" className="font-semibold">
                O que pode estar faltando
              </h3>
              {a.sugestoes.map((s) => (
                <div key={s.grupo} className="rounded-lg border border-border bg-surface p-3">
                  <p>
                    <strong>{s.nome}</strong>: {num(s.quantidade)} {s.unidade}
                  </p>
                  <p className="text-muted-foreground">
                    {s.motivo} Conta: {num(s.consumo)} {s.unidade}/pessoa/dia.
                  </p>
                  <AcaoForm
                    action={criarItemArmazem}
                    textoBotao="Adicionar à lista"
                    tamanho="sm"
                    variante="outline"
                    className="mt-2"
                  >
                    <input type="hidden" name="evento" value={eventoId} />
                    <input type="hidden" name="nome" value={s.nome} />
                    <input type="hidden" name="unidade" value={s.unidade} />
                    <input type="hidden" name="categoria" value={s.categoria} />
                    <input type="hidden" name="quantidade" value={String(s.quantidade)} />
                    {s.alcoolico && <input type="hidden" name="alcoolico" value="on" />}
                  </AcaoForm>
                </div>
              ))}
            </section>
          )}

          {a.semReferencia.length > 0 && (
            <section aria-labelledby="av-sem-ref" className="rounded-lg border border-border p-3">
              <h3 id="av-sem-ref" className="font-semibold">
                Não sei medir
              </h3>
              <p className="text-muted-foreground">
                Para estes, edite o item e preencha o consumo por pessoa por dia:{" "}
                {a.semReferencia.map((s) => s.nome).join(", ")}.
              </p>
            </section>
          )}

          <p className="text-xs text-muted-foreground">
            Como funciona: pessoa-dia é uma pessoa comendo por um dia (15 pessoas × 4 dias = 60 pessoas-dia). Cada item
            rende quantidade ÷ consumo por pessoa por dia (o que você informou ou a referência do site). Itens parecidos
            somam (picanha + linguiça = Carnes). Até {FOLGA_PERCENTUAL}% acima do necessário conta como na medida. Os
            ajustes mantêm a proporção entre os itens do grupo e arredondam para cima (kg e L em 1 casa; latas, pacotes
            e unidades inteiras). Comida conta todos, inclusive crianças; álcool, só quem bebe.
          </p>
        </div>
      </Gaveta>
    </>
  );
}

function Grupo({
  g,
  eventoId,
  dias,
  modo,
}: {
  g: AvaliacaoGrupo;
  eventoId: string;
  dias: number;
  modo: "presenca" | "outra";
}) {
  const s = SITUACAO[g.situacao];
  return (
    <div className={`rounded-lg border p-3 ${s.cor}`}>
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <strong>
          {g.rotulo}
          {g.alcoolico ? " (álcool)" : ""}
        </strong>
        <span className="text-xs font-semibold tracking-wide uppercase">{s.titulo}</span>
      </p>
      {g.situacao === "sem_publico" ? (
        <p className="text-muted-foreground">
          {modo === "presenca"
            ? "Ninguém marcou na Presença que bebe. Use “Outra quantidade” para avaliar, ou retire o item."
            : "Ninguém vai consumir nesse cenário: dá para retirar."}
        </p>
      ) : (
        <p className="text-muted-foreground">
          Dá para {g.servePessoas} {g.servePessoas === 1 ? "pessoa" : "pessoas"} nos {dias}{" "}
          {dias === 1 ? "dia" : "dias"}. Vocês precisam para {num(g.necessidadePessoasDia / dias)}{" "}
          {g.necessidadePessoasDia === dias ? "pessoa" : "pessoas"}: a lista cobre{" "}
          <strong>{Math.floor((g.coberturaPessoasDia * 100) / g.necessidadePessoasDia)}%</strong> do necessário.
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {g.itens.map((i) => (
          <LinhaItem key={i.id} i={i} eventoId={eventoId} mostrarAjuste={g.situacao !== "na_medida"} />
        ))}
      </ul>
    </div>
  );
}

function LinhaItem({ i, eventoId, mostrarAjuste }: { i: AjusteItem; eventoId: string; mostrarAjuste: boolean }) {
  const muda = mostrarAjuste && i.proposta !== i.atual;
  const custo =
    i.custoAtualCentavos != null && i.custoPropostoCentavos != null && i.custoAtualCentavos !== i.custoPropostoCentavos
      ? ` (${formatarCentavos(i.custoAtualCentavos)} → ${formatarCentavos(i.custoPropostoCentavos)})`
      : "";
  return (
    <li className="flex flex-col gap-1 border-t border-border/60 pt-2 first:border-t-0 first:pt-0">
      <span>
        {i.nome}: {i.atual != null ? `${num(i.atual)} ${i.unidade}` : "sem quantidade"}
        {muda && (
          <>
            {" "}
            → <strong>{i.proposta > 0 ? `${num(i.proposta)} ${i.unidade}` : "retirar"}</strong>
            {custo}
          </>
        )}
      </span>
      <span className="text-xs text-muted-foreground">
        {num(i.consumo)} {i.unidade}/pessoa/dia{i.consumoInformado ? "" : " (referência)"}
      </span>
      {muda && i.proposta > 0 && (
        <AcaoForm action={usarSugestao} textoBotao="Ajustar" tamanho="sm" variante="outline" textoEnviando="…">
          <input type="hidden" name="id" value={i.id} />
          <input type="hidden" name="evento" value={eventoId} />
          <input type="hidden" name="quantidade" value={String(i.proposta)} />
        </AcaoForm>
      )}
      {muda && i.proposta === 0 && (
        <span className="text-xs text-muted-foreground">Para retirar, use a lixeira do item na lista.</span>
      )}
    </li>
  );
}
