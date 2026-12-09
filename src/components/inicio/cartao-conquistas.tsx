import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { Brasao } from "@/components/conquistas/brasao";
import type { Salao } from "@/lib/conquistas/salao";

/** Resumo do Salão de Troféus na página inicial: x de N, barra e os últimos brasões ganhos. */
export function CartaoConquistas({ salao }: { salao: Salao }) {
  const ultimas = salao.recentes.slice(0, 4);
  return (
    <Link
      href="/conquistas"
      className="atalho-ambiente group flex flex-col gap-3 rounded-2xl border border-gold/45 p-4 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none sm:p-5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl text-wood">
          Salão de Troféus <span className="font-sans text-sm text-muted-foreground">· conquistas</span>
        </h2>
        <ChevronRight
          className="size-5 shrink-0 text-gold transition-[translate] group-hover:translate-x-1"
          aria-hidden
        />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-4xl leading-none text-gold">{salao.feitas}</span>
        <span className="text-muted-foreground">de {salao.total} conquistas</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full border border-border bg-field" aria-hidden>
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#b36b34,var(--gold)_70%,#ffe08a)]"
          style={{ width: `${salao.pct}%` }}
        />
      </div>
      {ultimas.length > 0 ? (
        <ul className="flex items-center gap-2" aria-label="Últimas conquistas">
          {ultimas.map((c) => (
            <li key={c.id} title={c.nome}>
              <Brasao nivel={c.nivel} icone={c.icone} tamanho={40} rotulo={c.nome} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Vote, confirme presença ou mande um “oi” no chat para ganhar a primeira.
        </p>
      )}
      {salao.maisPerto?.progresso && (
        <p className="text-xs text-muted-foreground">
          Mais perto: <b className="text-parchment">{salao.maisPerto.nome}</b> ({salao.maisPerto.progresso.atual} de{" "}
          {salao.maisPerto.progresso.alvo})
        </p>
      )}
    </Link>
  );
}
