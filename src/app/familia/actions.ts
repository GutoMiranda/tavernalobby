"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { exigirMembro, getSessao } from "@/lib/auth";
import { type EstadoAcao, mensagemErro } from "@/lib/erros";
import { membroComMesmoNome } from "@/lib/familia";
import { caminhoDeFotoValido, lerPersonagem } from "@/lib/personagem";

function texto(dados: FormData, campo: string, max = 80) {
  return String(dados.get(campo) ?? "")
    .trim()
    .slice(0, max);
}

export async function adicionarDependente(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirMembro();
  const nome = texto(dados, "nome");
  if (!nome) return { erro: "Informe o nome." };
  // Não duplicar quem já tem cadastro: para essas pessoas, o caminho é "Chamar quem já tem cadastro".
  const { data: membros } = await supabase
    .from("people")
    .select("name, household_id, user_id")
    .not("user_id", "is", null)
    .returns<{ name: string; household_id: string; user_id: string | null }[]>();
  const jaExiste = membroComMesmoNome(nome, membros ?? [], pessoa.household_id);
  if (jaExiste) {
    return {
      erro: `${jaExiste.name} já tem cadastro na Taverna. Use "Chamar quem já tem cadastro" para não criar a pessoa duas vezes.`,
    };
  }

  const { error } = await supabase.from("people").insert({
    household_id: pessoa.household_id,
    name: nome,
    relationship: texto(dados, "parentesco", 40) || null,
    is_child: dados.get("crianca") === "on",
  });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/familia");
  return { ok: `${nome} entrou para a família.` };
}

export async function editarPessoa(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const id = texto(dados, "id", 40);
  const nome = texto(dados, "nome");
  if (!nome) return { erro: "Informe o nome." };

  const alteracoes: Record<string, unknown> = {
    name: nome,
    relationship: texto(dados, "parentesco", 40) || null,
  };
  // Só dependentes (sem login) podem ser marcados como criança.
  if (dados.has("pode_ser_crianca")) alteracoes.is_child = dados.get("crianca") === "on";

  const { error, count } = await supabase.from("people").update(alteracoes, { count: "exact" }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Você não tem permissão para fazer isso." };
  revalidatePath("/familia");
  return { ok: "Salvo." };
}

export async function removerDependente(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const id = texto(dados, "id", 40);
  const { error, count } = await supabase.from("people").delete({ count: "exact" }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };
  if (!count) return { erro: "Só dá para remover dependentes do seu núcleo." };
  revalidatePath("/familia");
  return { ok: "Removido." };
}

export async function renomearNucleo(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirMembro();
  const nome = texto(dados, "nome");
  if (!nome) return { erro: "Informe o nome do núcleo." };
  const { error } = await supabase.from("households").update({ name: nome }).eq("id", pessoa.household_id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/familia");
  return { ok: "Nome do núcleo salvo." };
}

export async function gerarConviteDependente(_: EstadoAcao, dados: FormData): Promise<EstadoAcao & { link?: string }> {
  const { supabase } = await exigirMembro();
  const id = texto(dados, "id", 40);
  const { data: token, error } = await supabase.rpc("create_claim_invite", { p_person_id: id });
  if (error) return { erro: mensagemErro(error) };
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return { ok: "Convite criado. Vale por 14 dias.", link: `${base}/familia/aceitar/${token}` };
}

export async function aceitarConvite(token: string): Promise<EstadoAcao> {
  const sessao = await getSessao();
  if (!sessao) redirect(`/entrar?depois=/familia/aceitar/${token}`);
  const { error } = await sessao.supabase.rpc("claim_dependent_profile", { p_token: token });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/", "layout");
  redirect("/");
}

export async function salvarOrigem(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa } = await exigirMembro();
  const textoOrigem = texto(dados, "lugar_texto", 300);
  if (!textoOrigem) return { erro: "Informe a cidade ou o endereço de saída." };
  const latTexto = String(dados.get("lugar_lat") ?? "");
  const lngTexto = String(dados.get("lugar_lng") ?? "");
  const lat = Number(latTexto);
  const lng = Number(lngTexto);
  const temCoordenadas = latTexto !== "" && lngTexto !== "" && Number.isFinite(lat) && Number.isFinite(lng);
  const { error } = await supabase
    .from("households")
    .update({
      origin_text: textoOrigem,
      origin_lat: temCoordenadas ? lat : null,
      origin_lng: temCoordenadas ? lng : null,
      origin_place_id: texto(dados, "lugar_id", 300) || null,
    })
    .eq("id", pessoa.household_id);
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/", "layout");
  return { ok: "Ponto de saída salvo." };
}

/** Salva o personagem (avatar, cor e epíteto) de uma pessoa do próprio núcleo. */
export async function salvarPersonagem(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase, pessoa, user } = await exigirMembro();
  const id = texto(dados, "pessoa", 40) || pessoa.id;
  const lido = lerPersonagem({
    avatar: texto(dados, "avatar", 20),
    cor: texto(dados, "cor", 20),
    epiteto: String(dados.get("epiteto") ?? ""),
    sexo: texto(dados, "sexo", 2),
  });
  if ("erro" in lido) return { erro: lido.erro };
  const { data: alvo } = await supabase
    .from("people")
    .select("avatar_path")
    .eq("id", id)
    .maybeSingle<{ avatar_path: string | null }>();
  const foto = caminhoDeFotoValido(texto(dados, "foto", 120), user.id, alvo?.avatar_path ?? null);
  if (foto === false) return { erro: "Foto inválida. Envie de novo." };
  const { data, error } = await supabase
    .from("people")
    .update({
      avatar: lido.avatar,
      avatar_color: lido.cor,
      epithet: lido.epiteto,
      gender: lido.sexo,
      avatar_path: foto,
    })
    .eq("id", id)
    .eq("household_id", pessoa.household_id)
    .select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Você só muda o personagem de quem é da sua família." };
  revalidatePath("/", "layout");
  return { ok: "Personagem salvo. A taverna já te reconhece!" };
}

