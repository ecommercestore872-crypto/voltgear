"use client";

import { StorefrontLink as Link } from "@/components/navigation/storefront-link";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

import {
  type GadgetProductBanner,
  bannerImageSrc,
  bannerImageSrcSet,
} from "@/lib/gadget-product-banners";

const INTERVAL_MS = 7000;
const FADE_MS = 600;

/** Headlines longer than this shrink so they still fit on one line. */
const FULL_SIZE_HEADLINE_CHARS = 16;

function headlineScale(headline: [string, string]): number {
  const longest = Math.max(headline[0].length, headline[1].length);
  return Math.min(1, FULL_SIZE_HEADLINE_CHARS / Math.max(1, longest));
}

export function GadgetProductBanners({
  banners,
  notes,
}: {
  banners: GadgetProductBanner[];
  notes: string[];
}) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  // Only the first picture competes for bandwidth. After page load the next one is
  // fetched, so a visitor downloads only the slides they are about to see.
  const [pageLoaded, setPageLoaded] = useState(false);
  const [seen, setSeen] = useState<number[]>([0]);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduceMotion(mq.matches);
    const onChange = () => setReduceMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (document.readyState === "complete") {
      setPageLoaded(true);
      return;
    }
    const onLoad = () => setPageLoaded(true);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState !== "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!pageLoaded) return;
    const upcoming = (index + 1) % banners.length;
    setSeen((list) => [...new Set([...list, index, upcoming])]);
  }, [pageLoaded, index, banners.length]);

  const paused = hovered || focused || hidden || reduceMotion;

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % banners.length),
      INTERVAL_MS,
    );
    return () => window.clearInterval(id);
  }, [paused, banners.length]);

  const prev = () => setIndex((i) => (i - 1 + banners.length) % banners.length);
  const next = () => setIndex((i) => (i + 1) % banners.length);

  return (
    <section
      className="login-hero-pull relative px-2 pb-4 pt-2 sm:px-5 sm:pb-7 sm:pt-5 lg:px-5 lg:pt-2"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          prev();
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          next();
        }
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
        touchStartX.current = null;
      }}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured products"
    >
      <div className="gadget-hero-shell relative mx-auto max-w-[120rem] overflow-hidden rounded-[1.5rem] sm:rounded-[1.75rem]">
        <div className="relative h-[max(640px,148vw)] w-full sm:h-[560px] lg:h-[min(84svh,720px)] lg:min-h-[600px]">
          {banners.map((b, i) => {
            const active = i === index;
            return (
              <div
                key={b.id}
                className="absolute inset-0 text-white"
                style={{
                  background: b.background,
                  opacity: active ? 1 : 0,
                  transition: reduceMotion
                    ? "none"
                    : `opacity ${FADE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                  zIndex: active ? 1 : 0,
                  pointerEvents: active ? "auto" : "none",
                }}
                aria-hidden={!active}
              >
                {seen.includes(i) || i === index ? (
                  <picture>
                    <source
                      media="(max-width: 639px)"
                      srcSet={bannerImageSrcSet(b.image, "mobile")}
                      sizes="100vw"
                    />
                    {/* next/image cannot switch to a different crop on phones */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={bannerImageSrc(b.image, "desktop", 1280)}
                      srcSet={bannerImageSrcSet(b.image, "desktop")}
                      sizes="(min-width: 1024px) 100vw, 1000px"
                      alt={b.imageAlt}
                      fetchPriority={i === 0 ? "high" : "low"}
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover sm:max-md:object-[62%_50%] md:max-lg:object-[76%_50%]"
                    />
                  </picture>
                ) : null}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-black/65 to-transparent sm:hidden"
                  aria-hidden
                />

                <div className="absolute inset-x-4 top-[34px] text-center sm:inset-x-auto sm:left-[84px] sm:top-[44%] sm:w-[46%] sm:-translate-y-1/2 sm:text-left lg:top-[54%] lg:w-1/2 xl:left-[6.5%]">
                  <p
                    className="text-[13px] font-bold sm:text-[15px]"
                    style={{ color: b.accent }}
                  >
                    {b.eyebrow}
                  </p>
                  <h2
                    className="mt-2.5 text-[calc(clamp(1.9rem,10.4vw,2.9rem)*var(--fit))] font-extrabold leading-none tracking-[-0.045em] text-white sm:mt-4 sm:whitespace-nowrap sm:text-[calc(clamp(2.3rem,5.9vw,2.85rem)*var(--fit))] lg:text-[calc(clamp(3.25rem,5.9vw,6.25rem)*var(--fit))]"
                    style={{ "--fit": headlineScale(b.headline) } as CSSProperties}
                  >
                    <span className="block">{b.headline[0]} </span>
                    <span className="block" style={{ color: b.accent }}>
                      {b.headline[1]}
                    </span>
                  </h2>
                  <p className="mx-auto mt-3 max-w-[19em] text-balance text-[15px] font-medium leading-[1.45] text-white/90 sm:mx-0 sm:mt-5 sm:max-w-[17em] sm:text-base lg:max-w-[30em] lg:text-[clamp(1rem,1.35vw,1.3rem)]">
                    {b.subtitle}
                  </p>
                  <Link
                    href={b.href}
                    tabIndex={active ? 0 : -1}
                    className="mt-4 inline-flex min-h-12 items-center gap-2.5 rounded-full px-6 text-[15px] font-extrabold text-[#101010] transition-[filter] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:mt-7 sm:min-h-[54px] sm:px-7 sm:text-base"
                    style={{ backgroundColor: b.accent }}
                  >
                    {b.ctaLabel}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>

                {notes.length > 0 ? (
                  <ul className="absolute inset-x-0 bottom-[46px] flex justify-center divide-x divide-white/35 text-[13px] font-semibold text-white/90 sm:inset-x-auto sm:bottom-[58px] sm:left-[84px] sm:text-sm lg:bottom-[34px] xl:left-[6.5%]">
                    {notes.map((note) => (
                      <li
                        key={note}
                        className="px-3.5 first:pl-0 last:pr-0 sm:px-6"
                      >
                        {note}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}

          <button
            type="button"
            onClick={prev}
            aria-label="Previous slide"
            className="absolute left-3 top-[42%] z-[10] hidden h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[var(--g-forest)] shadow-sm transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:flex"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Next slide"
            className="absolute right-3 top-[42%] z-[10] hidden h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[var(--g-forest)] shadow-sm transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:flex"
          >
            <ChevronRight className="h-6 w-6" />
          </button>

          <div
            className="absolute inset-x-0 bottom-1 z-[6] flex items-center justify-center sm:bottom-3"
            aria-label="Choose featured product"
          >
            {banners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => setIndex(i)}
                className="flex h-11 w-6 items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    i === index ? "w-7 bg-white" : "w-2 bg-white/55"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
