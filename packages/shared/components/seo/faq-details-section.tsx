import { ChevronDown } from "lucide-react";

/**
 * FAQ list with native details/summary: every answer is in the server HTML,
 * so search engines and AI answer engines can read it.
 */
export function FaqDetailsSection({
  heading,
  intro,
  faqs,
}: {
  heading: string;
  intro: string;
  faqs: { question: string; answer: string }[];
}) {
  if (faqs.length === 0) return null;
  return (
    <section className="mx-auto max-w-4xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="text-center mb-12">
        <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          {heading}
        </h2>
        <p className="mt-4 text-lg text-slate-600">{intro}</p>
      </div>
      <div className="w-full space-y-4">
        {faqs.map((faq, i) => (
          <details
            key={i}
            className="group border border-slate-200 [&>summary:hover_h3]:text-primary bg-white px-6 rounded-xl shadow-sm open:ring-2 open:ring-primary/20 transition-all [&_summary::-webkit-details-marker]:hidden"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left">
              <h3 className="text-[17px] font-bold text-slate-800">{faq.question}</h3>
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <div className="pb-6 text-base leading-relaxed text-slate-600">{faq.answer}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
