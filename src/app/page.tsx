import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { CartaAventura } from "@/components/aventura/carta-aventura";
import { ResumoInicio } from "@/components/aventura/resumo-inicio";
import { IconeCoroa, IconeD20, IconeEscudo, IconeMicrofone } from "@/components/icones";
import { CartaoConquistas } from "@/components/inicio/cartao-conquistas";
import { DestaqueAventura } from "@/components/inicio/destaque-aventura";
import { QuadroMissoes } from "@/components/inicio/quadro-missoes";
import { Card } from "@/components/ui/card";
import { exigirMembro, getPermissoes } from "@/lib/auth";
import { COLUNAS_EVENTO, type Evento, type ResumoDaCarta, resumoDasAventuras } from "@/lib/aventura-dados";
import { fotosDasFases } from "@/lib/cenas";
import { carregarSalao } from "@/lib/conquistas/dados";
import { hojeEmSaoPaulo } from "@/lib/format";
import { sortearFrase } from "@/lib/frases";
import { missoesDaTaverna } from "@/lib/pendencias-dados";
import { entraNoSalao } from "@/lib/permissoes";

// Nova frase a cada visita.
export const dynamic = "force-dynamic";

const VAZIO: ResumoDaCarta = { confirmados: 0, bauCentavos: null, estalagem: null };
const encerrada = (e: Evento) => e.phase === "concluida" || e.phase === "cancelada";

/** A que vem primeiro: data mais próxima; sem data, a criada por último. */
function ordemDasAtivas(a: Evento, b: Evento) {
  if (a.start_date && b.start_date) return a.start_date.localeCompare(b.start_date);
  if (a.start_date) return -1;
  if (b.start_date) return 1;
  return b.created_at.localeCompare(a.created_at);
}

/**
 * Página inicial (painel do aventureiro): duas colunas no computador (65% / 35%).
 * Esquerda: a aventura em andamento em destaque, as próximas e o histórico (só quando existem).
 * Direita: missões, seu resumo, conquistas e atalhos. No celular, uma coluna na ordem de uso.
 */
