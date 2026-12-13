import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";

import { ContentBlocks } from "@/components/sections/content-blocks";
import { fetchSitemapPages } from "@/lib/db/store";
import { fetchLivePageBySlugCached } from "@/lib/db/store-content-store";
import { imageUrl } from "@/lib/sanity/image";
import { cmsStaticParamsOrFail } from "./static-params";
import type { Page } from "@/lib/types";

export const revalidate = 300;

export async function generateStaticParams() {
  return cmsStaticParamsOrFail(Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL), fetchSitemapPages);
}

/**
 * Only pages that existed at deploy time are served here (see generateStaticParams). Any other
 * address is a real HTTP 404. It used to be rendered on demand, and the uncached Supabase read
 * made Next.js fail with HTTP 500 for every unknown address (for example /abc123).
 * A page published later shows up after the next deploy. A failed page list at build time fails
 * the build instead of shipping a site where every CMS page is a 404.
 */
export const dynamicParams = false;

/** Supabase reads are no-store; inside this prerendered route they must use the cached lookup. */
async function loadCmsPage(slug: string): Promise<Page | null> {
  try {
    return await fetchLivePageBySlugCached(slug);
  } catch {
    return null;
  }
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const page = await loadCmsPage(params.slug);
  if (!page) return { robots: { index: false, follow: false } };
  if (page.pageType === "blog") {
    return {
      alternates: { canonical: `/blog/${page.slug}` },
      robots: { index: false, follow: true },
    };
  }
  return {
    title: page.seo?.title || page.title,
    description: page.seo?.description || page.excerpt,
    alternates: { canonical: `/${page.slug}` },
    openGraph: {
      title: page.seo?.title || page.title,
      description: page.seo?.description || page.excerpt,
      type: "website",
      images: page.coverImage ? [imageUrl(page.coverImage, { w: 800 })] : [],
    },
  };
}

export default async function StaticPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  const page = await loadCmsPage(params.slug);

  if (!page) notFound();
  if (page.pageType === "blog") redirect(`/blog/${page.slug}`);

  return (
    <article className="container mx-auto px-4 py-12 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <h1 className="mt-3 text-4xl font-bold tracking-tight">{page.title}</h1>

        {page.excerpt && (
          <p className="mt-4 text-lg text-muted-foreground">{page.excerpt}</p>
        )}

        {page.coverImage && (
          <div className="relative my-8 aspect-[16/9] w-full overflow-hidden rounded-xl border">
            <Image
              src={imageUrl(page.coverImage, { w: 1200 })}
              alt={page.title}
              fill
              sizes="(max-width: 768px) 100vw, 768px"
              className="object-cover"
            />
          </div>
        )}

        {page.sections && page.sections.length > 0 ? (
          <ContentBlocks blocks={page.sections} />
        ) : (
          <p className="mt-8 rounded-lg border border-dashed p-8 text-center text-muted-foreground">
            This page is empty. Add content blocks in Admin.
          </p>
        )}
      </div>
    </article>
  );
}
