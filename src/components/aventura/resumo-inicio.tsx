import { CalendarClock, ChevronRight, Coins, PiggyBank } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type Evento, carregarAventura } from "@/lib/aventura-dados";
import { carregarCustos } from "@/lib/custos-dados";
import { depositosDoNucleo } from "@/lib/finance/economia";
import { formatarCentavos, formatarData } from "@/lib/format";

/**
 * "Seu resumo" na página inicial (computador ao lado das cartas; celular logo abaixo): sua parte na
 * aventura em andamento, quanto o núcleo já guardou no Baú (opcional, sem cobrança) e o próximo prazo.
 */
export async function ResumoInicio({
  supabase,
  evento,
  householdId,
}: {
  supabase: SupabaseClient;
  evento: Evento;
  householdId: string;
}) {
  const dados = await carregarAventura(supabase, evento.id);
  const custos = await carregarCustos(supabase, dados);
  const parte = custos.estimativa
    ? (custos.estimativa.porNucleo.get(householdId) ?? 0)
    : (custos.rateio.porNucleo.get(householdId) ?? 0);
  const guardado = depositosDoNucleo(custos.lancamentos, householdId).confirmadoCentavos;
  const prazo =
    evento.phase === "datas" && !evento.start_date
      ? { texto: "Votação das datas", data: evento.date_vote_deadline }
      : evento.phase === "estalagens" && !evento.chosen_accommodation_id
        ? { texto: "Escolha da estalagem", data: evento.accommodation_vote_deadline }
        : null;
  const base = `/aventuras/${evento.id}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Seu resumo</CardTitle>
        <CardDescription>{evento.name}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2 text-sm">
          {custos.itens.length > 0 && (
            <Linha
              href={`${base}/custos`}
              icone={Coins}
              rotulo={custos.estimativa ? "Sua parte (prévia)" : "Sua parte (núcleo)"}
            >
              {formatarCentavos(parte)}
            </Linha>
          )}
          <Linha href={`${base}/bau`} icone={PiggyBank} rotulo="Já guardado no Baú">
            {formatarCentavos(guardado)}
          </Linha>
          {prazo?.data && (
            <Linha
              href={`${base}/${evento.phase === "datas" ? "datas" : "estalagens"}`}
              icone={CalendarClock}
              rotulo={prazo.texto}
            >
              até {formatarData(prazo.data)}
            </Linha>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}

function Linha({
  href,
  icone: Icone,
  rotulo,
  children,
}: {
  href: string;
  icone: React.ComponentType<{ className?: string }>;
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2 hover:border-gold focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
      >
        <Icone className="size-5 shrink-0 text-bottle" />
        <span className="min-w-0 flex-1 text-muted-foreground">{rotulo}</span>
        <strong className="whitespace-nowrap text-foreground">{children}</strong>
        <ChevronRight className="size-4 shrink-0 text-gold" aria-hidden />
      </Link>
    </li>
  );
}
