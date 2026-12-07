"use client";

import { ImagePlus, RotateCcw } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { AcaoForm } from "@/components/acao-form";
import { CENA_DA_FASE, CenaQuest } from "@/components/cena-quest";
import type { Fase } from "@/lib/aventura";
import type { EstadoAcao } from "@/lib/erros";
import { BUCKET_FUNDOS, tamanhoDoFundo } from "@/lib/fundo-aventura";
import { createClient } from "@/lib/supabase/client";

/** Reduz a imagem (maior lado até 1600 px) e converte para WebP; fica por volta de 150 a 400 KB. */
async function prepararFundo(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  const { largura, altura } = tamanhoDoFundo(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  for (const qualidade of [0.82, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", qualidade));
    if (!blob || blob.type !== "image/webp") throw new Error("webp");
    if (blob.size <= 2 * 1024 * 1024) return blob;
  }
  throw new Error("grande");
}

type Props = {
  eventoId: string;
  fase: Fase;
  inicial: { caminho: string | null; url: string | null };
  /** Foto da fase (se houver) para a prévia quando não há fundo próprio. */
  fotoDaFase: string | null;
  acao: (estado: EstadoAcao, dados: FormData) => Promise<EstadoAcao>;
};

/** Escolha do fundo da carta da aventura, com prévia: imagem própria ou a arte da fase. */
export function EditorFundo({ eventoId, fase, inicial, fotoDaFase, acao }: Props) {
  const [caminho, setCaminho] = useState(inicial.caminho ?? "");
  const [url, setUrl] = useState(inicial.url);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const supabase = useMemo(() => createClient(), []);

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    setEnviando(true);
    try {
      const blob = await prepararFundo(arquivo);
      const novo = `${eventoId}/${crypto.randomUUID()}.webp`;
      const { error } = await supabase.storage
        .from(BUCKET_FUNDOS)
        .upload(novo, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      setCaminho(novo);
      setUrl(URL.createObjectURL(blob));
    } catch {
      setErro("Não foi possível usar essa imagem. Tente uma foto JPG ou PNG.");
    } finally {
      setEnviando(false);
      if (arquivoRef.current) arquivoRef.current.value = "";
    }
  }

  return (
    <AcaoForm action={acao} textoBotao="Salvar fundo">
      <input type="hidden" name="id" value={eventoId} />
      <input type="hidden" name="fundo" value={caminho} />

      <div className="carta-ilustracao !m-0 h-40 sm:h-48" aria-label="Prévia do fundo da carta" role="img">
        <span className="absolute inset-0 block">
          <CenaQuest cena={CENA_DA_FASE[fase]} idBase={`fundo-${eventoId}`} foto={caminho ? url : fotoDaFase} />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={arquivoRef}
          id={`fundo-${eventoId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => escolher(e.target.files?.[0])}
        />
        <label
          htmlFor={`fundo-${eventoId}`}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-field px-3 py-2 text-sm hover:border-gold focus-within:ring-2 focus-within:ring-gold"
        >
          <ImagePlus className="size-4" aria-hidden />
          {enviando ? "Enviando…" : caminho ? "Trocar imagem" : "Enviar imagem"}
        </label>
        {caminho && (
          <button
            type="button"
            onClick={() => setCaminho("")}
            className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-sm text-muted-foreground hover:text-alert"
          >
            <RotateCcw className="size-4" aria-hidden /> Voltar para a arte da fase
          </button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        A imagem aparece na carta da aventura e no topo da página dela, cortada para caber. Prefira fotos deitadas
        (paisagem). Só membros aprovados veem. Depois de escolher, toque em Salvar fundo.
      </p>
      {erro && (
        <p role="alert" className="text-sm text-alert">
          {erro}
        </p>
      )}
    </AcaoForm>
  );
}
