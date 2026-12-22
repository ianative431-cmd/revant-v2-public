"use client";

import {
  createContext,
  startTransition,
  useContext,
  useRef,
  useLayoutEffect,
  useOptimistic,
  type ComponentProps,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { pageBack } from "./pageBack";
import { useDismissProduct } from "@/components/products/ProductTransition";
import CartPage from "@/components/cart/CartPage";
import SettingsViews, { localSettings, type InitialTheme } from "./SettingsViews";
import SettingsPanel from "./SettingsPanel";

type Tabs = {
  localOnly: boolean;
  selected: string;
  navigate: (href: string) => void;
  back: (href: string) => void;
};
const TabContext = createContext<Tabs | null>(null);
export const useTabs = () => useContext(TabContext);
const local = (path: string) => path === "/panier" || path === "/parametres" || localSettings.has(path);

// Public, device-local panels stay mounted when the navigation commits so a quick
// edit, undo, focus or search is never reset by a slower server response.
export default function LocalTabs({ children, mode, palette }: InitialTheme & { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const dismiss = useDismissProduct();
  const scroll = useRef<{ href: string; top: number } | null>(null);
  const [selected, select] = useOptimistic(pathname);
  useLayoutEffect(() => {
    if (selected !== pathname || !scroll.current) return;
    if (scroll.current.href === pathname) window.scrollTo({ top: scroll.current.top, behavior: "instant" });
    scroll.current = null;
  }, [pathname, selected]);
  function navigate(href: string) {
    if (selected === href && local(href) && !dismiss) {
      if (selected === pathname) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    // All local routes share the same server navigation. Changing the panel
    // never needs to invalidate that tree or wait for another session request.
    if (local(pathname) && local(href) && pathname === selected && !dismiss) {
      window.history.pushState(null, "", href);
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const instant = local(href) && href !== pathname;
    scroll.current = instant ? { href, top: 0 } : null;
    startTransition(() => {
      dismiss?.();
      select(href);
      router.push(href, { scroll: !instant });
    });
  }
  function back(fallback: string) {
    if (selected !== pathname && local(selected)) {
      // Cancel a preview before its route has committed. There's no entry to pop yet.
      scroll.current = null;
      startTransition(() => {
        select(pathname);
        router.replace(location.pathname + location.search + location.hash, { scroll: false });
      });
      return;
    }
    pageBack(() => {
      if (local(pathname) && local(fallback)) {
        window.history.replaceState(null, "", fallback);
        window.scrollTo({ top: 0, behavior: "instant" });
      } else {
        router.replace(fallback);
      }
    });
  }
  const visible = local(selected) ? selected : pathname;
  const preview = visible !== pathname;
  return (
    <TabContext.Provider
      value={{
        localOnly: local(pathname) && selected === pathname && !dismiss,
        selected: dismiss ? "" : selected,
        navigate,
        back,
      }}
    >
      {local(visible) && (
        <div
          key={visible}
          className="local-tab"
          onScroll={(event) => {
            if (preview && scroll.current) scroll.current.top = event.currentTarget.scrollTop;
          }}
          data-tab-preview={preview || undefined}
        >
          {visible === "/panier" ? (
            <CartPage />
          ) : visible === "/parametres" ? (
            <SettingsPanel />
          ) : (
            <SettingsViews path={visible} mode={mode} palette={palette} />
          )}
        </div>
      )}
      {children}
    </TabContext.Provider>
  );
}

export function LocalTabLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  const tabs = useTabs();
  return (
    <Link
      {...props}
      href={href}
      data-local-panel={(tabs?.localOnly && local(href)) || undefined}
      onNavigate={(e) => {
        if (!tabs || !local(href)) return;
        e.preventDefault();
        tabs.navigate(href);
      }}
    />
  );
}

// The href also works on a direct visit, before hydration and in a new tab.
export function BackLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  const tabs = useTabs();
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      replace
      data-local-panel={(tabs?.localOnly && local(href)) || undefined}
      onNavigate={(event) => {
        if (!tabs) return;
        event.preventDefault();
        tabs.back(href);
      }}
    />
  );
}
