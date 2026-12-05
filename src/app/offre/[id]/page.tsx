import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProductById } from "@/server/products/products";
import { safeProductImageUrl } from "@/lib/product-image";

export const dynamic = "force-dynamic";
export default async function OfferPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const product=await getProductById(await createSupabaseServerClient(),id);
  if(!product||product.status!=="active"||product.stock_quantity<=0)notFound();
  const image=safeProductImageUrl(product.images[0]);
  return <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:py-16 text-brand-text">
    <Link href="/" className="text-sm font-semibold text-brand-accent">Découvrir Revant</Link>
    <div className="mt-8 grid gap-8 md:grid-cols-2 md:items-center">
      {image?<div className="relative aspect-square overflow-hidden rounded-[26px] bg-brand-surface"><Image src={image} alt={product.name} fill sizes="(max-width:768px) 90vw, 45vw" className="object-contain" /></div>:<div className="grid aspect-square place-items-center rounded-[26px] bg-brand-surface text-brand-muted">Image indisponible</div>}
      <section className="space-y-5">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-accent">Sélection Revant</p>
        <h1 className="text-3xl font-black tracking-tight sm:text-5xl">{product.name}</h1>
        <p className="text-2xl font-extrabold">{product.base_price.toLocaleString("fr-FR")} {product.currency}</p>
        {product.description&&<p className="whitespace-pre-wrap text-sm leading-relaxed text-brand-muted">{product.description}</p>}
        <Link href={"/produit/"+product.id} className="flex min-h-12 items-center justify-center rounded-full bg-brand-accent px-6 py-3 font-bold text-white">Voir le produit et commander</Link>
        <p className="text-xs text-brand-muted">Prix, variantes et disponibilité vérifiés lors de la commande.</p>
      </section>
    </div>
  </main>;
}
