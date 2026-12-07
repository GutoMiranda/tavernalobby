import type { Fase } from "@/lib/aventura";
import { cn } from "@/lib/utils";

const ETAPAS: { fase: Fase; rotulo: string }[] = [
  { fase: "datas", rotulo: "Datas" },
  { fase: "estalagens", rotulo: "Estalagem" },
  { fase: "presenca", rotulo: "Presença" },
  { fase: "preparativos", rotulo: "Preparativos" },
  { fase: "concluida", rotulo: "Aventura!" },
];

/**
 * Efeito "Trilha de fases da aventura" (decisão 122): marcos da aventura no banner,
 * com os já vencidos marcados, o atual brilhando e o caminho dourado até ele.
 * Variações pelo CSS: completa (com nomes), simples (só marcos) ou desligado.
 */
export function TrilhaFases({ fase }: { fase: Fase }) {
  if (fase === "cancelada") return null;
  const atual = ETAPAS.findIndex((e) => e.fase === fase);
  return (
    <ol className="trilha-fases mt-3 flex w-full max-w-xl items-start" aria-label="Fases da aventura">
      {ETAPAS.map((e, i) => {
        const estado = i < atual ? "feita" : i === atual ? "atual" : "proxima";
        return (
          <li
            key={e.fase}
            className="relative flex flex-1 flex-col items-center gap-1"
            aria-current={estado === "atual" ? "step" : undefined}
          >
            {i > 0 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-3 right-1/2 h-0.5 w-full -translate-y-1/2",
                  i <= atual ? "bg-gold shadow-[0_0_6px_var(--gold)]" : "bg-parchment/25",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 grid size-6 place-items-center rounded-full border-2 text-xs font-bold",
                estado === "feita" && "border-gold bg-gold text-on-gold",
                estado === "atual" && "trilha-atual border-gold bg-[#2a1f17] text-gold",
                estado === "proxima" && "border-parchment/35 bg-[#1b1511] text-parchment/50",
              )}
            >
              {estado === "feita" ? "✓" : i + 1}
            </span>
            <span
              className={cn(
                "trilha-rotulo text-[0.65rem] leading-tight sm:text-xs",
                estado === "atual" ? "font-semibold text-gold" : "text-parchment/70",
              )}
            >
              {e.rotulo}
              <span className="sr-only">
                {estado === "feita" ? " (feita)" : estado === "atual" ? " (agora)" : " (depois)"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
