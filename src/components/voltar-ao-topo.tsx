"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

import { efeitoAtivo, movimentoReduzido } from "@/lib/efeitos";
import { cn } from "@/lib/utils";

/** Efeito "Voltar ao topo" (decisão 122): vela acesa ou seta simples no canto, depois de rolar a tela. */
export function VoltarAoTopo() {
  const [modo, setModo] = useState<"vela" | "simples" | "desligado">("desligado");
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const m = efeitoAtivo("topo");
    setModo(m);
    if (m === "desligado") return;
    const ver = () => setVisivel(window.scrollY > 700);
    ver();
    window.addEventListener("scroll", ver, { passive: true });
    return () => window.removeEventListener("scroll", ver);
  }, []);

  if (modo === "desligado") return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: movimentoReduzido() ? "auto" : "smooth" })}
      aria-label="Voltar ao topo"
      title="Voltar ao topo"
      tabIndex={visivel ? 0 : -1}
      aria-hidden={!visivel}
      className={cn(
        "fixed right-4 bottom-[calc(9.25rem+env(safe-area-inset-bottom))] z-30 grid size-12 place-items-center rounded-full border border-gold/60 bg-[#231a13]/95 text-gold shadow-[0_8px_20px_-8px_black] transition-[opacity,translate] duration-300 hover:border-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none sm:right-6 sm:bottom-[5.25rem]",
        visivel ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      {modo === "vela" ? (
        <svg viewBox="0 0 24 32" className="h-8 w-6" aria-hidden focusable="false">
          <ellipse cx="12" cy="9" rx="7" ry="8" fill="rgb(242 165 65 / 0.25)" />
          <path
            className="chama"
            d="M12 2c2.6 3.2 3.6 5.4 3.6 7.2A3.6 3.6 0 0 1 8.4 9.2C8.4 7.4 9.4 5.2 12 2z"
            fill="#f2a541"
          />
          <path
            className="chama"
            d="M12 5.5c1.2 1.6 1.7 2.6 1.7 3.5a1.7 1.7 0 0 1-3.4 0c0-.9.5-1.9 1.7-3.5z"
            fill="#fff1c9"
          />
          <rect x="9" y="13" width="6" height="14" rx="1.2" fill="#f0dfba" />
          <path d="M9 15.5h6" stroke="#c9a46a" strokeWidth="0.8" />
          <rect x="6" y="27" width="12" height="3" rx="1.5" fill="#c9933f" />
        </svg>
      ) : (
        <ArrowUp className="size-6" aria-hidden />
      )}
    </button>
  );
}
