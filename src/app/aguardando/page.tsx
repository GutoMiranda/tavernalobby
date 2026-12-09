import { Hourglass } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AcaoForm } from "@/components/acao-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSessao } from "@/lib/auth";

import { salvarMeusNomes } from "@/app/familia/actions";

export const metadata: Metadata = { title: "Aguardando aprovação" };

export default async function AguardandoPage() {
  const sessao = await getSessao();
  if (!sessao) redirect("/entrar");
  if (sessao.pessoa?.status === "approved") redirect("/");

  const banido = sessao.pessoa?.status === "banned";
  const { data: nucleo } = sessao.pessoa
    ? await sessao.supabase
        .from("households")
        .select("name")
        .eq("id", sessao.pessoa.household_id)
        .maybeSingle<{ name: string }>()
    : { data: null };
  const recusado = banido || sessao.pessoa?.status === "rejected";

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-6">
      <Card>
        <CardHeader>
          <span
            className="mb-1 inline-flex size-12 items-center justify-center rounded-full bg-surface text-gold"
            aria-hidden
          >
            <Hourglass className="size-6" />
          </span>
          <CardTitle>
            {banido ? "Acesso bloqueado" : recusado ? "Acesso não aprovado" : "Aguardando aprovação"}
          </CardTitle>
          <CardDescription>
            {banido
              ? "O Mestre da Taverna (admin) bloqueou este acesso. Se for engano, fale com ele no WhatsApp."
              : recusado
                ? "O Mestre da Taverna (admin) não aprovou este acesso. Se for engano, fale com ele no WhatsApp."
                : "Você entrou como " +
                  (sessao.pessoa?.name ?? sessao.user.email) +
                  ". Agora o Mestre da Taverna (admin) precisa aprovar seu acesso. Enquanto isso, puxe uma cadeira perto da lareira."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Conta: <strong className="text-foreground">{sessao.user.email}</strong>
          </p>
        </CardContent>
      </Card>

      {!recusado && sessao.pessoa && (
        <Card>
          <CardHeader>
            <CardTitle>Como o grupo te chama?</CardTitle>
            <CardDescription>
              Confira seu nome e o nome da sua família. É assim que você aparece na presença, nos custos e no chat.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AcaoForm action={salvarMeusNomes} textoBotao="Salvar nomes">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="nome">Seu nome</Label>
                <Input id="nome" name="nome" required maxLength={80} defaultValue={sessao.pessoa.name} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="nucleo">Nome da sua família (núcleo)</Label>
                <Input
                  id="nucleo"
                  name="nucleo"
                  required
                  maxLength={80}
                  defaultValue={nucleo?.name ?? ""}
                  placeholder="Ex.: Família Silva"
                />
              </div>
            </AcaoForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
