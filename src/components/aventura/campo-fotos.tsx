"use client";

import { ImagePlus, Link2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BUCKET_FOTOS, fotosDoTexto, MAXIMO_FOTOS } from "@/lib/fotos-estalagem";
import { prepararImagemWebp } from "@/lib/imagem-webp";
import { createClient } from "@/lib/supabase/client";

type Props = {
  eventoId: string;
  fotos: string[];
  aoMudar: (fotos: string[]) => void;
};

/**
 * Fotos da estalagem: colar o endereço da imagem (um ou vários) ou enviar fotos do aparelho.
 * Mostra miniaturas com botão de tirar. O formulário recebe a lista no campo "fotos".
 */
export function CampoFotos({ eventoId, fotos, aoMudar }: Props) {
  const [colado, setColado] = useState("");
  const [enviando, setEnviando] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const supabase = useMemo(() => createClient(), []);
  const vagas = MAXIMO_FOTOS - fotos.length;

  function adicionar(novas: string[]) {
    aoMudar(fotosDoTexto([...fotos, ...novas].join("\n")));
  }

  function colar(texto: string) {
    const novas = fotosDoTexto(texto);
    if (novas.length === 0) {
      setErro("Cole o endereço da imagem, começando com https://");
      return;
    }
    setErro(null);
    adicionar(novas);
    setColado("");
  }

  async function enviar(lista: FileList | null) {
    const arquivos = Array.from(lista ?? []).slice(0, vagas);
    if (arquivos.length === 0) return;
    setErro(null);
    setEnviando(arquivos.length);
    const urls: string[] = [];
    let falhas = 0;
    for (const arquivo of arquivos) {
      try {
        const blob = await prepararImagemWebp(arquivo);
        const caminho = `${eventoId}/${crypto.randomUUID()}.webp`;
        const { error } = await supabase.storage
          .from(BUCKET_FOTOS)
          .upload(caminho, blob, { contentType: "image/webp", upsert: false });
        if (error) throw error;
        urls.push(supabase.storage.from(BUCKET_FOTOS).getPublicUrl(caminho).data.publicUrl);
      } catch {
        falhas++;
      } finally {
        setEnviando((n) => n - 1);
      }
    }
    if (urls.length) adicionar(urls);
    if (falhas)
      setErro(`${falhas === 1 ? "Uma foto não foi enviada" : `${falhas} fotos não foram enviadas`}. Tente JPG ou PNG.`);
    if (arquivoRef.current) arquivoRef.current.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="est-fotos-colar">
        Fotos <span className="font-normal text-muted-foreground">(opcional, até {MAXIMO_FOTOS})</span>
      </Label>
      <input type="hidden" name="fotos" value={fotos.join("\n")} />

      {fotos.length > 0 && (
        <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Fotos escolhidas">
          {fotos.map((foto, i) => (
            <li key={foto} className="relative shrink-0">
              {/* Fotos de sites externos ou enviadas pelos membros. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={foto}
                alt={`Foto ${i + 1}`}
                referrerPolicy="no-referrer"
                className="h-20 w-28 rounded-md border border-input object-cover"
              />
              <button
                type="button"
                onClick={() => aoMudar(fotos.filter((f) => f !== foto))}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white hover:bg-alert"
                aria-label={`Tirar foto ${i + 1}`}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {vagas > 0 && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="est-fotos-colar"
              type="url"
              inputMode="url"
              placeholder="Cole o endereço da imagem (https://…)"
              value={colado}
              onChange={(e) => setColado(e.target.value)}
              onPaste={(e) => {
                const texto = e.clipboardData.getData("text");
                if (fotosDoTexto(texto).length) {
                  e.preventDefault();
                  colar(texto);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  colar(colado);
                }
              }}
            />
            <Button type="button" variant="secondary" onClick={() => colar(colado)} disabled={!colado.trim()}>
              <Link2 aria-hidden /> Adicionar
            </Button>
            <input
              ref={arquivoRef}
              id="est-fotos-arquivo"
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => enviar(e.target.files)}
            />
            <label
              htmlFor="est-fotos-arquivo"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-field px-3 py-2 text-sm hover:border-gold focus-within:ring-2 focus-within:ring-gold"
            >
              <ImagePlus className="size-4" aria-hidden />
              {enviando > 0 ? `Enviando ${enviando}…` : "Enviar fotos"}
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Na Booking: abra a galeria do anúncio, clique com o botão direito na foto e escolha &quot;Copiar endereço da
            imagem&quot;; no celular, toque e segure a foto. Cole aqui. Também dá para enviar fotos salvas no aparelho.
          </p>
        </>
      )}
      {erro && (
        <p role="alert" className="text-sm text-alert">
          {erro}
        </p>
      )}
    </div>
  );
}
