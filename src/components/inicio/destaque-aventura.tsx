import { CalendarDays, Check, ChevronRight, MapPin, PiggyBank, Users } from "lucide-react";
import Link from "next/link";

import { CENA_DA_FASE, CenaQuest } from "@/components/cena-quest";
import { FASE_INFO } from "@/lib/aventura";
import type { Evento, ResumoDaCarta } from "@/lib/aventura-dados";
import { diasEntre, formatarCentavos, formatarPeriodo, hojeEmSaoPaulo } from "@/lib/format";
import { andamento } from "@/lib/missoes";
import { cn } from "@/lib/utils";

/**
 * A aventura em andamento em destaque na página inicial: ilustração grande, título em evidência,
 * indicadores discretos (dias, confirmados, baú) e o andamento da organização em 4 etapas.
 */
export function DestaqueAventura({
  evento: e,
  resumo,
  foto,
  hoje = hojeEmSaoPaulo(),
}: {
  evento: Evento;
  resumo: ResumoDaCarta;
  foto?: string | null;
  hoje?: string;
}) {
  const dias = e.start_date ? diasEntre(hoje, e.start_date) : null;
  const quando = e.start_date && e.end_date ? formatarPeriodo(e.start_date, e.end_date) : "Data a definir";
  const onde = resumo.estalagem ?? e.region ?? "Estalagem a definir";
  const { etapas, pct } = andamento(e);
  const contagem =
    dias == null
      ? null
      : dias < 0
        ? "Já começou"
        : dias === 0
          ? "É hoje!"
          : dias === 1
            ? "Falta 1 dia"
            : `Faltam ${dias} dias`;

  return (
    <Link
      href={`/aventuras/${e.id}`}
      className="destaque-aventura group block rounded-[1.25rem] focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
    >
      <article className="grid overflow-hidden rounded-[1.25rem] border border-gold/45 bg-[linear-gradient(160deg,#2e2219,#1d1611_55%,#171009)] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.5),0_18px_40px_-18px_rgb(0_0_0/0.9)] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="relative min-h-48 overflow-hidden md:min-h-full">
          <span className="absolute inset-0 block">
            <CenaQuest cena={CENA_DA_FASE[e.phase]} idBase={`destaque-${e.id}`} foto={foto} />
          </span>
          <span
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgb(18_13_9/0.85)),linear-gradient(90deg,transparent_70%,rgb(29_22_17/0.6))]"
          />
          <span className="absolute top-3 left-3 rounded-full border border-gold/60 bg-black/55 px-3 py-1 text-xs font-extrabold tracking-wider text-wood uppercase backdrop-blur-sm">
            {FASE_INFO[e.phase].nome}
          </span>
          {contagem && (
            <span className="absolute bottom-3 left-3 font-display text-2xl text-parchment drop-shadow-[0_2px_6px_rgb(0_0_0/0.9)]">
              {contagem}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-extrabold tracking-[0.18em] text-gold uppercase">Aventura em andamento</p>
            <h3 className="font-display text-[2.1rem] leading-[1.02] font-bold text-wood sm:text-[2.5rem]">{e.name}</h3>
          </div>
          <ul className="flex flex-col gap-1.5 text-[0.95rem] text-parchment">
            <li className="flex items-center gap-2">
              <CalendarDays className="size-4 shrink-0 text-gold" aria-hidden /> {quando}
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="size-4 shrink-0 text-gold" aria-hidden /> {onde}
            </li>
          </ul>
          <ul className="flex flex-wrap gap-2 text-xs font-bold text-muted-foreground">
            <li className="flex items-center gap-1.5 rounded-full border border-border bg-black/25 px-2.5 py-1">
              <Users className="size-3.5 text-gold" aria-hidden /> {resumo.confirmados} confirmados
            </li>
            {resumo.bauCentavos != null && (
              <li className="flex items-center gap-1.5 rounded-full border border-border bg-black/25 px-2.5 py-1">
                <PiggyBank className="size-3.5 text-gold" aria-hidden /> {formatarCentavos(resumo.bauCentavos)} no Baú
              </li>
            )}
          </ul>

          <div className="mt-auto flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-xs font-bold">
              <span className="tracking-wider text-muted-foreground uppercase">Andamento da organização</span>
              <span className="text-wood">{pct}%</span>
            </div>
            <ol className="grid grid-cols-4 gap-1.5" aria-label={`Andamento da organização: ${pct}%`}>
              {etapas.map((et) => (
                <li key={et.nome} className="flex flex-col gap-1">
                  <span
                    aria-hidden
                    className={cn(
                      "h-1.5 rounded-full",
                      et.feita ? "bg-gold" : et.atual ? "bg-gold/45 animate-pulse" : "bg-white/12",
                    )}
                  />
                  <span
                    className={cn(
                      "flex items-center gap-1 text-[0.7rem] leading-tight",
                      et.feita ? "text-parchment" : et.atual ? "font-bold text-wood" : "text-muted-foreground",
                    )}
                  >
                    {et.feita && <Check className="size-3 text-bottle" aria-hidden />}
                    {et.nome}
                    <span className="sr-only">{et.feita ? " (feita)" : et.atual ? " (agora)" : ""}</span>
                  </span>
                </li>
              ))}
            </ol>
            <span className="mt-2 inline-flex items-center gap-1 self-start rounded-lg bg-gold px-4 py-2 text-sm font-extrabold text-on-gold shadow-[0_0_20px_-6px_var(--gold)] transition-shadow group-hover:shadow-[0_0_28px_-4px_var(--gold)]">
              Abrir a aventura <ChevronRight className="size-4" aria-hidden />
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}
