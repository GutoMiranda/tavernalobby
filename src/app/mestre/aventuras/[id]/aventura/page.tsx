import { Flag, ImageIcon } from "lucide-react";
import type { Metadata } from "next";

import { AcaoForm } from "@/components/acao-form";
import { CamposAventura } from "@/components/aventura/campos-aventura";
import { EditorFundo } from "@/components/aventura/editor-fundo";
import { PontosEncontro } from "@/components/aventura/form-ponto-encontro";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { editarAventura, excluirAventura, salvarFundoAventura } from "@/app/aventuras/actions";
import { Input } from "@/components/ui/input";
import { exigirPermissao } from "@/lib/auth";
import { FASE_INFO, FASES } from "@/lib/aventura";
import { carregarAventura, urlsDosFundos } from "@/lib/aventura-dados";
import { fotoDaFase } from "@/lib/cenas";

export const metadata: Metadata = { title: "Aventura" };

export default async function SalaoAventuraDadosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, permissoes, pessoa } = await exigirPermissao("aventura", "ver");
  const dados = await carregarAventura(supabase, id);
  const { evento } = dados;
  const edita = permissoes.aventura.editar;
  const urlFundo = evento.cover_path
    ? ((await urlsDosFundos(supabase, [evento.cover_path])).get(evento.cover_path) ?? null)
    : null;

  return (
    <div className="grade-taverna grade-2">
      <Card>
        <CardHeader>
          <CardTitle>Dados da aventura</CardTitle>
          <CardDescription>
            {edita
              ? "Nome, descrição, região, prazos e fase. As datas e a estalagem se editam nas abas Datas e Estalagens."
              : "Você pode ver, mas não alterar."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!edita ? (
            <p className="text-muted-foreground">
              {evento.name}
              {evento.region ? ` · ${evento.region}` : ""} · fase {FASE_INFO[evento.phase].nome}
            </p>
          ) : (
            <AcaoForm action={editarAventura} textoBotao="Salvar">
              <input type="hidden" name="id" value={id} />
              <div className="flex flex-col gap-4">
                <CamposAventura evento={evento} />
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="fase">Fase</Label>
                  <select
                    id="fase"
                    name="fase"
                    defaultValue={evento.phase}
                    className="h-10 rounded-md border border-input bg-field px-3 text-base md:text-sm"
                  >
                    {FASES.map((f) => (
                      <option key={f} value={f}>
                        {FASE_INFO[f].nome}
                      </option>
                    ))}
                  </select>
                  <p className="text-sm text-muted-foreground">
                    A fase muda sozinha ao fechar a data e ao escolher a estalagem. Use aqui só para corrigir ou
                    cancelar.
                  </p>
                </div>
              </div>
            </AcaoForm>
          )}
        </CardContent>
      </Card>

      {edita && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ImageIcon className="size-5 text-gold" aria-hidden /> Fundo da carta (imagem)
            </CardTitle>
            <CardDescription>
              Sem imagem própria, a carta usa a arte da fase. Envie uma foto para trocar, ou volte para a arte quando
              quiser.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EditorFundo
              eventoId={id}
              fase={evento.phase}
              inicial={{ caminho: evento.cover_path, url: urlFundo }}
              fotoDaFase={fotoDaFase(evento.phase)}
              acao={salvarFundoAventura}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Flag className="size-5 text-bottle" aria-hidden /> Ponto de encontro
          </CardTitle>
          <CardDescription>
            Onde a party se reúne antes de seguir para a estalagem; pode haver vários. Aparecem na aba Mapa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PontosEncontro
            eventoId={id}
            pontos={dados.pontos}
            pessoaId={pessoa.id}
            podeEditarTodos={permissoes.aventura.editar}
            podeExcluirTodos={permissoes.aventura.excluir}
          />
        </CardContent>
      </Card>

      {permissoes.aventura.excluir && (
        <Card moldura="prata">
          <CardHeader>
            <CardTitle className="text-alert">Excluir aventura</CardTitle>
            <CardDescription>
              Apaga a aventura inteira: datas, estalagens, votos, presença, custos e armazém. Não dá para desfazer. Se o
              baú já recebeu dinheiro, a exclusão é bloqueada (dinheiro não se apaga): use a fase “Aventura cancelada”.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AcaoForm
              action={excluirAventura}
              textoBotao="Excluir para sempre"
              variante="destructive"
              textoEnviando="Excluindo…"
            >
              <input type="hidden" name="id" value={id} />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="confirmacao">
                  Para confirmar, digite o nome: <strong>{evento.name}</strong>
                </Label>
                <Input id="confirmacao" name="confirmacao" required autoComplete="off" maxLength={120} />
              </div>
            </AcaoForm>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
