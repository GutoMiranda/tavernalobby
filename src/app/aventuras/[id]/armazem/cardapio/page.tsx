import type { Metadata } from "next";
import Link from "next/link";

import { levarParaArmazem, removerRefeicao } from "@/app/aventuras/cardapio-actions";
import { AcaoForm } from "@/components/acao-form";
import { Ajuda } from "@/components/ajuda";
import { GavetaRefeicao } from "@/components/cardapio/gaveta-refeicao";
import { IconeMantimentos } from "@/components/icones";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirPermissao } from "@/lib/auth";
import { periodoEfetivo } from "@/lib/aventura";
import { carregarAventura } from "@/lib/aventura-dados";
import {
  compararComArmazem,
  consolidarCompras,
  dataDoDia,
  formatarQuantidade,
  IDS_REFEICOES,
  ingredientesDaRefeicao,
  REFEICOES,
  rotuloDoDia,
} from "@/lib/cardapio";
import { carregarCardapio, carregarItensDoCardapio, carregarReceitas } from "@/lib/cardapio-dados";
import { carregarCustos } from "@/lib/custos-dados";
import { diasDoPeriodo, formatarPeriodo } from "@/lib/format";

export const metadata: Metadata = { title: "Cardápio" };

/** Sem confirmados ainda, o cardápio parte de 15 pessoas (teto de planejamento do Armazém, decisão 132). */
const PESSOAS_SEM_CONFIRMADOS = 15;

