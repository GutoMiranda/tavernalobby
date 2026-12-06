import type { Metadata } from "next";

import { AcaoForm } from "@/components/acao-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { exigirAdmin } from "@/lib/auth";
import { webhookConfigurado } from "@/lib/discord/enviar";
import { IDS_AVISO_DISCORD, INTERVALOS_RESUMO, TIPOS_AVISO_DISCORD, tiposValidos } from "@/lib/discord/tipos";
import { formatarDataHora } from "@/lib/format";

import { enviarResumoDiscord, enviarTesteDiscord, salvarConfigDiscord } from "./actions";

export const metadata: Metadata = { title: "Discord" };

const CAIXA = "mt-0.5 size-5 shrink-0 accent-[var(--gold)]";

function rotuloIntervalo(n: number) {
  if (n === 0) return "Desligado";
  if (n === 1) return "Todo dia";
  if (n === 7) return "Toda semana (7 dias)";
  if (n === 14) return "A cada 2 semanas (14 dias)";
  if (n === 30) return "Todo mês (30 dias)";
  return `A cada ${n} dias`;
}

export default async function DiscordPage() {
  const { supabase } = await exigirAdmin();
  const { data } = await supabase
    .from("discord_config")
    .select("enabled_kinds, summary_every_days, summary_last_sent_at")
    .maybeSingle<{ enabled_kinds: string[]; summary_every_days: number; summary_last_sent_at: string | null }>();
  const ligados = new Set(data ? tiposValidos(data.enabled_kinds) : IDS_AVISO_DISCORD);
  const intervalo = data?.summary_every_days ?? 7;
  const temWebhook = webhookConfigurado();

  return (
    <div className="flex flex-col gap-4">
      {!data && (
        <p className="rounded-lg border border-alert/50 bg-alert/10 p-3 text-sm">
          Falta aplicar a migração 26 no banco (scripts/db.ps1 push). Até lá, todos os avisos ficam ligados e o resumo
          sai toda semana.
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Corvos mensageiros · avisos no Discord</CardTitle>
          <CardDescription>
            {temWebhook
              ? "O canal do Discord está ligado. Escolha o que a taverna avisa por lá."
              : "Falta a DISCORD_WEBHOOK_URL na Vercel. Sem ela, nada é enviado (veja docs/setup.md, seção 8)."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AcaoForm action={salvarConfigDiscord} textoBotao="Salvar avisos">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-semibold">Avisos na hora</legend>
              {TIPOS_AVISO_DISCORD.map((t) => (
                <label key={t.id} className="flex items-start gap-3 rounded-lg border border-border p-2.5">
                  <input
                    type="checkbox"
                    name="tipo"
                    value={t.id}
                    defaultChecked={ligados.has(t.id)}
                    className={CAIXA}
                  />
                  <span>
                    <span className="font-medium">{t.rotulo}</span>
                    <span className="block text-sm text-muted-foreground">{t.dica}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <label className="flex flex-col gap-1.5">
              <span className="font-semibold">Resumo da taverna (pergaminho)</span>
              <span className="text-sm text-muted-foreground">
                Total guardado e quanto falta para a meta, confirmados, dias que faltam e quem ainda não votou, de cada
                aventura em andamento. Sai por volta das 9h.
              </span>
              <select
                name="intervalo"
                defaultValue={String(intervalo)}
                className="h-11 rounded-md border border-input bg-background px-3"
              >
                {INTERVALOS_RESUMO.map((n) => (
                  <option key={n} value={n}>
                    {rotuloIntervalo(n)}
                  </option>
                ))}
              </select>
              <span className="text-sm text-muted-foreground">
                Último resumo:{" "}
                {data?.summary_last_sent_at ? formatarDataHora(data.summary_last_sent_at) : "nenhum ainda"}
              </span>
            </label>
          </AcaoForm>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Testar agora</CardTitle>
          <CardDescription>Manda para o canal na hora, sem esperar o agendamento.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <AcaoForm
            action={enviarTesteDiscord}
            textoBotao="Enviar mensagem de teste"
            textoEnviando="Enviando…"
            variante="outline"
          />
          <AcaoForm
            action={enviarResumoDiscord}
            textoBotao="Enviar o resumo agora"
            textoEnviando="Montando o pergaminho…"
          />
        </CardContent>
      </Card>
    </div>
  );
}
