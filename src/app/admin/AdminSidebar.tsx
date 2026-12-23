"use client";
import { visiblePage as canSee } from "@/content/admin/workspace";
import { useEffect, useRef, useState } from "react";
import Link from "./CoreNavLink";
import { usePathname } from "next/navigation";
import {
  Orbit,
  BadgeCheck,
  LayoutDashboard,
  ChartNoAxesCombined,
  Users,
  UsersRound,
  Store,
  Package,
  ShoppingCart,
  Wallet,
  ShieldCheck,
  Settings,
  LogOut,
  Truck,
  CreditCard,
  ReceiptText,
  Banknote,
  FolderTree,
  Scale,
  Headset,
  UserCheck,
  Megaphone,
  Gift,
  MessageCircle,
  BadgePercent,
  Bell,
  Home,
  Image,
  Smartphone,
  UserPlus,
  PanelsTopLeft,
  Search,
  X,
  LayoutGrid,
  ChevronRight,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_NAV_GROUPS } from "@/content/admin/nav";
import { signOutSuperAdminAction } from "@/app/admin-connexion/actions";
import SignOutForm from "@/components/native/SignOutForm";

type SuperAdminLink = { label: string; href: string; icon: LucideIcon };
const SUPER_ADMIN_GROUPS: Array<{ label: string; priority?: boolean; items: SuperAdminLink[] }> = [
  {
    label: "Pilotage",
    items: [
      { label: "Vue d'ensemble", href: "/admin", icon: LayoutDashboard },
      { label: "Analyses", href: "/admin/analytics", icon: ChartNoAxesCombined },
      { label: "Annuaire", href: "/admin/utilisateur-vendeur", icon: Users },
      { label: "Équipe", href: "/admin/equipe", icon: UsersRound },
    ],
  },
  {
    label: "Opérations",
    priority: true,
    items: [
      { label: "Commandes", href: "/admin/commandes", icon: ShoppingCart },
      { label: "Finance", href: "/admin/finance", icon: Wallet },
      { label: "Paiements", href: "/admin/paiements", icon: CreditCard },
      { label: "Reçus & factures", href: "/admin/documents-financiers", icon: ReceiptText },
      { label: "Retraits", href: "/admin/retraits", icon: Banknote },
    ],
  },
  {
    label: "Marketplace & contrôle",
    items: [
      { label: "Boutiques", href: "/admin/boutiques", icon: Store },
      { label: "Certification", href: "/admin/certification", icon: BadgeCheck },
      { label: "Produits", href: "/admin/produits", icon: Package },
      { label: "Catégories", href: "/admin/categories", icon: FolderTree },
      { label: "Livraisons", href: "/admin/livraisons", icon: Truck },
      { label: "Litiges", href: "/admin/litiges", icon: Scale },
      { label: "Vérification KYC", href: "/admin/kyc", icon: UserCheck },
      { label: "Support", href: "/admin/support", icon: Headset },
      { label: "Avis & signalements", href: "/admin/avis", icon: MessageCircle },
      { label: "Signalements", href: "/admin/signalements", icon: ShieldCheck },
      { label: "Acheteurs", href: "/admin/utilisateurs", icon: Users },
      { label: "Vendeurs", href: "/admin/vendeurs", icon: Store },
    ],
  },
  {
    label: "Espaces spécialisés",
    items: [
      { label: "Nexus · Studio marketing", href: "/admin/nexus", icon: Orbit },
      { label: "Maison Revant", href: "/admin/maison", icon: Home },
      { label: "Fournisseurs", href: "/admin/fournisseurs", icon: Package },
      { label: "Images des catégories", href: "/admin/categories/images", icon: Image },
      { label: "Appareils & sessions", href: "/admin/securite/appareils", icon: Smartphone },
    ],
  },
  {
    label: "Croissance & communication",
    items: [
      { label: "Notifications", href: "/admin/notifications", icon: Bell },
      { label: "Promotions", href: "/admin/promotions", icon: Megaphone },
      { label: "Parrainages", href: "/admin/parrainages", icon: Gift },
      { label: "Abonnements", href: "/admin/abonnements", icon: BadgePercent },
      { label: "WhatsApp Business", href: "/admin/whatsapp", icon: MessageCircle },
      { label: "Messages", href: "/admin/messages", icon: MessageCircle },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Sécurité", href: "/admin/securite", icon: ShieldCheck },
      { label: "Demandes de suppression", href: "/admin/demandes-suppression", icon: UserCheck },
      { label: "Configuration", href: "/admin/parametres", icon: Settings },
    ],
  },
];