export default async function CardapioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, permissoes } = await exigirPermissao("cardapio", "ver");
  const podeEditar = permissoes.cardapio.editar;
  const dados = await carregarAventura(supabase, id);
  const [{ pessoasRateio }, receitas, refeicoes, noArmazem] = await Promise.all([
    carregarCustos(supabase, dados),
    carregarReceitas(supabase),
    carregarCardapio(supabase, id),
    carregarItensDoCardapio(supabase, id),
  ]);

  const periodo = periodoEfetivo(dados.evento, dados.datas, dados.reacoesDatas);
  const totalDias = periodo ? Math.min(diasDoPeriodo(periodo.inicio, periodo.fim), 60) : null;
  const maiorDia = Math.max(0, ...refeicoes.map((r) => r.day_number));
  // Sem datas, mostra os dias que já têm refeição e mais um para começar o próximo.
  const nDias = Math.max(totalDias ?? Math.min(maiorDia + 1, 60), maiorDia, 1);
  const confirmados = pessoasRateio.filter((p) => p.vai).length;
  const pessoasPadrao = confirmados || PESSOAS_SEM_CONFIRMADOS;

  const porId = new Map(receitas.map((r) => [r.id, r]));
  const opcoes = receitas.map(({ id: rid, name, category, servings }) => ({ id: rid, name, category, servings }));
  const compras = consolidarCompras(refeicoes, porId);
  const dif = compararComArmazem(compras, noArmazem);
  const situacao = new Map<string, string>([
    ...dif.novos.map((c) => [c.key, "novo"] as const),
    ...dif.mudam.map(
      (m) => [m.item.key, `era ${formatarQuantidade(m.antes.quantity, m.antes.unit ?? m.item.unit)}`] as const,
    ),
  ]);
  const pendentes = dif.novos.length + dif.mudam.length + dif.removidos.length;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <IconeMantimentos className="text-gold" /> Cardápio · {nDias} {nDias === 1 ? "dia" : "dias"}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {periodo
              ? `${formatarPeriodo(periodo.inicio, periodo.fim)}${periodo.fonte === "mais_votada" ? " (data mais votada, prévia)" : ""}`
              : "Datas ainda abertas: os dias aparecem sem data."}{" "}
            · Padrão de {pessoasPadrao} pessoas por refeição
            {confirmados ? " (confirmados na Presença)" : " (ninguém confirmou ainda)"}.
          </p>
          <Ajuda resumo="Monte as refeições de cada dia com as receitas do caderno.">
            Em cada dia, adicione só as refeições que vão acontecer (café, almoço, lanche, jantar, ceia), marque as
            receitas e diga para quantas pessoas. O site escala os ingredientes pelo rendimento de cada receita e soma
            tudo em “Compras do cardápio”. Quando estiver bom, toque em “Levar para a lista de compras”: os itens entram
            no Armazém marcados como do Cardápio, e o preço que vocês puserem lá continua valendo nas próximas
            atualizações. As receitas ficam no{" "}
            <Link href={`/aventuras/${id}/armazem/receitas`} className="text-bottle underline">
              Caderno de receitas
            </Link>
            .
          </Ajuda>
        </CardHeader>
      </Card>

      {Array.from({ length: nDias }, (_, i) => i + 1).map((dia) => {
        const doDia = refeicoes
          .filter((r) => r.day_number === dia)
          .sort((a, b) => IDS_REFEICOES.indexOf(a.meal) - IDS_REFEICOES.indexOf(b.meal));
        const rotulo = periodo ? rotuloDoDia(dataDoDia(periodo.inicio, dia)) : "";
        return (
          <Card key={dia} id={`dia-${dia}`}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>
                  Dia {dia}
                  {rotulo && <span className="ml-2 text-base font-normal text-muted-foreground">{rotulo}</span>}
                  {totalDias != null && dia > totalDias && (
                    <span className="ml-2 text-xs font-normal text-alert">fora do período</span>
                  )}
                </CardTitle>
                {podeEditar && (
                  <GavetaRefeicao
                    eventoId={id}
                    dia={dia}
                    rotuloDia={rotulo}
                    receitas={opcoes}
                    ocupadas={doDia.map((r) => r.meal)}
                    pessoasPadrao={pessoasPadrao}
                  />
                )}
              </div>
            </CardHeader>
            <CardContent>
              {doDia.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma refeição planejada neste dia.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {doDia.map((m) => {
                    const info = REFEICOES.find((r) => r.id === m.meal);
                    const nomes = m.receitas.map((rid) => porId.get(rid)).filter((r) => r != null);
                    const ingredientes = ingredientesDaRefeicao(m, porId);
                    return (
                      <li key={m.id} className="rounded-md border border-border bg-surface p-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h3 className="font-semibold">
                            <span aria-hidden>{info?.emoji}</span> {info?.nome ?? m.meal}
                          </h3>
                          <span className="text-sm text-muted-foreground">para {m.people} pessoas</span>
                          {podeEditar && (
                            <span className="ml-auto flex flex-wrap items-center gap-1">
                              <GavetaRefeicao
                                eventoId={id}
                                dia={dia}
                                rotuloDia={rotulo}
                                receitas={opcoes}
                                ocupadas={doDia.map((r) => r.meal)}
                                pessoasPadrao={pessoasPadrao}
                                refeicao={m}
                              />
                              <AcaoForm
                                action={removerRefeicao}
                                textoBotao="Remover"
                                textoEnviando="Removendo…"
                                variante="ghost"
                                tamanho="sm"
                                className="[&_button]:text-alert"
                              >
                                <input type="hidden" name="id" value={m.id} />
                                <input type="hidden" name="evento" value={id} />
                              </AcaoForm>
                            </span>
                          )}
                        </div>
                        {m.cooks && (
                          <p className="mt-1 text-sm break-words">
                            <span className="text-muted-foreground">Quem cozinha:</span> {m.cooks}
                          </p>
                        )}
                        {nomes.length ? (
                          <ul className="mt-2 flex flex-wrap gap-1.5">
                            {nomes.map((r) => (
                              <li key={r.id}>
                                <Link
                                  href={`/aventuras/${id}/armazem/receitas#receita-${r.id}`}
                                  className="inline-block rounded-full border border-gold/50 bg-gold/10 px-2.5 py-0.5 text-sm break-words text-wood hover:bg-gold/20"
                                >
                                  {r.name}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-sm text-muted-foreground">Nenhuma receita marcada.</p>
                        )}
                        {m.notes && (
                          <p className="mt-2 text-sm whitespace-pre-line break-words text-muted-foreground">
                            {m.notes}
                          </p>
                        )}
                        {ingredientes.length > 0 && (
                          <details className="mt-2 text-sm">
                            <summary className="cursor-pointer text-bottle">
                              Ingredientes desta refeição ({ingredientes.length})
                            </summary>
                            <ul className="mt-1 flex flex-col gap-0.5">
                              {ingredientes.map((x, n) => (
                                <li key={n} className="break-words">
                                  <strong>{formatarQuantidade(x.quantidade, x.ingrediente.unit)}</strong> ·{" "}
                                  {x.ingrediente.name}{" "}
                                  <span className="text-xs text-muted-foreground">({x.receita})</span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card id="compras-do-cardapio">
        <CardHeader>
          <CardTitle>Compras do cardápio · {compras.length} itens</CardTitle>
          <p className="text-sm text-muted-foreground">
            {compras.length === 0 && dif.removidos.length === 0
              ? "Marque receitas nas refeições para ver a lista de compras."
              : pendentes
                ? `${pendentes} ${pendentes === 1 ? "mudança ainda não foi" : "mudanças ainda não foram"} para a lista de compras do Armazém.`
                : "A lista de compras do Armazém está em dia com o cardápio."}
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {compras.length > 0 && (
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {compras.map((c) => (
                <li key={c.key} className="p-2 text-sm">
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2">
                      <span className="min-w-0 font-medium break-words">{c.name}</span>
                      {c.is_alcoholic && <span className="text-xs text-wood">alcoólico</span>}
                      <span className="ml-auto font-semibold whitespace-nowrap">
                        {formatarQuantidade(c.quantity, c.unit)}
                      </span>
                      {situacao.has(c.key) && (
                        <span className="w-full text-right text-xs text-alert">
                          {situacao.get(c.key) === "novo" ? "novo, ainda não está na lista" : situacao.get(c.key)}
                        </span>
                      )}
                    </summary>
                    <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                      {c.detalhe.map((l, n) => (
                        <li key={n} className="break-words">
                          {l}
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          )}
          {dif.removidos.length > 0 && (
            <p className="text-sm text-alert">
              {dif.removidos.length === 1 ? "1 item saiu" : `${dif.removidos.length} itens saíram`} do cardápio e{" "}
              {dif.removidos.length === 1 ? "sai" : "saem"} da lista de compras ao atualizar.
            </p>
          )}
          {podeEditar && (pendentes > 0 || compras.length > 0) && (
            <AcaoForm
              action={levarParaArmazem}
              textoBotao={pendentes ? "Levar para a lista de compras" : "Atualizar de novo"}
              textoEnviando="Atualizando…"
              variante={pendentes ? "default" : "outline"}
            >
              <input type="hidden" name="evento" value={id} />
            </AcaoForm>
          )}
          <p className="text-xs text-muted-foreground">
            Gramas e quilos somam em kg (para cima, de 10 em 10 g); mililitros e litros em L; as outras unidades
            arredondam para cima no inteiro. “A gosto” entra na lista sem quantidade.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
