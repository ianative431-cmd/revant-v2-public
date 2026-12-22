// Older WebViews don't expose the Navigation API. Mark entries we saw created in
// this document instead of trusting history.length, which also counts other sites.
type BrowserNavigation = {
  currentEntry: NavigationHistoryEntry | null;
  entries(): NavigationHistoryEntry[];
};
const navigation = () => (window as Window & { navigation?: BrowserNavigation }).navigation;
const allowed = (path: string) =>
  !/^\/(admin|super-admin|revant-maitre|revant-gestion|api|auth|connexion|inscription|mot-de-passe-oublie|reinitialiser-mot-de-passe|commande\/confirmation)(?:[/-]|$)/.test(
    path,
  );

let last: { path: string; depth: number; back: boolean } | undefined;
let pending: "replace" | "back" | undefined;
let unlock: number | undefined;

export function recordPage(path: string) {
  const fallback = pending === "replace";
  pending = undefined;
  window.clearTimeout(unlock);
  if (navigation()) return;
  const { history } = window;
  // The history length includes the forward branch after Back. Save the actual
  // depth on each entry, so opening a different page from there still counts.
  const stored = history.state?.revantPage;
  if (stored && stored.path === path) {
    last = stored;
    return;
  }
  const pushed = last && last.path !== path && !fallback && history.length > last.depth;
  const entry = {
    path,
    depth: pushed ? history.length : (last?.depth ?? history.length),
    back: pushed && last ? allowed(last.path) : Boolean(last?.back),
  };
  history.replaceState({ ...history.state, revantPage: entry }, "");
  last = entry;
}

function hasPreviousPage() {
  const nav = navigation();
  if (!nav) return window.history.state?.revantPage?.back === true;
  const index = nav.currentEntry?.index ?? -1;
  if (index <= 0) return false;
  const previous = nav.entries()[index - 1];
  if (!previous?.sameDocument || !previous.url) return false;
  const url = new URL(previous.url);
  return (
    url.origin === location.origin &&
    allowed(url.pathname) &&
    (url.pathname !== location.pathname || url.search !== location.search)
  );
}

export function pageBack(replace: () => void) {
  // A second tap while the route is changing must not pop two entries.
  if (pending) return;
  pending = hasPreviousPage() ? "back" : "replace";
  unlock = window.setTimeout(() => {
    pending = undefined;
  }, 1200);
  if (pending === "back") window.history.back();
  else replace();
}