const ICONS: Record<string, LucideIcon> = {
  "/admin": LayoutDashboard,
  "/admin/analytics": ChartNoAxesCombined,
  "/admin/utilisateurs": Users,
  "/admin/vendeurs": Store,
  "/admin/boutiques": Store,
  "/admin/categories": FolderTree,
  "/admin/produits": Package,
  "/admin/commandes": ShoppingCart,
  "/admin/finance": Wallet,
  "/admin/securite": ShieldCheck,
  "/admin/parametres": Settings,
  "/compte/notifications": Bell,
  "/admin/promotions": Megaphone,
  "/admin/notifications": Bell,
  "/admin/livraisons": Truck,
  "/admin/support": Headset,
  "/admin/litiges": Scale,
  "/admin/kyc": UserCheck,
  "/admin/avis": MessageCircle,
  "/admin/mon-equipe": UserPlus,
  "/admin/paiements": CreditCard,
  "/admin/documents-financiers": ReceiptText,
  "/admin/retraits": Banknote,
  "/admin/abonnements": BadgePercent,
  "/admin/messages": MessageCircle,
  "/admin/whatsapp": MessageCircle,
  "/admin/parrainages": Gift,
  "/admin/demandes-suppression": UserCheck,
};
type Props = {
  adminRole: string;
  adminPermissions: string[];
  adminAccessIdentity: boolean;
  profiles: string[];
};
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const shortNames: Record<string, string> = {
  "/admin": "Accueil",
  "/admin/analytics": "Analyses",
  "/admin/equipe": "Équipe",
  "/admin/mon-equipe": "Équipe",
  "/admin/finance": "Finance",
  "/compte/notifications": "Alertes",
};

