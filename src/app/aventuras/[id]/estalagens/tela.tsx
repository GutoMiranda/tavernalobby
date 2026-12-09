import { ExternalLink, Pencil } from "lucide-react";
import Link from "next/link";

import { Dica } from "@/components/dica";
import { Ajuda } from "@/components/ajuda";
import { AcaoForm } from "@/components/acao-form";
import { FormEstalagem } from "@/components/aventura/form-estalagem";
import { ReacaoBotoes } from "@/components/aventura/reacao-botoes";
import { type ItemVitrine, VitrineEstalagens } from "@/components/aventura/vitrine-estalagens";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LinkSalao } from "@/components/mestre/link-salao";
import { CustoPorPessoa } from "@/components/aventura/custo-por-pessoa";
import { MenuAcoes } from "@/components/aventura/menu-acoes";
import { TextoLongo } from "@/components/aventura/texto-longo";
import { periodoEfetivo, ranking } from "@/lib/aventura";
import { custoComConfirmados, tabelaCustoEstalagem } from "@/lib/custo-estalagem";
import { carregarAventura } from "@/lib/aventura-dados";
import { diasDoPeriodo, formatarCentavos, formatarData } from "@/lib/format";
import { contextoDaTela } from "@/lib/telas";
import { rotasEmCache } from "@/lib/rotas";
import { temposDeViagem } from "@/lib/tempos-viagem";
import { distanciasDaGalera, formatarDistancia, formatarDuracao } from "@/lib/viagem";
import { voltouHaPouco } from "@/lib/vitrine-estalagens";

import { desfazerEstalagem, escolherEstalagem, marcarDisponibilidade, removerEstalagem } from "@/app/aventuras/actions";