/** Primeiro acesso (ou depois): como o grupo te chama e o nome da sua família. Vale também aguardando aprovação. */
export async function salvarMeusNomes(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const sessao = await getSessao();
  if (!sessao?.pessoa) return { erro: "Entre de novo para continuar." };
  const { error } = await sessao.supabase.rpc("set_my_names", {
    p_nome: texto(dados, "nome"),
    p_nucleo: texto(dados, "nucleo"),
  });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/", "layout");
  return { ok: "Pronto! É assim que o grupo vai te ver." };
}

export async function pedirVinculo(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const para = texto(dados, "pessoa", 40);
  if (!para) return { erro: "Escolha quem você quer chamar." };
  const parentesco = texto(dados, "parentesco", 40);
  const { error } = await supabase.rpc("pedir_vinculo_familia", { p_para: para, p_parentesco: parentesco || null });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/familia");
  return { ok: "Pedido enviado. Quando a pessoa aceitar, ela aparece aqui na sua família." };
}

export async function responderVinculo(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const id = texto(dados, "id", 40);
  const aceitar = dados.get("resposta") === "aceitar";
  const { error } = await supabase.rpc("responder_vinculo_familia", { p_pedido: id, p_aceitar: aceitar });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/", "layout");
  return { ok: aceitar ? "Pronto! Agora vocês são da mesma família." : "Pedido recusado." };
}

export async function cancelarVinculo(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const { supabase } = await exigirMembro();
  const { error } = await supabase.rpc("cancelar_vinculo_familia", { p_pedido: texto(dados, "id", 40) });
  if (error) return { erro: mensagemErro(error) };
  revalidatePath("/familia");
  return { ok: "Pedido cancelado." };
}