export default function AdminSidebar({ adminRole, adminPermissions, adminAccessIdentity, profiles }: Props) {
  const pathname = usePathname();
  const owner = adminRole === "super_admin";
  const groups = owner
    ? SUPER_ADMIN_GROUPS
    : [
        ...ADMIN_NAV_GROUPS.map((group) => ({
          label: group.label,
          items: group.items
            .filter(
              (item) =>
                item.ready && canSee(item, adminRole, adminPermissions, adminAccessIdentity, profiles),
            )
            .map((item) => ({ ...item, icon: ICONS[item.href] ?? PanelsTopLeft })),
        })).filter((group) => group.items.length),
        { label: "Préférences", items: [{ label: "Apparence", href: "/admin/apparence", icon: Settings2 }] },
      ];
  const pages = groups.flatMap((g) => g.items);
  const current =
    pages.find((p) => p.href === pathname) ??
    pages.find((p) => p.href !== "/admin" && pathname.startsWith(p.href + "/"));
  const dock = [
    "/admin",
    "/admin/analytics",
    owner ? "/admin/equipe" : "/admin/mon-equipe",
    "/admin/finance",
    "/compte/notifications",
  ]
    .flatMap((href) => pages.filter((page) => page.href === href))
    .slice(0, 3);
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = rail.current;
    const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !item) return;
    const top = item.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (top < 0 || top + item.clientHeight > nav.clientHeight) nav.scrollTop += top - nav.clientHeight / 3;
  }, [pathname]);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const term = fold(search);
  const matches = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        fold(item.label + " " + group.label + " " + item.href.slice(7)).includes(term),
      ),
    }))
    .filter((g) => g.items.length);
  function openPages() {
    setSearch("");
    dialog.current?.showModal();
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else {
          openPages();
          field.current?.focus();
        }
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const links = (list: typeof groups, inDialog = false) =>
    list.map((group) => (
      <section key={group.label}>
        <h2>{group.label}</h2>
        {group.items.map(({ label, href, icon: Icon }) => (
          <Link
            key={href}
            title={owner && !inDialog ? label : undefined}
            href={href}
            aria-current={current?.href === href ? "page" : undefined}
            onNavigate={() => {
              if (inDialog) dialog.current?.close();
            }}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {inDialog && <ChevronRight size={15} />}
          </Link>
        ))}
      </section>
    ));
  const signOut = (
    <SignOutForm action={signOutSuperAdminAction} className="rv-exit">
      <LogOut size={17} />
      Se déconnecter
    </SignOutForm>
  );
  return (
    <>
      <aside className="rv-rail">
        <Link href="/admin" className="rv-wordmark">
          <span aria-hidden="true">R</span>
          <strong>
            Revant<small>{owner ? "Super Admin" : "Administration"}</small>
          </strong>
        </Link>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+k Meta+k"
          onClick={openPages}
          className="rv-switch"
        >
          <Search size={16} /> Toutes les pages <kbd>⌘ K</kbd>
        </button>
        <nav
          ref={rail}
          aria-label={owner ? "Navigation Super Admin" : "Navigation administrateur"}
          className="rv-sections"
        >
          {links(groups)}
        </nav>
        {signOut}
      </aside>
      <nav className="rv-dock" aria-label="Accès mobile">
        {dock.map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href} aria-current={current?.href === href ? "page" : undefined}>
            {!owner && href === "/admin" ? <Home size={20} /> : <Icon size={20} />}
            <span>{shortNames[href] ?? label}</span>
          </Link>
        ))}
        <button
          type="button"
          aria-label="Toutes les pages"
          aria-haspopup="dialog"
          onClick={openPages}
          data-selected={!dock.some((i) => i.href === current?.href)}
        >
          <LayoutGrid size={20} />
          <span>Menu</span>
        </button>
      </nav>
      <dialog
        className="rv-browser"
        aria-labelledby="rv-pages-title"
        ref={dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <header>
            <h2 id="rv-pages-title">Toutes les pages</h2>
            <button type="button" aria-label="Fermer" onClick={() => dialog.current?.close()}>
              <X size={20} />
            </button>
          </header>
          <label>
            <Search size={18} />
            <input
              ref={field}
              type="text"
              inputMode="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                dialog.current?.querySelector("nav")?.scrollTo(0, 0);
              }}
              aria-label="Chercher une page"
              placeholder="Chercher une page…"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing)
                  dialog.current?.querySelector<HTMLAnchorElement>("nav a")?.click();
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  dialog.current?.querySelector<HTMLAnchorElement>("nav a")?.focus();
                }
              }}
            />
          </label>
          <nav aria-label="Pages disponibles" className="rv-sections">
            {links(matches, true)}
            {!matches.length && <p role="status">Aucune page trouvée. Essaie un autre mot.</p>}
          </nav>
          {signOut}
        </div>
      </dialog>
    </>
  );
}

// Keep the breadcrumb in the same route catalogue as the sidebar.
export function OwnerTrail() {
  const path = usePathname();
  if (path === "/admin" || path.startsWith("/admin/contact/")) return null;
  const item = SUPER_ADMIN_GROUPS.flatMap((g) => g.items)
    .sort((a, b) => b.href.length - a.href.length)
    .find((page) => path === page.href || (page.href !== "/admin" && path.startsWith(page.href + "/")));
  const group = SUPER_ADMIN_GROUPS.find((g) => item && g.items.includes(item));
  const Icon = item?.icon ?? UsersRound;
  return (
    <nav aria-label="Fil d’Ariane" className="rv-trail">
      <Link href="/admin">Revant</Link>
      <ChevronRight size={14} />
      <span>{group?.label ?? "Équipe"}</span>
      <ChevronRight size={14} />
      <span>
        <Icon size={15} />
        {item?.label ?? "Membres"}
      </span>
    </nav>
  );
}
