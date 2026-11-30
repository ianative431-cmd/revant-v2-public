import {redirect} from "next/navigation";
import Link from "next/link";
import {getCurrentUserRole,hasPermission,requirePermission} from "@/server/auth/roles";
import {getAdminUserDirectory} from "@/server/admin/user-directory";
import {getAllShopsForAdmin} from "@/server/admin/shops-admin";
import {getShopTypeLabel} from "@/content/shops/shop-type-labels";
export default async function AdminVendeursPage(){
 if(await getCurrentUserRole()==="super_admin")redirect("/admin/utilisateur-vendeur?type=seller");
 await requirePermission("users.view");await requirePermission("shops.view");const [users,shops,canView]=await Promise.all([getAdminUserDirectory(),getAllShopsForAdmin(),hasPermission("users.manage")]);const byOwner=new Map(shops.map(s=>[s.owner_id,s]));const sellers=users.filter(u=>u.role==="seller"||byOwner.has(u.id));
 return <div><h1 className="mb-1 text-xl font-bold">Vendeurs</h1><p className="mb-6 text-sm text-black/60">{sellers.length} vendeur(s) — comptes ayant le rôle vendeur ou possédant une boutique.</p><div className="flex flex-col gap-3">{sellers.map(u=>{const shop=byOwner.get(u.id);return <div key={u.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4"><div className="min-w-0"><p className="truncate text-sm font-medium">{canView?u.email??u.phone??u.id:"Coordonnées protégées"}</p>{shop?<p className="mt-0.5 text-xs text-black/50">{shop.name} · {getShopTypeLabel(shop)} · {shop.status==="suspended"?"Suspendue":"Active"}</p>:<p className="mt-0.5 text-xs text-black/40">Aucune boutique créée</p>}</div>{shop&&<Link href={"/shop/"+shop.slug} className="shrink-0 rounded-full border border-black px-3 py-1.5 text-xs">Voir</Link>}</div>})}</div></div>;
}
