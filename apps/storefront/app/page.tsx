import type { Metadata } from "next";

import { GadgetHomePage } from "@/components/gadget/gadget-home-page";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import { storeAlternatesLanguages } from "@/lib/seo-rules";
import type { SiteSettings } from "@/lib/types";
import { resolveHomeSeo } from "@/lib/home-seo";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  let settings: SiteSettings | null = null;
  try {
    settings = await loadStorefrontSettings();
  } catch {
    settings = null;
  }
  const { title, description } = resolveHomeSeo(settings?.seo);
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
