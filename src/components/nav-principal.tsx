"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Abas do topo (computador), com a aba atual bem marcada: fundo dourado e filete de luz embaixo. */
export function NavPrincipal({ salao }: { salao: boolean }) {
  const caminho = usePathname();
  const itens = [
    { href: "/", rotulo: "Taverna" },
    { href: "/aventuras", rotulo: "Aventuras" },
    { href: "/familia", rotulo: "Minha família" },
    { href: "/karaoke", rotulo: "Karaokê" },
    { href: "/conquistas", rotulo: "Conquistas" },
    ...(salao ? [{ href: "/mestre", rotulo: "Salão do Mestre" }] : []),
  ];
  return (
    <nav aria-label="Principal" className="hidden border-t border-gold/20 sm:block">
      <ul className="mx-auto flex w-full max-w-screen-2xl gap-1 overflow-x-auto px-2 py-1.5 text-sm sm:px-4 lg:px-6">
        {itens.map(({ href, rotulo }) => {
          const ativo = href === "/" ? caminho === "/" : caminho === href || caminho.startsWith(`${href}/`);
          // O karaokê precisa carregar inteiro: a permissão do microfone vem com a página.
          const Ligacao = href === "/karaoke" ? "a" : Link;
          return (
            <li key={href}>
              <Ligacao
                href={href}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "aba-topo relative block rounded-md px-3.5 py-1.5 font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none",
                  ativo
                    ? "bg-gold text-on-gold shadow-[0_0_18px_-4px_var(--gold)]"
                    : "text-parchment hover:bg-white/10",
                )}
              >
                {rotulo}
              </Ligacao>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
