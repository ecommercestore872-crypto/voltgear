import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";

import { ContentBlocks } from "@/components/sections/content-blocks";
import { fetchSitemapPages } from "@/lib/db/store";
import { fetchLivePageBySlugCached } from "@/lib/db/store-content-store";
import { imageUrl } from "@/lib/sanity/image";
import { storefrontCmsStaticParams } from "./static-params";

export const revalidate = 300;
export const dynamicParams = false;

export async function generateStaticParams() {
  try {
    const pages = await fetchSitemapPages();
    return storefrontCmsStaticParams(pages);
  } catch {
    return [];
  }
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  // Errors are not caught on purpose: a failed refresh keeps the last good page instead of caching a 404.
  const page = await fetchLivePageBySlugCached(params.slug);
  if (!page) notFound();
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
  const page = await fetchLivePageBySlugCached(params.slug);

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
