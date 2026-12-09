import { CheckCircle2, ChevronRight, ListTodo } from "lucide-react";
import Link from "next/link";

import { Ajuda } from "@/components/ajuda";
import { Dica } from "@/components/dica";
import { ListaAventuras } from "@/components/aventura/lista-aventuras";
import { ResumoInicio } from "@/components/aventura/resumo-inicio";
import { IconeCoroa, IconeD20, IconeEscudo } from "@/components/icones";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirMembro, getPermissoes } from "@/lib/auth";
import { COLUNAS_EVENTO, type Evento, resumoDasAventuras } from "@/lib/aventura-dados";
import { sortearFrase } from "@/lib/frases";
import { pendenciasDaTaverna, semRepetir } from "@/lib/pendencias-dados";
import { entraNoSalao } from "@/lib/permissoes";

// Nova frase a cada visita.
export const dynamic = "force-dynamic";

export default async function TavernaPage() {
  const { supabase, pessoa } = await exigirMembro();
  const { data: eventos } = await supabase
    .from("events")
    .select(COLUNAS_EVENTO)
    .not("phase", "in", "(concluida,cancelada)")
    .order("created_at", { ascending: false })
    .returns<Evento[]>();
  const permissoes = await getPermissoes();
  const [resumos, todas] = await Promise.all([
    resumoDasAventuras(supabase, eventos ?? []),
    pendenciasDaTaverna(supabase, pessoa, eventos ?? [], permissoes.datas.editar).catch(() => []),
  ]);
  const minhas = semRepetir(todas);
  const primeiroNome = pessoa.name.split(" ")[0];
  const frase = sortearFrase();

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div>
          <p className="text-sm tracking-wide text-muted-foreground uppercase">Taverna · página inicial</p>
          <h1 className="text-3xl font-bold text-wood sm:text-4xl">Salve, {primeiroNome}!</h1>
        </div>
        <figure className="rounded-2xl border border-gold/25 bg-black/25 px-4 py-3">
          <blockquote className="font-display text-lg leading-snug text-parchment sm:text-xl">
            <span aria-hidden className="mr-1 text-gold">
              “
            </span>
            {frase.texto}
            <span aria-hidden className="ml-1 text-gold">
              ”
            </span>
          </blockquote>
          {frase.fonte && <figcaption className="mt-1 text-xs text-muted-foreground">— {frase.fonte}</figcaption>}
        </figure>
      </section>

      {(eventos ?? []).length > 0 && (
        <Card moldura={minhas.length ? "ouro" : "verde"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {minhas.length ? (
                <ListTodo className="size-5 text-gold" aria-hidden />
              ) : (
                <CheckCircle2 className="size-5 text-bottle" aria-hidden />
              )}
              {minhas.length ? "O que falta você fazer" : "Tudo em dia!"}
              <Dica>
                Cada item é algo que só você (ou seu núcleo) pode fazer: votar numa data, confirmar presença, depositar
                no Baú. Toque no item para ir direto à tela certa. Ele some daqui quando estiver feito.
              </Dica>
            </CardTitle>
            {!minhas.length && <CardDescription>Nenhuma pendência sua nas aventuras em andamento.</CardDescription>}
            <Ajuda rotulo="Primeira vez aqui? Veja o passo a passo">
              <ol className="flex list-decimal flex-col gap-1 pl-4">
                <li>
                  Em <strong>Minha família</strong>, cadastre quem vai com você e o seu ponto de saída.
                </li>
                <li>
                  Abra a aventura e, em <strong>Datas</strong>, curta as datas em que pode ir.
                </li>
                <li>
                  Em <strong>Estalagens</strong>, curta as hospedagens de que gostou (ou sugira uma).
                </li>
                <li>
                  Com a data fechada, confirme quem vai em <strong>Presença</strong>.
                </li>
                <li>
                  Veja a sua parte em <strong>Custos</strong> e guarde o dinheiro no <strong>Baú</strong> por Pix.
                </li>
              </ol>
              <p className="mt-2">
                Os ícones <span aria-hidden>?</span> ao lado dos títulos explicam cada tela: passe o mouse ou toque
                neles.
              </p>
            </Ajuda>
          </CardHeader>
          {minhas.length > 0 && (
            <CardContent>
              <ul className="flex flex-col gap-2">
                {minhas.map((p) => (
                  <li key={`${p.href}|${p.texto}`}>
                    <Link
                      href={p.href}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 hover:border-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">{p.texto}</span>
                        {!p.href.startsWith("/familia") && (
                          <span className="block text-xs text-muted-foreground">{p.aventura}</span>
                        )}
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-gold" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="aventuras" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="aventuras" className="flex items-center gap-2 text-2xl font-semibold text-wood">
              <IconeD20 className="size-7 text-gold" /> Aventuras em andamento
            </h2>
          </div>
          <ListaAventuras eventos={eventos ?? []} resumos={resumos} />
        </section>

        <aside className="flex flex-col gap-4" aria-label="Seu resumo e atalhos">
          {eventos?.[0] && <ResumoInicio supabase={supabase} evento={eventos[0]} householdId={pessoa.household_id} />}
          <Atalho
            href="/familia"
            icone={IconeEscudo}
            titulo="Minha família"
            comum="núcleo"
            texto="Quem vai com você e de onde vocês saem."
          />
          {entraNoSalao(permissoes, pessoa.is_admin) && (
            <Atalho
              href="/mestre"
              icone={IconeCoroa}
              titulo="Salão do Mestre"
              comum="administração"
              texto={
                pessoa.is_admin
                  ? "Aventuras, membros, permissões e avisos."
                  : "As áreas que as suas permissões deixam você cuidar."
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}

function Atalho({
  href,
  icone: Icone,
  titulo,
  comum,
  texto,
}: {
  href: string;
  icone: React.ComponentType<{ className?: string }>;
  titulo: string;
  comum: string;
  texto: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
    >
      <Card className="h-full transition-[top] duration-200">
        <CardHeader className="flex flex-row items-center gap-4">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-gold/60 bg-[radial-gradient(circle,rgb(242_165_65/0.25),transparent_70%)] text-gold shadow-[0_0_24px_-6px_var(--gold)]"
            aria-hidden
          >
            <Icone className="size-8" />
          </span>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-xl">
              {titulo} <span className="font-sans text-sm font-normal text-muted-foreground">· {comum}</span>
            </CardTitle>
            <CardDescription>{texto}</CardDescription>
          </div>
          <ChevronRight
            className="size-5 shrink-0 text-gold transition-[translate] group-hover:translate-x-1"
            aria-hidden
          />
        </CardHeader>
      </Card>
    </Link>
  );
}
