import type { Metadata } from "next";

import { GadgetHomePage } from "@/components/gadget/gadget-home-page";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import { storeAlternatesLanguages } from "@/lib/seo-rules";
import type { SiteSettings } from "@/lib/types";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  let settings: SiteSettings | null = null;
  try {
    settings = await loadStorefrontSettings();
  } catch {
    settings = null;
  }
  const title =
    settings?.seo?.title ||
    "Buy n Try: Earbuds, Power Banks & Smartwatches in Pakistan";
  const description =
    settings?.seo?.description ||
    "Shop wireless earbuds, power banks, smartwatches and phone accessories at Buy n Try. Prices in PKR, cash on delivery across Pakistan.";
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
