import { imageUrl } from "@/lib/sanity/image";
import type { PdpPanel } from "@/lib/pdp-extras-rules";

export function GadgetPdpPanels({ panels }: { panels: PdpPanel[] }) {
  if (!panels.length) return null;
  return (
    <div className="mt-6 grid gap-4 md:grid-cols-2">
      {panels.map((p, i) => (
        <figure key={i} className={`overflow-hidden rounded-[1.75rem] p-4 text-center ${i % 2 ? "bg-white text-[#111]" : "bg-[#111] text-white"}`}>
          <figcaption className="pb-4 pt-2">
            {p.heading ? <p className="text-3xl font-bold leading-tight">{p.heading}</p> : null}
            {p.line ? <p className="mt-2 text-sm opacity-75">{p.line}</p> : null}
          </figcaption>
          <img src={imageUrl(p.image, { w: 900 })} alt={p.heading} loading="lazy" decoding="async" className="aspect-square w-full rounded-2xl object-cover" />
        </figure>
      ))}
    </div>
  );
}