export async function TelaEstalagens({ id, gerenciar }: { id: string; gerenciar: boolean }) {
  const { supabase, pessoa, perm, permissoes, atalhoSalao } = await contextoDaTela("estalagens", gerenciar);
  const podeDecidir = permissoes.decisao.editar;
  const podeDisponibilidade = permissoes.disponibilidade.editar;
  const dados = await carregarAventura(supabase, id);
  const { evento } = dados;
  const lista = ranking(dados.estalagens, dados.reacoesEstalagens, pessoa.id);
  const tempos = await temposDeViagem(supabase, dados.nucleos, dados.estalagens).catch(() => []);
  // Carro do ponto de encontro até cada estalagem (cache de 30 min por par de coordenadas).
  const encontro =
    dados.pontos[0]?.lat != null && dados.pontos[0]?.lng != null
      ? { lat: dados.pontos[0].lat, lng: dados.pontos[0].lng }
      : null;
  const doEncontro = new Map<string, { segundos: number | null; metros: number | null }>(
    encontro
      ? await Promise.all(
          dados.estalagens
            .filter((e) => e.lat != null && e.lng != null)
            .map(async (e) => {
              const [carro] = await rotasEmCache(encontro, { lat: e.lat!, lng: e.lng! }, ["DRIVE"]);
              return [e.id, { segundos: carro?.segundos ?? null, metros: carro?.metros ?? null }] as const;
            }),
        )
      : [],
  );
  const periodo = periodoEfetivo(evento, dados.datas, dados.reacoesDatas);
  const diasPeriodo = periodo ? diasDoPeriodo(periodo.inicio, periodo.fim) : null;
  const escolhida = evento.chosen_accommodation_id;
  const definida = dados.estalagens.find((e) => e.id === escolhida);

  return (
    <div className="flex flex-col gap-4">
      {atalhoSalao && <LinkSalao href={`/mestre/aventuras/${id}/estalagens`} />}
      <Card>
        <CardHeader>
          <CardTitle>
            Estalagens · hospedagens{" "}
            <Dica>
              Veja as hospedagens sugeridas, abra o anúncio e curta as que gostou. Achou uma boa? Sugira em “Sugerir
              estalagem” com o link e o preço total. Quem organiza escolhe a final.
            </Dica>
          </CardTitle>
          <Ajuda
            resumo={
              definida
                ? `Estalagem definida: ${definida.name}. As curtidas estão encerradas.`
                : evento.accommodation_vote_deadline
                  ? `Curta ou descurta. Prazo: ${formatarData(evento.accommodation_vote_deadline)}.`
                  : "Curta ou descurta as sugestões."
            }
          >
            Qualquer membro sugere e curte. Quem tem a permissão “Decidir a estalagem” define a final: as curtidas se
            encerram e custos e rotas passam a usar a definida. A parte de cada um aparece depois, em Custos, conforme a
            presença confirmada. Se a data deixar de estar disponível num anúncio, quem tem a permissão “Disponibilidade
            das estalagens” coloca a faixa de indisponível: as curtidas dela deixam de contar até ela voltar a ser
            opção. A mesma estalagem (mesmo anúncio ou mesmo nome) não pode ser cadastrada duas vezes.
          </Ajuda>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {definida && (
            <p className="rounded-md border border-bottle bg-bottle/10 p-3 text-sm">
              <strong>Estalagem definida: {definida.name}.</strong> As curtidas estão encerradas; custos e rotas já usam
              esta estalagem.
              {podeDecidir && " Para trocar, use “Trocar a definida para esta” em outra ou “Desfazer decisão”."}
            </p>
          )}
          {lista.length === 0 ? (
            <p className="text-muted-foreground">Nenhuma estalagem sugerida ainda. Seja o primeiro a achar uma boa!</p>
          ) : (
            <VitrineEstalagens
              temEncontro={!!encontro}
              itens={lista.map((e): ItemVitrine => {
                const ehEscolhida = e.id === escolhida;
                const minha = e.created_by === pessoa.id;
                const possoEditar = minha || perm.editar;
                const possoRemover = minha || perm.excluir;
                const viagem = doEncontro.get(e.id);
                const indisponivel = !!e.unavailable_since;
                return {
                  id: e.id,
                  nome: e.name,
                  precoCentavos: e.total_price_cents,
                  precoTexto: formatarCentavos(e.total_price_cents),
                  capacidade: e.capacity,
                  curtidas: e.placar.curtidas,
                  descurtidas: e.placar.descurtidas,
                  minha: e.placar.minha,
                  posicao: e.posicao,
                  temFotos: e.photos.length > 0,
                  foto: e.photos[0] ?? null,
                  criadaEm: e.created_at,
                  segundosDoEncontro: viagem?.segundos ?? null,
                  escolhida: ehEscolhida,
                  indisponivel,
                  voltou: !indisponivel && voltouHaPouco(e.available_again_at),
                  blocos: {
                    fotos: e.photos.length > 0 && (
                      <div key="fotos" className="-mx-1 flex gap-2 overflow-x-auto px-1">
                        {e.photos.map((foto, i) => (
                          // Fotos vêm de sites externos (links colados pelos membros).
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={foto}
                            src={foto}
                            alt={`Foto ${i + 1} de ${e.name}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-36 w-56 shrink-0 rounded-md object-cover"
                          />
                        ))}
                      </div>
                    ),
                    detalhes: (
                      <dl key="detalhes" className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">Preço total</dt>
                        <dd className="font-medium">{formatarCentavos(e.total_price_cents)}</dd>
                        {e.capacity && (
                          <>
                            <dt className="text-muted-foreground">Capacidade</dt>
                            <dd>{e.capacity} pessoas</dd>
                          </>
                        )}
                        {e.address && (
                          <>
                            <dt className="text-muted-foreground">Endereço</dt>
                            <dd>{e.address}</dd>
                          </>
                        )}
                      </dl>
                    ),
                    custo: (
                      <CustoPorPessoa
                        key="custo"
                        tabela={tabelaCustoEstalagem(e.total_price_cents)}
                        atual={custoComConfirmados(e.total_price_cents, dados.diasDosAdultosConfirmados, diasPeriodo)}
                      />
                    ),
                    viagem: (
                      <ViagemAteEstalagem
                        key="viagem"
                        estalagem={e}
                        temEncontro={!!encontro}
                        doEncontro={viagem}
                        galera={distanciasDaGalera(dados.usuarios, dados.nucleos, tempos, e)}
                      />
                    ),
                    viagemCurta: viagem?.segundos != null && (
                      <p key="viagemCurta" className="text-sm text-muted-foreground">
                        {formatarDuracao(viagem.segundos)} de carro do encontro
                      </p>
                    ),
                    notas: e.notes && <TextoLongo key="notas" texto={e.notes} />,
                    autor: (
                      <p key="autor" className="text-xs text-muted-foreground">
                        Sugerida por {dados.nomeDaPessoa(e.created_by)}
                      </p>
                    ),
                    anuncio: e.url && (
                      <a
                        key="anuncio"
                        href={e.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-bottle underline underline-offset-4"
                      >
                        Ver anúncio <ExternalLink className="size-4" aria-hidden />
                        <span className="sr-only">(abre em nova aba)</span>
                      </a>
                    ),
                    reacoes: (
                      <ReacaoBotoes
                        key="reacoes"
                        tipo="estalagem"
                        alvoId={e.id}
                        eventoId={id}
                        placar={e.placar}
                        rotulo={e.name}
                        desativado={!!escolhida || indisponivel}
                      />
                    ),
                    acoes: (possoEditar || possoRemover || podeDecidir || podeDisponibilidade) && (
                      <MenuAcoes key="acoes" rotulo={e.name}>
                        {possoEditar && (
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/aventuras/${id}/estalagens/${e.id}`}>
                              <Pencil aria-hidden /> Editar
                            </Link>
                          </Button>
                        )}
                        {podeDecidir && ehEscolhida && (
                          <AcaoForm
                            action={desfazerEstalagem}
                            textoBotao="Desfazer decisão"
                            variante="outline"
                            tamanho="sm"
                            textoEnviando="Desfazendo…"
                          >
                            <input type="hidden" name="evento" value={id} />
                          </AcaoForm>
                        )}
                        {podeDisponibilidade && !ehEscolhida && (
                          <AcaoForm
                            action={marcarDisponibilidade}
                            textoBotao={indisponivel ? "Voltou a ficar disponível" : "Marcar indisponível"}
                            variante={indisponivel ? "default" : "outline"}
                            tamanho="sm"
                            textoEnviando="Salvando…"
                          >
                            <input type="hidden" name="id" value={e.id} />
                            <input type="hidden" name="evento" value={id} />
                            <input type="hidden" name="disponivel" value={indisponivel ? "sim" : "nao"} />
                          </AcaoForm>
                        )}
                        {podeDecidir && !ehEscolhida && !indisponivel && (
                          <AcaoForm
                            action={escolherEstalagem}
                            textoBotao={escolhida ? "Trocar a definida para esta" : "Decidir: é esta!"}
                            tamanho="sm"
                            textoEnviando="Decidindo…"
                          >
                            <input type="hidden" name="id" value={e.id} />
                            <input type="hidden" name="evento" value={id} />
                          </AcaoForm>
                        )}
                        {possoRemover && (
                          <AcaoForm
                            action={removerEstalagem}
                            textoBotao="Remover"
                            variante="ghost"
                            tamanho="sm"
                            textoEnviando="…"
                          >
                            <input type="hidden" name="id" value={e.id} />
                            <input type="hidden" name="evento" value={id} />
                          </AcaoForm>
                        )}
                      </MenuAcoes>
                    ),
                  },
                };
              })}
            />
          )}
        </CardContent>
      </Card>

      {!gerenciar && (
        <Card className="max-w-3xl" data-acao-principal="Sugerir estalagem">
          <CardHeader>
            <CardTitle>Sugerir estalagem</CardTitle>
            <CardDescription>
              Cole o link do anúncio e toque em “Preencher pelo link”. Confira e ajuste antes de salvar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormEstalagem eventoId={id} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ViagemAteEstalagem({
  estalagem,
  temEncontro,
  doEncontro,
  galera,
}: {
  estalagem: { lat: number | null; lng: number | null };
  temEncontro: boolean;
  doEncontro?: { segundos: number | null; metros: number | null };
  galera: ReturnType<typeof distanciasDaGalera>;
}) {
  if (estalagem.lat == null || estalagem.lng == null) return null;
  return (
    <div className="rounded-md bg-surface p-2 text-sm">
      <p>
        <span className="font-medium">Viagem de carro · do ponto de encontro:</span>{" "}
        {!temEncontro ? (
          <span className="text-muted-foreground">ponto de encontro ainda não definido</span>
        ) : doEncontro?.segundos != null ? (
          <strong>
            {formatarDuracao(doEncontro.segundos)}
            {doEncontro.metros != null && ` (${formatarDistancia(doEncontro.metros)})`}
          </strong>
        ) : (
          <span className="text-muted-foreground">sem rota de carro</span>
        )}
      </p>
      <details className="mt-1">
        <summary className="cursor-pointer text-bottle">Distância de onde a galera vem</summary>
        <ul className="mt-1 flex flex-col gap-0.5">
          {galera.map((g) => (
            <li key={g.pessoaId}>
              {g.nome}:{" "}
              {g.metros == null ? (
                <span className="text-muted-foreground">sem cidade cadastrada</span>
              ) : (
                <>
                  {formatarDistancia(g.metros)}
                  {g.emLinhaReta && <span className="text-muted-foreground"> em linha reta</span>}
                </>
              )}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
