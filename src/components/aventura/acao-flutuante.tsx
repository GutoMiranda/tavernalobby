"use client";

import { Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { efeitoAtivo, movimentoReduzido } from "@/lib/efeitos";
import { cn } from "@/lib/utils";

/**
 * Efeito "Botão flutuante de ação" (decisão 122): quando a ação principal da aba
 * (marcada com data-acao-principal="Rótulo") sai da tela, um botão no canto leva até ela.
 * Com data-acao-clicar, o botão aciona a ação direto (ex.: abrir a gaveta de novo item).
 */
export function AcaoFlutuante() {
  const caminho = usePathname();
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    setAlvo(null);
    setVisivel(false);
    if (efeitoAtivo("acao") === "desligado") return;
    let obs: IntersectionObserver | null = null;
    let atual: HTMLElement | null = null;
    const procurar = () => {
      if (atual?.isConnected) return;
      // O alvo sumiu (a tela foi atualizada): procura de novo.
      obs?.disconnect();
      obs = null;
      atual = document.querySelector<HTMLElement>("main [data-acao-principal]");
      setAlvo(atual);
      setVisivel(false);
      if (!atual) return;
      obs = new IntersectionObserver(([e]) => setVisivel(!e.isIntersecting && e.target.isConnected), {
        threshold: 0.05,
      });
      obs.observe(atual);
    };
    procurar();
    // O conteúdo da aba pode chegar depois (carregamento em partes) ou ser trocado ao salvar.
    const mut = new MutationObserver(procurar);
    mut.observe(document.querySelector("main") ?? document.body, { childList: true, subtree: true });
    return () => {
      mut.disconnect();
      obs?.disconnect();
    };
  }, [caminho]);

  if (!alvo) return null;
  const rotulo = alvo.dataset.acaoPrincipal ?? "Ação";

  function ir() {
    if (!alvo) return;
    if (alvo.hasAttribute("data-acao-clicar")) {
      alvo.click();
      return;
    }
    alvo.scrollIntoView({ behavior: movimentoReduzido() ? "auto" : "smooth", block: "start" });
    const campo = alvo.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
    setTimeout(() => campo?.focus({ preventScroll: true }), 450);
  }

  return (
    <button
      type="button"
      onClick={ir}
      tabIndex={visivel ? 0 : -1}
      aria-hidden={!visivel}
      className={cn(
        "acao-flutuante fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 inline-flex h-12 items-center gap-2 rounded-full border-2 border-[#ffd28a] bg-gold px-5 font-display text-lg font-bold text-on-gold shadow-[0_10px_24px_-8px_black,0_0_24px_-6px_var(--gold)] transition-[opacity,translate] duration-300 focus-visible:ring-2 focus-visible:ring-parchment focus-visible:outline-none sm:right-6 sm:bottom-6",
        visivel ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <Sparkles className="size-5" aria-hidden />
      {rotulo}
    </button>
  );
}
