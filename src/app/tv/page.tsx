import type { Metadata } from "next";

import { PalcoTv } from "@/components/karaoke/palco-tv";

import "./tv.css";

export const metadata: Metadata = { title: "Karaokê na TV" };

/** Palco do karaokê: aberto no navegador da TV, sem login (um membro libera pelo celular). */
export default function TvPage() {
  return <PalcoTv />;
}
