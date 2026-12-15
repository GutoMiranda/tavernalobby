import { AbasArmazem } from "@/components/cardapio/abas-armazem";
import { getPermissoes } from "@/lib/auth";

/** Armazém: as sub-abas de Cardápio e Caderno de receitas só aparecem para quem tem a permissão (decisão 142). */
export default async function ArmazemLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { cardapio } = await getPermissoes();
  return (
    <div className="flex flex-col gap-4">
      {cardapio.ver && <AbasArmazem eventoId={id} />}
      {children}
    </div>
  );
}
