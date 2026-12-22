"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** QR code em SVG (mesma biblioteca do Pix), sempre escuro no claro para a câmera ler de longe. */
export function Qr({ texto, className, rotulo }: { texto: string; className?: string; rotulo: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let vivo = true;
    QRCode.toString(texto, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1d1611", light: "#fff8e7" } })
      .then((s) => vivo && setSvg(s))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [texto]);
  return <div role="img" aria-label={rotulo} className={className} dangerouslySetInnerHTML={{ __html: svg }} />;
}
