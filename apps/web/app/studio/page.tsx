import { notFound } from "next/navigation";
import { getTemplate } from "@fishbelly/core";
import { Studio } from "@/components/Studio";

// Standalone experience: /studio is the MOTH keyring, /studio?product=vase_001 the prompt-to-3D vase.
export default async function StudioPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const template = getTemplate(product ?? "moth_keyring_001");
  if (!template) notFound();
  const studio = <Studio templateId={template.id} productName={template.name} />;
  if (template.making === "assembled") return <main>{studio}</main>;
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="mb-6 text-center text-sm font-medium uppercase tracking-[0.3em] text-neutral-500">Fishbelly</h1>
      {studio}
    </main>
  );
}
