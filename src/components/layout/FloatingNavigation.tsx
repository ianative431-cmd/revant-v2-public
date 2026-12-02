"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, Menu, Search, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import PhotoActionMenu from "./PhotoActionMenu";

const iconProps = { size: 20, strokeWidth: 1.8, "aria-hidden": true as const };
const quickLinks = [
  { href: "/compte/notifications", label: "Notifications" },
  { href: "/parametres", label: "Paramètres" },
  { href: "/compte/commandes", label: "Livraison" },
  { href: "/compte/commandes", label: "Mes commandes" },
  { href: "/boutiques/creer", label: "Vendre sur Revant" },
  { href: "/legal", label: "Centre juridique" },
];

export default function FloatingNavigation({
  hideSearch = false,
  allowAdd = false,
  userId = null,
  initialUnreadCount = 0,
}: {
  hideSearch?: boolean;
  allowAdd?: boolean;
  userId?: string | null;
  initialUnreadCount?: number;
}) {
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const [searchOpen, setSearchOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    try {
      const supabase = createSupabaseBrowserClient();
      const channel = supabase
        .channel("revant-header-notifications-" + userId)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: "user_id=eq." + userId,
        }, async () => {
          const { count } = await supabase.from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userId)
            .is("read_at", null);
          if (active && count !== null) setUnreadCount(count);
        })
        .subscribe();
      return () => {
        active = false;
        void supabase.removeChannel(channel);
      };
    } catch {
      return () => { active = false; };
    }
  }, [userId]);

  if (isHomePage) {
    return (
      <header className="relative z-[70] px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-1" aria-label="En-tête de l’accueil">
        <div className="flex items-center gap-3">
          <details className="pointer-events-auto relative shrink-0">
            <summary aria-label="Ouvrir le menu principal" onClick={() => setSearchOpen(false)} className="flex h-11 w-11 list-none cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#171717] text-white shadow-none backdrop-blur-xl [&::-webkit-details-marker]:hidden">
              <Menu size={22} strokeWidth={1.9} aria-hidden="true" />
            </summary>
            <nav aria-label="Menu principal" className="absolute left-0 top-14 z-[90] w-64 rounded-2xl border border-[#303030] bg-[#151515] p-2 text-sm text-[#F4F1EB] shadow-2xl backdrop-blur-xl">
              <p className="px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[.18em] text-[#B8B8B8]">Menu</p>
              {quickLinks.map((item) => (
                <Link key={item.href + item.label} href={item.href} className="block rounded-xl px-3 py-3 font-medium hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FF914D]">{item.label}</Link>
              ))}
            </nav>
          </details>
          <form action="/" method="get" role="search" className="pointer-events-auto flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-white/10 bg-[#1B1B1D] px-3 text-white shadow-none focus-within:border-[#FF914D]/70 focus-within:ring-2 focus-within:ring-[#FF914D]/20">
            <button type="submit" aria-label="Lancer la recherche" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/90"><Search size={21} aria-hidden="true" /></button>
            <input name="q" aria-label="Rechercher des produits sur Revant" placeholder="Rechercher sur Revant…" className="h-full min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/55" />
            <PhotoActionMenu allowAdd={allowAdd} />
          </form>
          <Link href="/compte/notifications" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lues` : "Notifications"} className="pointer-events-auto relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#171717] text-white shadow-none backdrop-blur-xl">
            <Bell {...iconProps} size={20} />
            {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF914D] px-1 text-[9px] font-bold text-black">{unreadCount > 99 ? "99+" : unreadCount}</span>}
          </Link>
        </div>
      </header>
    );
  }

  return (
    <div
      className="pointer-events-none relative z-[70] h-11 w-full px-3"
      aria-label="Commandes flottantes Revant"
    >
      {isHomePage && (
        <details
          className="pointer-events-auto absolute left-3 group"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 18px)" }}
        >
          <summary
            aria-label="Ouvrir le menu principal"
            onClick={() => setSearchOpen(false)}
            className="flex h-11 w-11 list-none cursor-pointer items-center justify-center rounded-full border border-brand-border bg-brand-surface/95 text-brand-text shadow-lg backdrop-blur-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent [&::-webkit-details-marker]:hidden"
          >
            <Menu {...iconProps} size={22} />
          </summary>
          <nav
            aria-label="Menu principal"
            className="absolute left-0 top-14 z-[71] w-64 rounded-2xl border border-brand-border bg-brand-surface p-2 text-sm text-brand-text shadow-2xl backdrop-blur-xl"
          >
            <p className="px-3 pb-2 pt-3 text-[10px] font-bold uppercase tracking-[.18em] text-brand-muted">
              Explorer Revant
            </p>
            {quickLinks.map((item) => (
              <a
                key={item.href + item.label}
                href={item.href}
                className="block rounded-xl px-3 py-3 font-medium hover:bg-brand-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </details>
      )}


      {userId && !searchOpen && (
        <Link
          href="/compte/notifications"
          aria-label={unreadCount > 0 ? "Notifications, " + unreadCount + " non lues" : "Notifications"}
          title="Notifications"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 18px)" }}
          className="pointer-events-auto absolute right-3 flex h-11 w-11 items-center justify-center rounded-full border border-brand-border bg-brand-surface/95 text-brand-text shadow-lg backdrop-blur-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent"
        >
          <Bell {...iconProps} size={20} />
          {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-accent px-1 text-[9px] font-black text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        </Link>
      )}

      {!hideSearch && (
        <>
          {!searchOpen && (
            <button
              type="button"
              aria-label="Afficher la recherche"
              aria-expanded={false}
              aria-controls="revant-global-search"
              onClick={() => setSearchOpen(true)}
              style={{ top: "calc(env(safe-area-inset-top, 0px) + 18px)" }}
              className={`pointer-events-auto absolute ${userId ? "right-16" : "right-3"} flex h-11 w-11 items-center justify-center rounded-full border border-brand-border bg-brand-surface/95 text-brand-text shadow-lg backdrop-blur-xl transition hover:border-brand-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent`}
            >
              <Search {...iconProps} size={21} />
            </button>
          )}

          {searchOpen && (
            <form
              id="revant-global-search"
              action="/#produits"
              method="get"
              role="search"
              style={{ top: "calc(env(safe-area-inset-top, 0px) + 18px)" }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSearchOpen(false);
              }}
              className={`pointer-events-auto absolute ${isHomePage ? "left-16" : "left-3"} right-3 mx-auto flex h-11 w-auto max-w-[560px] items-center gap-2 rounded-full border border-brand-accent/50 bg-brand-surface/95 px-3 text-brand-text shadow-xl backdrop-blur-xl focus-within:border-brand-accent focus-within:ring-2 focus-within:ring-brand-accent/20`}
            >
              <button
                type="submit"
                aria-label="Lancer la recherche"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-brand-muted transition hover:bg-brand-bg hover:text-brand-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent"
              >
                <Search {...iconProps} size={19} />
              </button>
              <input
                ref={searchInputRef}
                name="q"
                aria-label="Rechercher des produits, boutiques et catégories"
                placeholder="Rechercher…"
                className="h-full min-w-0 flex-1 bg-transparent text-sm text-brand-text outline-none placeholder:text-brand-muted"
              />
              <PhotoActionMenu allowAdd={allowAdd} />
              <button
                type="button"
                aria-label="Fermer la recherche"
                onClick={() => setSearchOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-brand-muted transition hover:bg-brand-bg hover:text-brand-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-accent"
              >
                <X {...iconProps} size={18} />
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
