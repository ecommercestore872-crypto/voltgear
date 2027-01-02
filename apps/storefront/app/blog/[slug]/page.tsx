import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, User } from "lucide-react";

import { GadgetArticleShell } from "@/components/gadget/gadget-article-shell";
import { ContentBlocks } from "@/components/sections/content-blocks";
import { fetchBlogPosts, fetchPageBySlug } from "@/lib/db/store";
import { loadPdpProductBySlug, loadPdpProductDetailsBySlug } from "@/lib/db/product-pdp";
import { publicSiteUrl } from "@/lib/deploy-rules";
import { imageUrl } from "@/lib/sanity/image";
import type { ContentBlock, Page } from "@/lib/types";

import { FALLBACK_BLOG_POSTS } from "@/lib/blog-data";
import { isRetiredTopicBlog, mergeBlogCatalog } from "@/lib/blog-desk-rules";
import { withLiveProductButtons } from "@/lib/blog-product-links";
import {
  sanitizeBlogSections,
} from "@/lib/blog-safety-rules";

export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const posts = await fetchBlogPosts();
    const list = mergeBlogCatalog(posts, FALLBACK_BLOG_POSTS);
    return list.map((post) => ({ slug: post.slug }));
  } catch {
    return FALLBACK_BLOG_POSTS.map((post) => ({ slug: post.slug }));
  }
}

function readingMinutes(blocks: ContentBlock[] | undefined): number {
  if (!blocks?.length) return 0;
  const text = blocks
    .map((b) => {
      if (
        b._type === "paragraph" ||
        b._type === "callout" ||
        b._type === "quote"
      )
        return b.text ?? "";
      if (b._type === "list") return (b.items ?? []).join(" ");
      if (b._type === "heading") return b.text ?? "";
      if (b._type === "faq") {
        return (b.items ?? [])
          .map((item) => `${item.question} ${item.answer}`)
          .join(" ");
      }
      return "";
    })
    .join(" ");
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  let post: Page | null = null;
  try {
    post = await fetchPageBySlug(params.slug, false);
  } catch {
    post = null;
  }
  if (!post) {
    post = FALLBACK_BLOG_POSTS.find((p) => p.slug === params.slug) ?? null;
  }
  if (!post) return {};
  const cover = post.coverImage ? imageUrl(post.coverImage, { w: 1200 }) : null;
  return {
    title: post.seo?.title || post.title,
    description: post.seo?.description || post.excerpt,
    keywords: post.keywords?.length ? post.keywords.join(", ") : undefined,
    alternates: { canonical: `/blog/${post.slug}` },
    ...(isRetiredTopicBlog(post.slug) ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: post.seo?.title || post.title,
      description: post.seo?.description || post.excerpt,
      type: "article",
      publishedTime: post.publishedAt,
      authors: post.author ? [post.author] : undefined,
      images: cover ? [cover] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: post.seo?.title || post.title,
      description: post.seo?.description || post.excerpt,
      images: cover ? [cover] : undefined,
    },
  };
}

export default async function BlogPostPage(
  props: {
    params: Promise<{ slug: string }>;
  }
) {
  const params = await props.params;
  let post: Page | null = null;
  try {
    post = await fetchPageBySlug(params.slug, false);
  } catch {
    post = null;
  }

  if (!post) {
    post = FALLBACK_BLOG_POSTS.find((p) => p.slug === params.slug) ?? null;
  }

  if (!post || post.pageType !== "blog") notFound();

  const blocks = await withLiveProductButtons(
    sanitizeBlogSections(post.sections),
    async (slug) => Boolean(await loadPdpProductBySlug(slug)),
  );
  const sections = await Promise.all(
    blocks.map(async (block) => {
      if (block._type !== "comparison") return block;
      const loaded = await Promise.all(
        (block.productSlugs ?? []).map(async (slug) => {
          const [product, details] = await Promise.all([
            loadPdpProductBySlug(slug).catch(() => null),
            loadPdpProductDetailsBySlug(slug).catch(() => null),
          ]);
          return product ? { ...product, specifications: details?.specifications } : null;
        }),
      );
      return { ...block, products: loaded.filter((p): p is NonNullable<typeof p> => Boolean(p)) };
    }),
  );
  const publishedDate = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "Draft";
  const mins = readingMinutes(sections);
  const siteUrl = publicSiteUrl();
  const cover = post.coverImage ? imageUrl(post.coverImage, { w: 1200 }) : null;
  const faqs = sections
    .filter(
      (block): block is Extract<ContentBlock, { _type: "faq" }> =>
        block._type === "faq",
    )
    .flatMap((block) => block.items ?? [])
    .filter((item) => item.question?.trim() && item.answer?.trim());

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: post.seo?.title || post.title,
        description: post.seo?.description || post.excerpt,
        image: cover || undefined,
        datePublished: post.publishedAt,
        dateModified: post.publishedAt,
        author: { "@type": "Person", name: post.author || "Buy n Try Team" },
        publisher: {
          "@type": "Organization",
          name: "Buy n Try",
          logo: {
            "@type": "ImageObject",
            url: `${siteUrl}/logo.png`,
          },
        },
        mainEntityOfPage: `${siteUrl}/blog/${post.slug}`,
        keywords: post.keywords?.join(", "),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${siteUrl}/blog` },
          { "@type": "ListItem", position: 3, name: post.title, item: `${siteUrl}/blog/${post.slug}` },
        ],
      },
      ...(faqs.length
        ? [
            {
              "@type": "FAQPage",
              mainEntity: faqs.map((item) => ({
                "@type": "Question",
                name: item.question,
                acceptedAnswer: { "@type": "Answer", text: item.answer },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <GadgetArticleShell
        eyebrow="Blog"
        title={post.title}
        description={post.excerpt}
        coverUrl={cover}
        backHref="/blog"
        backLabel="Back to all guides"
      >
        <div className="mb-8 flex flex-wrap items-center gap-3 border-b border-[var(--g-line)] pb-5 text-sm text-[var(--g-taupe)]">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--g-forest)] text-base font-bold text-[var(--g-white)]"
            aria-hidden
          >
            {(post.author || "V")[0].toUpperCase()}
          </span>
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-[var(--g-charcoal)]">
              <User className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only">Author: </span>
              {post.author || "Buy n Try Team"}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                <time dateTime={post.publishedAt}>{publishedDate}</time>
              </span>
              {mins > 0 ? (
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {mins} min read
                </span>
              ) : null}
            </p>
          </div>
          <Link
            href="/"
            className="ml-auto inline-flex min-h-11 items-center text-xs font-semibold text-[var(--g-forest)] hover:underline"
          >
            Shop Buy n Try
          </Link>
        </div>

        {sections.length > 0 ? (
          <ContentBlocks blocks={sections} />
        ) : (
          <p className="rounded-2xl border border-dashed border-[var(--g-line)] bg-[var(--g-white)] p-8 text-center text-[var(--g-taupe)]">
            This post has no content yet.
          </p>
        )}
      </GadgetArticleShell>
    </>
  );
}
