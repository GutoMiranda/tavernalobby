import { Beer, CalendarDays, CheckCircle2, ChevronDown, CircleHelp, MessageCircle, XCircle } from "lucide-react";

import { Dica } from "@/components/dica";
import { Ajuda } from "@/components/ajuda";
import { AcaoForm } from "@/components/acao-form";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { LinkSalao } from "@/components/mestre/link-salao";
import { carregarAventura } from "@/lib/aventura-dados";
import { linkWhatsApp, mensagemCobrancaPresenca } from "@/lib/cobranca";
import { carregarCustos, type PessoaGrupo, type Presenca } from "@/lib/custos-dados";
import { formatarData } from "@/lib/format";
import { contextoDaTela } from "@/lib/telas";
import { cn } from "@/lib/utils";

import { salvarPresenca } from "@/app/aventuras/custos-actions";

const SELECT = "h-10 rounded-md border border-input bg-field px-3 text-base md:text-sm";

export async function TelaPresenca({ id, gerenciar }: { id: string; gerenciar: boolean }) {
  const { supabase, pessoa, perm, atalhoSalao } = await contextoDaTela("presenca", gerenciar);
  const dados = await carregarAventura(supabase, id);
  const { pessoas, presencas, totalDias, periodo } = await carregarCustos(supabase, dados);

  const nucleos = dados.nucleos
    .map((n) => ({ ...n, membros: pessoas.filter((p) => p.household_id === n.id) }))
    .filter((n) => n.membros.length > 0)
    .sort((a, b) =>
      a.id === pessoa.household_id ? -1 : b.id === pessoa.household_id ? 1 : a.name.localeCompare(b.name),
    );

  const nomeDosNucleos = new Map(dados.nucleos.map((n) => [n.id, n.name]));
  const nomeNucleo = (p: PessoaGrupo) => nomeDosNucleos.get(p.household_id) ?? "";
  const st = (p: PessoaGrupo) => presencas.get(p.id)?.status ?? "pendente";
  const vao = pessoas.filter((p) => st(p) === "vai");
  const adultosVao = vao.filter((p) => !p.is_child).length;
  const criancasVao = vao.length - adultosVao;
  const naoVao = pessoas.filter((p) => st(p) === "nao_vai").length;
  const pendentes = pessoas.length - vao.length - naoVao;
  const cobranca =
    pendentes > 0
      ? linkWhatsApp(
          mensagemCobrancaPresenca(
            dados.evento.name,
            nucleos.map((n) => ({
              nucleo: n.name,
              pessoas: n.membros.filter((m) => st(m) === "pendente").map((m) => m.name),
            })),
            `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/aventuras/${id}/presenca`,
          ),
        )
      : null;
  const alcool = vao.filter((p) => !p.is_child && presencas.get(p.id)?.alcohol_opt_in).length;

  return (
    <div className="grade-taverna">
      {atalhoSalao && (
        <div className="lg:col-span-3">
          <LinkSalao href={`/mestre/aventuras/${id}/presenca`} />
        </div>
      )}
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>
            Presença · quem vai{" "}
            <Dica>
              Marque “Vai” ou “Não vai” para cada pessoa do seu núcleo, inclusive crianças. Se alguém vai só parte do
              tempo, escolha quantos dias fica: a hospedagem fica proporcional. Depois toque em “Salvar presença”.
            </Dica>
          </CardTitle>
          <Ajuda
            resumo={
              totalDias
                ? `O período tem ${totalDias} ${totalDias === 1 ? "dia" : "dias"}${
                    periodo?.fonte === "mais_votada"
                      ? " (prévia pela data mais votada; vale a data que for fechada)"
                      : ""
                  }.`
                : "As datas ainda não foram fechadas; os dias ficam para depois."
            }
          >
            Um adulto de cada núcleo confirma por todos da família: se vai, quantos dias fica e se entra no rateio das
            bebidas alcoólicas.
          </Ajuda>
        </CardHeader>
        <CardContent>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Resumo da presença">
            <Numero rotulo="Adultos confirmados" valor={adultosVao} />
            <Numero rotulo="Crianças confirmadas" valor={criancasVao} />
            <Numero rotulo="Não vão" valor={naoVao} />
            <Numero rotulo="Sem resposta" valor={pendentes} />
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">
            {alcool} {alcool === 1 ? "adulto entrou" : "adultos entraram"} no rateio de bebidas alcoólicas.
          </p>
          {cobranca && (
            <a
              href={cobranca}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants(), "mt-3 h-auto min-h-10 whitespace-normal")}
            >
              <MessageCircle className="size-4" aria-hidden /> Cobrar no WhatsApp quem não respondeu
            </a>
          )}
        </CardContent>
      </Card>

      {nucleos
        .filter((n) => n.id === pessoa.household_id)
        .map((n) => (
          <Card key={n.id} className="border-gold/60 lg:col-span-3" data-acao-principal="Confirmar presença">
            <CardHeader>
              <CardTitle>Seu núcleo · {n.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <AcaoForm action={salvarPresenca} textoBotao="Salvar presença">
                <input type="hidden" name="evento" value={id} />
                <ul className="flex flex-col gap-4">
                  {n.membros.map((m) => (
                    <LinhaPessoa key={m.id} m={m} pr={presencas.get(m.id)} totalDias={totalDias} />
                  ))}
                </ul>
              </AcaoForm>
            </CardContent>
          </Card>
        ))}

      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>
            Lista do grupo{" "}
            <Dica>Todo mundo, separado por resposta. Toque no título de um grupo para recolher ou abrir.</Dica>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {GRUPOS.map((g) => {
            const membros = pessoas
              .filter((p) => st(p) === g.status)
              .sort(
                (a, b) => nomeNucleo(a).localeCompare(nomeNucleo(b), "pt-BR") || a.name.localeCompare(b.name, "pt-BR"),
              );
            return (
              <details key={g.status} open className="group rounded-lg border border-border bg-surface">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 font-medium [&::-webkit-details-marker]:hidden">
                  <g.Icone className={cn("size-5 shrink-0", g.cor)} aria-hidden />
                  <span className="font-display text-wood">{g.titulo}</span>
                  <Badge variant="outline">{membros.length}</Badge>
                  <ChevronDown
                    className="ml-auto size-4 text-muted-foreground transition-[rotate] group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                {membros.length === 0 ? (
                  <p className="border-t border-border px-3 py-2 text-sm text-muted-foreground">Ninguém aqui.</p>
                ) : (
                  <ul className="divide-y divide-border border-t border-border">
                    {membros.map((m) => (
                      <LinhaGrupo
                        key={m.id}
                        m={m}
                        pr={presencas.get(m.id)}
                        nucleo={nomeNucleo(m)}
                        meu={m.household_id === pessoa.household_id}
                        totalDias={totalDias}
                        quemRespondeu={dados.nomeDaPessoa(presencas.get(m.id)?.updated_by ?? null)}
                      />
                    ))}
                  </ul>
                )}
              </details>
            );
          })}

          {perm.editar && nucleos.some((n) => n.id !== pessoa.household_id) && (
            <details className="rounded-lg border border-dashed border-border p-3">
              <summary className="cursor-pointer text-sm font-medium text-bottle">
                Editar a presença de outro núcleo
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                {nucleos
                  .filter((n) => n.id !== pessoa.household_id)
                  .map((n) => (
                    <details key={n.id} className="rounded-md border border-border bg-surface p-2">
                      <summary className="cursor-pointer font-medium">{n.name}</summary>
                      <AcaoForm action={salvarPresenca} textoBotao="Salvar presença" className="mt-2">
                        <input type="hidden" name="evento" value={id} />
                        <ul className="flex flex-col gap-4">
                          {n.membros.map((m) => (
                            <LinhaPessoa key={m.id} m={m} pr={presencas.get(m.id)} totalDias={totalDias} />
                          ))}
                        </ul>
                      </AcaoForm>
                    </details>
                  ))}
              </div>
            </details>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const GRUPOS = [
  { status: "vai", titulo: "Vão", Icone: CheckCircle2, cor: "text-bottle" },
  { status: "pendente", titulo: "Sem resposta", Icone: CircleHelp, cor: "text-muted-foreground" },
  { status: "nao_vai", titulo: "Não vão", Icone: XCircle, cor: "text-alert" },
] as const;

function LinhaGrupo({
  m,
  pr,
  nucleo,
  meu,
  totalDias,
  quemRespondeu,
}: {
  m: PessoaGrupo;
  pr: Presenca | undefined;
  nucleo: string;
  meu: boolean;
  totalDias: number | null;
  quemRespondeu: string;
}) {
  const status = pr?.status ?? "pendente";
  const dias = pr?.days ?? totalDias;
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-2 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="grid size-8 shrink-0 place-items-center rounded-full bg-wood/15 font-display font-semibold text-wood"
          aria-hidden
        >
          {m.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 font-medium">
            {m.name}
            {m.is_child && <Badge variant="outline">Criança</Badge>}
            {meu && <Badge>Você</Badge>}
          </p>
          <p className="truncate text-xs text-muted-foreground">{nucleo}</p>
        </div>
      </div>
      {status === "vai" ? (
        <>
          <p className="flex items-center gap-1.5 text-right sm:text-left">
            <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            {dias
              ? pr?.days
                ? `${dias} ${dias === 1 ? "dia" : "dias"}`
                : `Período todo (${dias} dias)`
              : "Período todo"}
          </p>
          <p className="col-span-2 flex items-center gap-1.5 sm:col-span-1">
            {m.is_child ? (
              <span className="text-muted-foreground">Criança não entra no rateio</span>
            ) : pr?.alcohol_opt_in ? (
              <>
                <Beer className="size-4 shrink-0 text-gold" aria-hidden /> Entra nas bebidas alcoólicas
              </>
            ) : (
              <span className="text-muted-foreground">Sem bebidas alcoólicas</span>
            )}
          </p>
        </>
      ) : (
        <p className="text-right text-muted-foreground sm:col-span-2 sm:text-left">
          {status === "nao_vai" ? "Não vai desta vez" : "Ainda não respondeu"}
        </p>
      )}
      <p className="col-span-2 text-xs text-muted-foreground sm:col-span-1 sm:text-right">
        {pr && status !== "pendente" ? `Respondido por ${quemRespondeu} em ${formatarData(pr.updated_at)}` : ""}
      </p>
    </li>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <li className="rounded-md border border-border bg-surface p-3">
      <p className="text-2xl font-semibold text-wood">{valor}</p>
      <p className="text-sm text-muted-foreground">{rotulo}</p>
    </li>
  );
}

function LinhaPessoa({ m, pr, totalDias }: { m: PessoaGrupo; pr: Presenca | undefined; totalDias: number | null }) {
  const status = pr?.status ?? "pendente";
  return (
    <li className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3">
      <input type="hidden" name="pessoa" value={m.id} />
      <p className="flex flex-wrap items-center gap-2 font-medium">
        {m.name}
        {m.is_child && <Badge variant="outline">Criança</Badge>}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`status_${m.id}`}>Vai?</Label>
          <select id={`status_${m.id}`} name={`status_${m.id}`} defaultValue={status} className={SELECT}>
            <option value="pendente">Ainda não sei</option>
            <option value="vai">Vai</option>
            <option value="nao_vai">Não vai</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`dias_${m.id}`}>Quantos dias fica</Label>
          {totalDias ? (
            <select
              id={`dias_${m.id}`}
              name={`dias_${m.id}`}
              defaultValue={pr?.days ? String(pr.days) : "todo"}
              className={SELECT}
            >
              <option value="todo">Período todo ({totalDias} dias)</option>
              {Array.from({ length: totalDias - 1 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "dia" : "dias"}
                </option>
              ))}
            </select>
          ) : (
            <select id={`dias_${m.id}`} name={`dias_${m.id}`} defaultValue="todo" className={SELECT} disabled>
              <option value="todo">Período todo (datas a definir)</option>
            </select>
          )}
        </div>
        {!m.is_child && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              name={`alcool_${m.id}`}
              defaultChecked={pr?.alcohol_opt_in ?? false}
              className="size-5 accent-bottle"
            />
            Entra no rateio de bebidas alcoólicas
          </label>
        )}
      </div>
    </li>
  );
}
