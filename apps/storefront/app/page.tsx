import type { Metadata } from "next";

import { GadgetHomePage } from "@/components/gadget/gadget-home-page";
import { DELIVERY_TIME_TEXT } from "@/lib/site-config";
import { storeAlternatesLanguages } from "@/lib/seo-rules";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  // Fixed in code on purpose: the admin home SEO fields held a generic description.
  const title = "Buy n Try | Earbuds, Smartwatches & Power Banks in Pakistan";
  const description = `Shop wireless earbuds, smartwatches, power banks and chargers in Pakistan. Cash on delivery, delivery in ${DELIVERY_TIME_TEXT}.`;
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: "/",
      languages: storeAlternatesLanguages("/").languages,
    },
    openGraph: {
      title,
      description,
      type: "website",
      url: "https://buyntryy.com/",
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HomePage() {
  return <GadgetHomePage />;
}
