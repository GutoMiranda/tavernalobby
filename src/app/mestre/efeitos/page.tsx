import type { Metadata } from "next";

import { PainelEfeitos } from "@/components/mestre/painel-efeitos";
import { exigirAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Efeitos" };

export default async function EfeitosPage() {
  await exigirAdmin();
  return <PainelEfeitos />;
}
