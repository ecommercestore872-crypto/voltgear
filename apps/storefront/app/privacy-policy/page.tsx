import type { Metadata } from "next";
import Link from "next/link";

import {
  GadgetArticleShell,
  GadgetCmsSections,
  cmsCover,
  loadCmsPage,
} from "@/components/gadget/gadget-article-shell";
import { withoutOldStoreName } from "@/lib/brand";
import { loadStorefrontSettings } from "@/lib/db/storefront-shell";
import { normalizeSettings } from "@/lib/site-config";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const page = await loadCmsPage("privacy-policy");
  return {
    title: withoutOldStoreName(page?.seo?.title || page?.title) || "Privacy Policy",
    description:
      page?.seo?.description ||
      page?.excerpt ||
      "How Buy n Try collects, uses, and shares information, including visit and advertising measurement.",
    alternates: { canonical: "/privacy-policy" },
  };
}

export default async function PrivacyPolicyPage() {
  const page = await loadCmsPage("privacy-policy");
  const settings = await loadStorefrontSettings().catch(() => null);
  const brand = normalizeSettings(settings).storeName;
  const email = normalizeSettings(settings).supportEmail;
  const address = settings?.address?.trim();

  return (
    <GadgetArticleShell
      eyebrow="Legal"
      title={page?.title || "Privacy policy"}
      description={
        page?.excerpt ||
        `How ${brand} handles orders, support messages, cookies, and advertising on buyntryy.com.`
      }
      coverUrl={cmsCover(page)}
      backHref="/contact"
      backLabel="Contact us"
    >
      {page?.sections?.length ? (
        <GadgetCmsSections page={page} />
      ) : (
        <div>
          <h2>Who we are</h2>
          <p>
            This policy applies to {brand} at buyntryy.com, an online shop for
            consumer electronics accessories sold in Pakistan with cash on
            delivery. It is written for shoppers and visitors, not for children.
            This site is not directed at children under 13.
          </p>
          {address ? <p>Business correspondence address: {address}.</p> : null}

          <h2>What we collect</h2>
          <p>
            When you place an order or message us, we collect the details you
            provide: name, phone, email, delivery address, city, and order
            contents. We also store cart and checkout session data so your
            basket is not lost while you shop.
          </p>
          <p>
            If you subscribe to restock or newsletter updates, we keep the email
            you typed and a record of your consent. You can ask us to unsubscribe
            it at any time; we retain a minimal suppression record so it is not
            accidentally added to future marketing exports again.
          </p>

          <h2>How we use information</h2>
          <p>
            We use this information to confirm and dispatch Cash on Delivery
            orders, send order email, handle warranty and return requests,
            answer support, and keep the storefront working. We do not sell your
            personal information.
          </p>

          <h2>Who we share with</h2>
          <p>
            Couriers receive the name, phone, and address needed to deliver a
            parcel. Payment is typically collected in cash at the door. Hosting,
            email, and analytics providers process data only to run this shop.
            We share data when the law requires it.
          </p>

          <h2>First-party cookies</h2>
          <p>
            Essential cookies remember your cart and checkout progress and are
            required for the shop to function. Measurement tools (Microsoft
            Clarity, Meta and TikTok) are always on for every visitor and
            cannot be switched off in the shop, including by a Global Privacy
            Control or Do Not Track signal. They measure which pages are used,
            which ads lead to visits and orders, and help us fix broken flows.
            See our <Link href="/cookies">cookie policy</Link>.
          </p>

          <h2>Your choices</h2>
          <p>
            Ask us to correct or delete account or order-contact details via the{" "}
            <Link href="/contact">contact page</Link>
            {email ? <> or {email}</> : null}. We keep order records as needed
            for warranties, disputes, and tax/accounting duties.
          </p>
        </div>
      )}
    </GadgetArticleShell>
  );
}
