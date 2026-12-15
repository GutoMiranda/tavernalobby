import type { Metadata } from "next";

import { Ajuda } from "@/components/ajuda";
import { ListaReceitas, type ReceitaDaLista } from "@/components/cardapio/lista-receitas";
import { IconePergaminho } from "@/components/icones";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirPermissao } from "@/lib/auth";
import { carregarCardapio, carregarReceitas } from "@/lib/cardapio-dados";

export const metadata: Metadata = { title: "Caderno de receitas" };

export default async function ReceitasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, pessoa, permissoes } = await exigirPermissao("cardapio", "ver");
  const [receitas, refeicoes] = await Promise.all([carregarReceitas(supabase), carregarCardapio(supabase, id)]);
  const lista: ReceitaDaLista[] = receitas.map((r) => ({
    ...r,
    podeExcluir: permissoes.cardapio.excluir || (permissoes.cardapio.editar && r.created_by === pessoa.id),
    usadaEm: refeicoes.filter((m) => m.receitas.includes(r.id)).length,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IconePergaminho className="text-gold" /> Caderno de receitas · {receitas.length}{" "}
          {receitas.length === 1 ? "receita" : "receitas"}
        </CardTitle>
        <Ajuda resumo="As receitas do grupo, usadas no Cardápio de qualquer aventura.">
          Cada receita tem rendimento (para quantas pessoas), tempo de preparo, ingredientes nas unidades de compra e
          modo de preparo. No Cardápio, o site escala os ingredientes para o número de pessoas de cada refeição e soma
          tudo na lista de compras. Mudar uma receita aqui muda o cálculo de todos os cardápios que a usam.
        </Ajuda>
      </CardHeader>
      <CardContent>
        <ListaReceitas receitas={lista} eventoId={id} podeEditar={permissoes.cardapio.editar} />
      </CardContent>
    </Card>
  );
}
