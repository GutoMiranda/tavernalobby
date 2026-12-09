import {
  BedDouble,
  CalendarDays,
  Check,
  ChevronRight,
  Crown,
  MapPin,
  PiggyBank,
  ScrollText,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";

import { Ajuda } from "@/components/ajuda";
import { Dica } from "@/components/dica";
import { formatarDia } from "@/lib/format";
import type { CategoriaMissao, Missao } from "@/lib/missoes";
import { cn } from "@/lib/utils";

const ICONE: Record<CategoriaMissao, React.ComponentType<{ className?: string }>> = {
  datas: CalendarDays,
  estalagens: BedDouble,
  presenca: UserCheck,
  origem: MapPin,
  bau: PiggyBank,
  familia: Users,
  mestre: Crown,
};

/** Quadro de missões pessoais: pendências com ícone, prazo e selo, e quantas já estão feitas. */
export function QuadroMissoes({ lista, feitas, total }: { lista: Missao[]; feitas: number; total: number }) {
  const pendentes = total - feitas;
  const pct = total ? Math.round((feitas / total) * 100) : 100;
  return (
    <section
      aria-labelledby="missoes"
      className="quadro-missoes flex flex-col gap-3 rounded-2xl border border-gold/45 bg-[linear-gradient(180deg,#2a1f17,#1d1611)] p-4 shadow-[inset_0_0_0_1px_rgb(0_0_0/0.45)] sm:p-5"
    >
      <div className="flex items-start gap-3">
        <ScrollText className="mt-0.5 size-6 shrink-0 text-gold" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="missoes" className="flex items-center gap-2 font-display text-2xl leading-tight text-wood">
            Suas missões{" "}
            <Dica>
              O que é seu (ou do seu núcleo) para fazer nas aventuras em andamento. Toque para ir direto à tela certa.
              Urgente = prazo em até 3 dias. O Baú é sempre opcional.
            </Dica>
          </h2>
          <p className="text-sm text-muted-foreground">
            {total === 0
              ? "Nenhuma missão agora."
              : pendentes === 0
                ? `Tudo feito: ${feitas} de ${total}.`
                : `${feitas} de ${total} feitas · ${pendentes} ${pendentes === 1 ? "pendente" : "pendentes"}`}
          </p>
        </div>
      </div>
      {total > 0 && (
        <div
          role="progressbar"
          aria-label="Missões feitas"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={feitas}
          className="h-2 overflow-hidden rounded-full border border-border bg-field"
        >
          <div
            className="h-full rounded-full bg-[linear-gradient(90deg,#b36b34,var(--gold))]"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      {lista.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {lista.map((m) => {
            const Icone = ICONE[m.categoria];
            return (
              <li key={m.id}>
                <Link
                  href={m.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-3 py-2 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none",
                    m.feita
                      ? "border-transparent bg-black/15 text-muted-foreground"
                      : m.urgente
                        ? "border-alert/60 bg-[rgb(242_139_114/0.08)] hover:border-alert"
                        : "border-border bg-surface hover:border-gold",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-full border",
                      m.feita
                        ? "border-bottle/50 text-bottle"
                        : m.urgente
                          ? "border-alert/70 text-alert"
                          : "border-gold/50 text-gold",
                    )}
                    aria-hidden
                  >
                    {m.feita ? <Check className="size-4.5" /> : <Icone className="size-4.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn("block text-sm leading-snug font-semibold", m.feita && "line-through decoration-1")}
                    >
                      {m.texto}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      {m.aventura && <span>{m.aventura}</span>}
                      {m.prazo && !m.feita && <span>prazo {formatarDia(m.prazo)}</span>}
                    </span>
                  </span>
                  <Selo m={m} />
                  {!m.feita && <ChevronRight className="size-4 shrink-0 text-gold" aria-hidden />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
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
            Confirme quem vai em <strong>Presença</strong>.
          </li>
          <li>
            Veja a sua parte em <strong>Custos</strong>. Guardar no <strong>Baú</strong> é opcional.
          </li>
        </ol>
      </Ajuda>
    </section>
  );
}

function Selo({ m }: { m: Missao }) {
  const [texto, classe] = m.feita
    ? ["Feita", "border-bottle/50 text-bottle"]
    : m.urgente
      ? ["Urgente", "border-alert/70 text-alert"]
      : m.opcional
        ? ["Opcional", "border-border text-muted-foreground"]
        : ["Pendente", "border-gold/50 text-wood"];
  return (
    <span
      className={cn(
        "hidden shrink-0 rounded-full border px-2 py-0.5 text-[0.65rem] font-extrabold tracking-wide uppercase min-[400px]:inline",
        classe,
      )}
    >
      {texto}
    </span>
  );
}
