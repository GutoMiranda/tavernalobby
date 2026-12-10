import type { Metadata } from "next";

import { Dica } from "@/components/dica";
import { AcaoForm } from "@/components/acao-form";
import { CampoLugar } from "@/components/mapas/campo-lugar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COLUNAS_PESSOA, exigirMembro, type Pessoa } from "@/lib/auth";
import { PARENTESCOS } from "@/lib/familia";

import {
  adicionarDependente,
  cancelarVinculo,
  pedirVinculo,
  renomearNucleo,
  responderVinculo,
  salvarOrigem,
} from "./actions";
import { PessoaItem } from "./pessoa-item";

export const metadata: Metadata = { title: "Minha família" };

const SELECT = "h-10 w-full rounded-md border border-input bg-field px-3 text-base md:text-sm";

type Pedido = {
  id: string;
  from_person_id: string;
  to_person_id: string;
  relationship: string | null;
  status: string;
};

export default async function FamiliaPage() {
  const { supabase, pessoa } = await exigirMembro();

  const [{ data: nucleo }, { data: membros }, { data: todos, error: erroTodos }, { data: pedidos }] = await Promise.all(
    [
      supabase
        .from("households")
        .select("id, name, origin_text")
        .eq("id", pessoa.household_id)
        .single<{ id: string; name: string; origin_text: string | null }>(),
      supabase
        .from("people")
        .select(COLUNAS_PESSOA)
        .eq("household_id", pessoa.household_id)
        .order("created_at")
        .returns<Pessoa[]>(),
      supabase
        .from("people")
        .select("id, name, household_id, user_id, households!people_household_id_fkey(name)")
        .eq("status", "approved")
        .not("user_id", "is", null)
        .order("name")
        .returns<
          { id: string; name: string; household_id: string; user_id: string; households: { name: string } | null }[]
        >(),
      supabase
        .from("family_links")
        .select("id, from_person_id, to_person_id, relationship, status")
        .eq("status", "pendente")
        .order("created_at")
        .returns<Pedido[]>(),
    ],
  );
  // Sem a lista de membros, a tela diria que "todos já são da sua família"; registra o motivo.
  if (erroTodos) console.error(`[familia] membros com cadastro: ${erroTodos.message}`);
  const nomeDe = new Map((todos ?? []).map((t) => [t.id, t]));
  const recebidos = (pedidos ?? []).filter((p) => p.to_person_id === pessoa.id);
  const enviados = (pedidos ?? []).filter((p) => p.from_person_id === pessoa.id);
  const candidatos = (todos ?? []).filter((t) => t.household_id !== pessoa.household_id);

  const lista = (membros ?? []).map((m) => ({
    id: m.id,
    name: m.name,
    relationship: m.relationship,
    is_child: m.is_child,
    tem_login: !!m.user_id,
    sou_eu: m.id === pessoa.id,
  }));
  const adultos = lista.filter((m) => !m.is_child).length;
  const criancas = lista.length - adultos;

  return (
    <div className="flex flex-col gap-6">
      <section>
        <p className="text-sm text-muted-foreground">Minha família · núcleo</p>
        <h1 className="text-2xl font-bold text-wood">{nucleo?.name ?? "Minha família"}</h1>
        <p className="text-muted-foreground">
          {adultos} {adultos === 1 ? "adulto" : "adultos"}
          {criancas > 0 && ` e ${criancas} ${criancas === 1 ? "criança" : "crianças"}`}. Você confirma presença e opções
          por todos daqui, e os valores do núcleo aparecem somados para quem paga. Seu personagem (emblema, cor e
          epíteto) se edita tocando no seu avatar, no topo.
        </p>
      </section>

      {recebidos.length > 0 && (
        <Card id="pedidos" moldura="ouro">
          <CardHeader>
            <CardTitle>Pedidos para entrar numa família</CardTitle>
            <CardDescription>
              Ao aceitar, você (e quem é do seu núcleo hoje) passa para a família de quem chamou. O que vocês já
              guardaram no Baú vai junto; nada se perde e ninguém é criado duas vezes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {recebidos.map((p) => {
                const de = nomeDe.get(p.from_person_id);
                return (
                  <li key={p.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
                    <p>
                      <strong>{de?.name ?? "Alguém"}</strong> ({de?.households?.name ?? "outra família"}) chamou você
                      {p.relationship ? (
                        <>
                          {" "}
                          como <strong>{p.relationship}</strong>
                        </>
                      ) : null}
                      .
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <AcaoForm
                        action={responderVinculo}
                        textoBotao="Aceitar e juntar as famílias"
                        textoEnviando="Juntando…"
                      >
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="resposta" value="aceitar" />
                      </AcaoForm>
                      <AcaoForm
                        action={responderVinculo}
                        textoBotao="Recusar"
                        variante="outline"
                        textoEnviando="Recusando…"
                      >
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="resposta" value="recusar" />
                      </AcaoForm>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="grade-taverna grade-2">
        <Card className="lg:row-span-3">
          <CardHeader>
            <CardTitle>
              Quem é da família{" "}
              <Dica>
                Seu núcleo é quem você confirma presença e paga junto (cônjuge, filhos…). Cadastre todos: crianças
                contam para comida e camas, mas não pagam.
              </Dica>
            </CardTitle>
            <CardDescription>Crianças contam para comida e camas, mas não entram no rateio dos custos.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {lista.map((m) => (
                <PessoaItem key={m.id} pessoa={m} />
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Chamar quem já tem cadastro{" "}
              <Dica>
                Para quem já entrou na Taverna com a própria conta (cônjuge, filho adulto…). A pessoa recebe o pedido e,
                ao aceitar, vocês viram uma família só, sem ninguém repetido nas contas.
              </Dica>
            </CardTitle>
            <CardDescription>Escolha a pessoa e o parentesco. Ela confirma do lado dela.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {candidatos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todos os membros com cadastro já são da sua família.</p>
            ) : (
              <AcaoForm action={pedirVinculo} textoBotao="Enviar pedido" textoEnviando="Enviando…">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="vinculo-pessoa">Pessoa</Label>
                    <select id="vinculo-pessoa" name="pessoa" required defaultValue="" className={SELECT}>
                      <option value="" disabled>
                        Escolha um membro…
                      </option>
                      {candidatos.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.households?.name ? ` · ${c.households.name}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="vinculo-parentesco">Parentesco</Label>
                    <Input
                      id="vinculo-parentesco"
                      name="parentesco"
                      list="lista-parentescos"
                      maxLength={40}
                      placeholder="cônjuge, filho(a)…"
                      autoComplete="off"
                    />
                    <datalist id="lista-parentescos">
                      {PARENTESCOS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </AcaoForm>
            )}
            {enviados.length > 0 && (
              <ul className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
                {enviados.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Aguardando <strong>{nomeDe.get(p.to_person_id)?.name ?? "a pessoa"}</strong> aceitar
                      {p.relationship ? ` (${p.relationship})` : ""}.
                    </span>
                    <AcaoForm
                      action={cancelarVinculo}
                      textoBotao="Cancelar pedido"
                      variante="ghost"
                      tamanho="sm"
                      textoEnviando="Cancelando…"
                    >
                      <input type="hidden" name="id" value={p.id} />
                    </AcaoForm>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Adicionar quem não tem cadastro</CardTitle>
            <CardDescription>
              Para crianças e para quem não vai usar o site. Se a pessoa já tem conta na Taverna, use “Chamar quem já
              tem cadastro”, para ela não aparecer duas vezes. Um adulto daqui pode ganhar login próprio depois.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AcaoForm action={adicionarDependente} textoBotao="Adicionar à família" limparAoConcluir>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="novo-nome">Nome</Label>
                  <Input id="novo-nome" name="nome" required maxLength={80} autoComplete="off" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="novo-parentesco">Parentesco</Label>
                  <Input id="novo-parentesco" name="parentesco" maxLength={40} placeholder="cônjuge, filho, mãe…" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="crianca" className="size-4 accent-bottle" />É criança (não entra no rateio
                de custos)
              </label>
            </AcaoForm>
          </CardContent>
        </Card>

        <Card id="origem">
          <CardHeader>
            <CardTitle>
              Ponto de saída{" "}
              <Dica>
                Digite sua cidade ou, melhor, o endereço com número, e escolha na lista. É daqui que o mapa calcula a
                sua rota até a estalagem.
              </Dica>
            </CardTitle>
            <CardDescription>
              De onde o núcleo parte para as aventuras: a cidade ou o endereço exato (rua e número), para a rota sair do
              lugar certo. Só você vê esse ponto; o grupo vê apenas a sua cidade
              {nucleo?.origin_text ? `. Atual: ${nucleo.origin_text}` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AcaoForm action={salvarOrigem} textoBotao="Salvar ponto de saída">
              <CampoLugar
                id="origem-cidade"
                rotulo="Cidade ou endereço"
                tipo="endereco"
                valorInicial={nucleo?.origin_text}
                obrigatorio
              />
            </AcaoForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Nome do núcleo</CardTitle>
            <CardDescription>Como sua família aparece para o grupo.</CardDescription>
          </CardHeader>
          <CardContent>
            <AcaoForm action={renomearNucleo} textoBotao="Salvar nome">
              <Label htmlFor="nucleo-nome" className="sr-only">
                Nome do núcleo
              </Label>
              <Input id="nucleo-nome" name="nome" defaultValue={nucleo?.name ?? ""} required maxLength={80} />
            </AcaoForm>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
