"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  IconeBalanca,
  IconeBau,
  IconeEscudo,
  IconeEstalagem,
  IconeEstandarte,
  IconeMantimentos,
  IconeMapa,
  IconePergaminho,
} from "@/components/icones";
import { efeitoAtivo } from "@/lib/efeitos";
import { cn } from "@/lib/utils";

/**
 * Abas da aventura como placas de madeira penduradas, com ícone, termo e palavra comum.
 * No celular (pedido do dono em 10/12/2026), as placas grandes saem e fica só a faixa de ícones,
 * sempre presa logo abaixo do cabeçalho, a mesma que aparece no computador ao rolar a página.
 */
export function AbasAventura({ id }: { id: string }) {
  const caminho = usePathname();
  // A aba tocada acende na hora; o conteúdo carrega embaixo com banner e abas parados.
  const [tocada, setTocada] = useState<string | null>(null);
  useEffect(() => setTocada(null), [caminho]);
  const base = `/aventuras/${id}`;
  const abas = [
    { href: base, rotulo: "Painel", comum: "resumo", Icone: IconeEstandarte },
    { href: `${base}/geral`, rotulo: "Mapa", comum: "rotas", Icone: IconeMapa },
    { href: `${base}/datas`, rotulo: "Datas", comum: "votação", Icone: IconePergaminho },
    { href: `${base}/estalagens`, rotulo: "Estalagens", comum: "hospedagem", Icone: IconeEstalagem },
    { href: `${base}/presenca`, rotulo: "Presença", comum: "quem vai", Icone: IconeEscudo },
    { href: `${base}/armazem`, rotulo: "Armazém", comum: "compras", Icone: IconeMantimentos },
    { href: `${base}/custos`, rotulo: "Custos", comum: "divisão", Icone: IconeBalanca },
    { href: `${base}/bau`, rotulo: "Baú", comum: "caixinha", Icone: IconeBau },
  ];

  const ativaDe = (href: string) =>
    tocada ? tocada === href : href === base ? caminho === base : caminho.startsWith(href);

  return (
    <>
      <AbasCongeladas abas={abas} ativaDe={ativaDe} onTocar={setTocada} />
      <nav
        aria-label="Seções da aventura"
        className="abas-celular bg-madeira sticky z-30 -mx-4 border-y border-gold/40 shadow-[0_8px_20px_-10px_rgb(0_0_0/0.9)] sm:hidden"
        style={{ top: "calc(4.5rem + env(safe-area-inset-top) + 1px)" }}
      >
        <FaixaAbas abas={abas} ativaDe={ativaDe} onTocar={setTocada} />
      </nav>
      <nav aria-label="Seções da aventura" className="pb-1 max-sm:hidden" data-abas-aventura>
        <ul className="grid grid-cols-4 gap-x-1.5 gap-y-4 pt-3 sm:grid-cols-8 sm:gap-2">
          {abas.map(({ href, rotulo, comum, Icone }) => {
            const ativa = ativaDe(href);
            return (
              <li key={href} className="relative">
                {/* Correntinhas da placa */}
                <span
                  aria-hidden
                  className="absolute -top-3 left-1/4 h-3 w-px bg-gradient-to-b from-transparent to-[#8a6a45]"
                />
                <span
                  aria-hidden
                  className="absolute -top-3 right-1/4 h-3 w-px bg-gradient-to-b from-transparent to-[#8a6a45]"
                />
                <Link
                  href={href}
                  data-navegacao="leve"
                  onClick={() => setTocada(href)}
                  aria-current={ativa ? "page" : undefined}
                  className={cn(
                    "group flex h-full min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center transition-all duration-200 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none sm:px-2 sm:py-2.5",
                    "bg-[linear-gradient(180deg,#3a2a1d,#2a1f17)] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_6px_14px_-8px_rgb(0_0_0/0.8)]",
                    ativa
                      ? "-translate-y-0.5 border-gold text-wood shadow-[0_0_0_1px_var(--gold),0_0_24px_-6px_var(--gold)]"
                      : "border-[#4a3725] text-muted-foreground hover:-translate-y-0.5 hover:border-[#7a5a38] hover:text-foreground",
                  )}
                >
                  <Icone
                    className={cn(
                      "size-6 transition-transform duration-200 group-hover:scale-110 sm:size-7",
                      ativa && "text-gold drop-shadow-[0_0_6px_rgb(242_165_65/0.6)]",
                    )}
                  />
                  <span className="max-w-full truncate font-display text-[0.8rem] leading-none font-semibold min-[400px]:text-[0.88rem] sm:text-[0.95rem]">
                    {rotulo}
                  </span>
                  <span className="max-w-full truncate text-[0.62rem] leading-none opacity-75 sm:text-[0.68rem]">
                    {comum}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

type Aba = { href: string; rotulo: string; comum: string; Icone: React.ComponentType<{ className?: string }> };

/**
 * Efeito "Abas congeladas" (decisão 121): quando as placas saem da tela ao rolar,
 * uma faixa fina com as mesmas abas fica presa logo abaixo do cabeçalho.
 * Desliga com abas: "desligado" em src/lib/efeitos.ts.
 */
function AbasCongeladas({
  abas,
  ativaDe,
  onTocar,
}: {
  abas: Aba[];
  ativaDe: (href: string) => boolean;
  onTocar: (href: string) => void;
}) {
  const [modo, setModo] = useState<"faixa" | "desligado">("desligado");
  const [visivel, setVisivel] = useState(false);
  const [topo, setTopo] = useState(0);

  useEffect(() => {
    const m = efeitoAtivo("abas");
    setModo(m);
    if (m === "desligado") return;
    const placas = document.querySelector("[data-abas-aventura]");
    if (!placas) return;
    const medir = () => setTopo(document.querySelector("header")?.getBoundingClientRect().bottom ?? 0);
    medir();
    const obs = new IntersectionObserver(
      ([e]) => {
        medir();
        setVisivel(!e.isIntersecting && e.boundingClientRect.top < window.innerHeight / 2);
      },
      { rootMargin: "-80px 0px 0px 0px" },
    );
    obs.observe(placas);
    window.addEventListener("resize", medir);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);

  if (modo === "desligado" || typeof document === "undefined") return null;
  return createPortal(
    <nav
      aria-label="Seções da aventura (atalho)"
      aria-hidden={!visivel}
      inert={!visivel}
      style={{ top: topo }}
      className={cn(
        "abas-congeladas bg-madeira fixed inset-x-0 z-30 border-b border-gold/40 shadow-[0_8px_20px_-10px_rgb(0_0_0/0.9)] transition-[translate,opacity] duration-300 max-sm:hidden",
        visivel ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0",
      )}
    >
      <FaixaAbas abas={abas} ativaDe={ativaDe} onTocar={onTocar} />
    </nav>,
    document.body,
  );
}

/** Faixa fina com ícone e nome de cada aba; rola de lado no celular, com a aba atual sempre à vista. */
function FaixaAbas({
  abas,
  ativaDe,
  onTocar,
}: {
  abas: Aba[];
  ativaDe: (href: string) => boolean;
  onTocar: (href: string) => void;
}) {
  const lista = useRef<HTMLUListElement>(null);
  const atual = abas.find((a) => ativaDe(a.href))?.href;

  // Centraliza a aba atual mexendo só na rolagem lateral da faixa (a página não pula).
  useEffect(() => {
    const ul = lista.current;
    const el = ul?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!ul || !el) return;
    const r = el.getBoundingClientRect();
    const u = ul.getBoundingClientRect();
    ul.scrollLeft += r.left + r.width / 2 - (u.left + u.width / 2);
  }, [atual]);

  return (
    <ul
      ref={lista}
      className="mx-auto flex max-w-screen-2xl gap-1 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] sm:justify-center sm:px-6"
    >
      {abas.map(({ href, rotulo, Icone }) => {
        const ativa = ativaDe(href);
        return (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              data-navegacao="leve"
              onClick={() => onTocar(href)}
              aria-current={ativa ? "page" : undefined}
              title={rotulo}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none",
                ativa
                  ? "border-gold bg-gold/15 text-wood shadow-[0_0_14px_-6px_var(--gold)]"
                  : "border-transparent text-muted-foreground hover:border-[#7a5a38] hover:text-foreground",
              )}
            >
              <Icone className={cn("size-5", ativa && "text-gold")} />
              <span className="font-display font-semibold">{rotulo}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
