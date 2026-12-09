import { MoreHorizontal } from "lucide-react";

/**
 * Ações de gestão de um card (editar, decidir, indisponível, remover) recolhidas num botão "⋯".
 * Abre logo abaixo, dentro do próprio card (sem camada flutuante: não é cortado por cards com bordas
 * arredondadas). Funciona sem JavaScript (details/summary).
 */
export function MenuAcoes({ children, rotulo }: { children: React.ReactNode; rotulo: string }) {
  return (
    <details className="group mt-auto border-t border-border pt-2">
      <summary
        className="ml-auto flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-sm text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none [&::-webkit-details-marker]:hidden"
        aria-label={`Mais opções de ${rotulo}`}
      >
        <MoreHorizontal className="size-4" aria-hidden />
        <span>Opções</span>
      </summary>
      <div className="mt-2 flex flex-wrap justify-end gap-2 rounded-md border border-border bg-popover p-2">
        {children}
      </div>
    </details>
  );
}
