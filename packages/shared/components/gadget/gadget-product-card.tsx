import { GadgetArrivalCard } from "@/components/gadget/gadget-arrival-card";
import { toCardProduct } from "@/lib/card-product";
import type { Product } from "@/lib/types";

export function GadgetProductCard({ product }: { product: Product }) {
  return <GadgetArrivalCard product={toCardProduct(product)} isGrid />;
}