export default async function TavernaPage() {
  const { supabase, pessoa } = await exigirMembro();
  const { data: eventos } = await supabase
    .from("events")
    .select(COLUNAS_EVENTO)
    .order("created_at", { ascending: false })
    .returns<Evento[]>();
  const todos = eventos ?? [];
  const ativas = todos.filter((e) => !encerrada(e)).sort(ordemDasAtivas);
  const historico = todos
    .filter(encerrada)
    .sort((a, b) => (b.start_date ?? b.created_at).localeCompare(a.start_date ?? a.created_at))
    .slice(0, 4);
  const [destaque, ...proximas] = ativas;

  const permissoes = await getPermissoes();
  const [resumos, quadro, salao] = await Promise.all([
    resumoDasAventuras(supabase, [...ativas, ...historico]),
    missoesDaTaverna(supabase, pessoa, ativas, permissoes.datas.editar).catch(() => ({
      lista: [],
      feitas: 0,
      total: 0,
    })),
    carregarSalao(supabase, pessoa.id, { conferir: false }).catch(() => null),
  ]);
  const fotos = fotosDasFases();
  const hoje = hojeEmSaoPaulo();
  const primeiroNome = pessoa.name.split(" ")[0];
  const frase = sortearFrase();
  const salaoDoMestre = entraNoSalao(permissoes, pessoa.is_admin);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <section className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div>
          <p className="text-sm tracking-wide text-muted-foreground uppercase">Taverna · página inicial</p>
          <h1 className="text-3xl font-bold text-wood sm:text-4xl">Salve, {primeiroNome}!</h1>
        </div>
        <figure className="rounded-2xl border border-gold/25 bg-black/25 px-4 py-3 lg:max-w-[min(42rem,55%)]">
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

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start lg:gap-8">
        {/* No celular as duas colunas viram uma lista só, na ordem definida por "order". */}
        <div className="contents lg:flex lg:flex-col lg:gap-8">
          <section aria-labelledby="em-andamento" className="order-1 flex flex-col gap-4 lg:order-none">
            <h2 id="em-andamento" className="flex items-center gap-2 text-2xl font-semibold text-wood">
              <IconeD20 className="size-7 text-gold" /> Aventura em andamento
            </h2>
            {destaque ? (
              <DestaqueAventura
                evento={destaque}
                resumo={resumos.get(destaque.id) ?? VAZIO}
                foto={resumos.get(destaque.id)?.fundo ?? fotos[destaque.phase]}
                hoje={hoje}
              />
            ) : (
              <Card className="px-6 text-center text-muted-foreground">
                Nenhuma aventura no quadro de missões agora. A taverna está quieta… por enquanto.
              </Card>
            )}
          </section>

          {proximas.length > 0 && (
            <section aria-labelledby="proximas" className="order-4 flex flex-col gap-4 lg:order-none">
              <h2 id="proximas" className="text-2xl font-semibold text-wood">
                Próximas aventuras
              </h2>
              <ul className="grid gap-6 sm:grid-cols-2">
                {proximas.map((e) => (
                  <li key={e.id}>
                    <CartaAventura
                      evento={e}
                      resumo={resumos.get(e.id) ?? VAZIO}
                      foto={resumos.get(e.id)?.fundo ?? fotos[e.phase]}
                      hoje={hoje}
                      compacta
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {historico.length > 0 && (
            <section aria-labelledby="historico" className="order-7 flex flex-col gap-3 lg:order-none">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="historico" className="text-2xl font-semibold text-wood">
                  Histórico de aventuras
                </h2>
                <Link href="/aventuras" className="text-sm text-bottle underline-offset-4 hover:underline">
                  Ver todas
                </Link>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {historico.map((e) => (
                  <li key={e.id}>
                    <Link
                      href={`/aventuras/${e.id}`}
                      className="flex items-center gap-3 rounded-xl border border-border bg-surface/80 px-4 py-3 hover:border-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-lg text-parchment">{e.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {e.phase === "cancelada" ? "Cancelada" : "Concluída"}
                          {resumos.get(e.id)?.confirmados ? ` · ${resumos.get(e.id)!.confirmados} foram` : ""}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-gold" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="contents lg:flex lg:flex-col lg:gap-6" aria-label="Suas missões, resumo e atalhos">
          {ativas.length > 0 && (
            <div className="order-2 lg:order-none">
              <QuadroMissoes {...quadro} />
            </div>
          )}
          {destaque && (
            <div className="order-3 lg:order-none">
              <ResumoInicio supabase={supabase} evento={destaque} householdId={pessoa.household_id} />
            </div>
          )}
          {salao && (
            <div className="order-5 lg:order-none">
              <CartaoConquistas salao={salao} />
            </div>
          )}
          <div className="order-6 flex flex-col gap-4 lg:order-none">
            <Atalho
              href="/karaoke"
              icone={IconeMicrofone}
              titulo="Noite de karaokê"
              comum="palco na TV"
              texto="Ligue a TV sem login, peça músicas e acompanhe a fila pelo celular."
            />
            <Atalho
              href="/familia"
              icone={IconeEscudo}
              titulo="Minha família"
              comum="núcleo"
              texto="Gerencie quem vai com você, convites e o ponto de saída."
            />
            {salaoDoMestre && (
              <Atalho
                href="/mestre"
                icone={IconeCoroa}
                titulo="Salão do Mestre"
                comum="administração"
                texto={
                  pessoa.is_admin
                    ? "Administre aventuras, membros, permissões e avisos."
                    : "As áreas que as suas permissões deixam você cuidar."
                }
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Atalho como um pequeno ambiente: brasão com o ícone, marca d'água e luz dourada na moldura ao passar o mouse. */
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
  // O karaokê precisa carregar inteiro: a permissão do microfone vem com a página.
  const Ligacao = href === "/karaoke" ? "a" : Link;
  return (
    <Ligacao
      href={href}
      className="atalho-ambiente group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-gold/45 p-4 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none sm:p-5"
    >
      <Icone className="pointer-events-none absolute -right-4 -bottom-5 size-32 text-gold/[0.05]" aria-hidden />
      <span className="atalho-emblema grid size-14 shrink-0 place-items-center text-gold" aria-hidden>
        <Icone className="size-7" />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block font-display text-xl text-wood">
          {titulo} <span className="font-sans text-sm font-normal text-muted-foreground">· {comum}</span>
        </span>
        <span className="block text-sm text-muted-foreground">{texto}</span>
      </span>
      <ChevronRight
        className="relative size-5 shrink-0 text-gold transition-[translate] group-hover:translate-x-1"
        aria-hidden
      />
    </Ligacao>
  );
}
