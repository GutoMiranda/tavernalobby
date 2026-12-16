"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Sub-abas do Armazém: lista de compras, cardápio dos dias e caderno de receitas. */
export function AbasArmazem({ eventoId }: { eventoId: string }) {
  const caminho = usePathname();
  const base = `/aventuras/${eventoId}/armazem`;
  const abas = [
    { href: base, rotulo: "Lista de compras" },
    { href: `${base}/cardapio`, rotulo: "Cardápio" },
    { href: `${base}/receitas`, rotulo: "Receitas" },
  ];
  return (
    <nav aria-label="Seções do Armazém" className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-max gap-1 rounded-lg border border-gold/40 bg-black/20 p-1">
        {abas.map((a) => {
          const ativa = a.href === base ? caminho === base : caminho.startsWith(a.href);
          return (
            <li key={a.href}>
              <Link
                href={a.href}
                aria-current={ativa ? "page" : undefined}
                className={cn(
                  "block rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  ativa ? "bg-gold text-on-gold shadow" : "text-parchment/90 hover:bg-gold/15",
                )}
              >
                {a.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
