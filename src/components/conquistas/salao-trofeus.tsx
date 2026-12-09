"use client";

import { useState } from "react";

import { Brasao } from "@/components/conquistas/brasao";
import { NIVEIS } from "@/lib/conquistas/catalogo";
import type { EstadoConquista, Salao } from "@/lib/conquistas/salao";
import { formatarData } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filtro = "todas" | "ganhas" | "faltando";

const COR_NIVEL = {
  bronze: "text-[#8a4a1c]",
  prata: "text-[#4b515c]",
  ouro: "text-[#7a4f05]",
  lendaria: "text-[#5a3cc4]",
} as const;

/** Lista do Salão de Troféus, com filtro (todas, ganhas, faltando) e uma seção por categoria. */
export function SalaoTrofeus({ secoes }: { secoes: Salao["secoes"] }) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const passa = (c: EstadoConquista) =>
    filtro === "todas" || (filtro === "ganhas" ? c.estado === "ganha" : c.estado !== "ganha");

  return (
    <div className="flex flex-col gap-7">
      <div role="group" aria-label="Filtrar conquistas" className="flex flex-wrap gap-2">
        {(
          [
            ["todas", "Todas"],
            ["ganhas", "Conquistadas"],
            ["faltando", "Faltando"],
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={filtro === valor}
            onClick={() => setFiltro(valor)}
            className={cn(
              "min-h-11 rounded-full border px-5 text-sm font-extrabold transition-colors focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none",
              filtro === valor
                ? "border-gold bg-gold text-on-gold"
                : "border-input text-parchment hover:border-gold/70",
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {secoes.map((s) => {
        const itens = s.itens.filter(passa);
        if (itens.length === 0) return null;
        return (
          <section key={s.id} aria-labelledby={`cat-${s.id}`} className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-baseline gap-x-3 border-b border-border/70 pb-2">
              <h2 id={`cat-${s.id}`} className="font-display text-3xl text-wood">
                {s.nome}
              </h2>
              <span className="text-sm text-muted-foreground">{s.comum}</span>
              <span className="ml-auto text-sm font-extrabold text-gold">
                {s.feitas} de {s.itens.length}
              </span>
            </div>
            <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {itens.map((c) => (
                <li key={c.id} id={c.id}>
                  <CartaoConquista c={c} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function CartaoConquista({ c }: { c: EstadoConquista }) {
  if (c.estado === "ganha") {
    return (
      <article className="flex h-full items-start gap-3.5 rounded-2xl border border-[#c9a46a] bg-parchment p-4 text-[#2e1d0e] shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_6px_18px_rgb(0_0_0/0.35)]">
        <Brasao nivel={c.nivel} icone={c.icone} tamanho={68} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className={cn("text-[0.7rem] font-extrabold tracking-[0.12em] uppercase", COR_NIVEL[c.nivel])}>
            {NIVEIS[c.nivel].nome} · {c.comum}
          </span>
          <h3 className="font-display text-[1.35rem] leading-tight">{c.nome}</h3>
          <p className="text-sm leading-snug text-[#4a3523] italic">“{c.frase}”</p>
          <p className="text-xs font-bold text-[#6b5034]">
            {c.ganhaEm ? `Conquistada em ${formatarData(c.ganhaEm)}` : "Conquistada"} · {c.como}
          </p>
        </div>
      </article>
    );
  }
  const oculta = c.estado === "oculta";
  return (
    <article className="flex h-full items-start gap-3.5 rounded-2xl border border-dashed border-[#5e4631] bg-[#2a1f17] p-4">
      <Brasao nivel={c.nivel} icone={c.icone} tamanho={68} estado={c.estado} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[0.7rem] font-extrabold tracking-[0.12em] text-muted-foreground uppercase">
          {oculta ? "Secreta" : `${NIVEIS[c.nivel].nome} · ${c.comum}`}
        </span>
        <h3 className="font-display text-[1.35rem] leading-tight text-parchment">{oculta ? "???" : c.nome}</h3>
        <p className="text-sm leading-snug text-[#e8d7b8]">
          {oculta ? (
            <span className="text-muted-foreground italic">Dica: {c.dica}</span>
          ) : (
            <>
              <b className="text-gold">Como conseguir:</b> {c.como}
            </>
          )}
        </p>
        {c.progresso && (
          <div className="mt-1.5 flex items-center gap-2.5">
            <div
              role="progressbar"
              aria-label={`Progresso de ${c.nome}`}
              aria-valuemin={0}
              aria-valuemax={c.progresso.alvo}
              aria-valuenow={c.progresso.atual}
              className="h-2 flex-1 overflow-hidden rounded-full border border-border bg-field"
            >
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#b36b34,#e6a83a)]"
                style={{ width: `${c.progresso.pct}%` }}
              />
            </div>
            <span className="text-xs font-extrabold text-wood">
              {c.progresso.atual.toLocaleString("pt-BR")} de {c.progresso.alvo.toLocaleString("pt-BR")}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
