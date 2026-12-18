import { parseRegion, readRegionCookie, regionalPrices, cachedRates, floatingCurrency } from "./region.js";
import { translator } from "./translations.js";
import { updateLibrary } from "./library.js";

const content = document.querySelector("#content");
const reconnect = document.querySelector("#reconnect");
const state = document.querySelector("#state");
const notice = document.querySelector("#notice");
const cartKey = "revant-cart";
const favoriteKey = "revant-favorites";
const products = new Map();
const covers = new Map();
const region = parseRegion(readRegionCookie(document.cookie));
const t = translator(region.language);
const rates = cachedRates();
const { money, original, estimate } = regionalPrices(region, rates);
document.documentElement.lang = region.language;
document.title = "Revant · " + t("Hors ligne");
document.querySelector("nav").setAttribute("aria-label", t("Navigation hors ligne"));
for (const tab of document.querySelectorAll("nav a")) {
  const label = t(tab.getAttribute("aria-label"));
  tab.setAttribute("aria-label", label);
  tab.querySelector("span").textContent = label;
}
const normalize = (text) =>
  text
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const detailsPath = (id) => "/produit/" + encodeURIComponent(id);
const currencyNote = t("Prix et disponibilité à confirmer en ligne.") +
  (floatingCurrency(region.currency) ? " " + (rates ? t("Taux du") + " " + rates.date : t("Taux indisponible. Les prix d’origine restent affichés.")) : "");
let noticeTimer;

function notify(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  noticeTimer = setTimeout(() => {
    notice.textContent = "";
  }, 3600);
}

function read(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(data)) return data;
  } catch {
    /* Storage unavailable. */
  }
  return null;
}

function edit(key, change) {
  const current = read(key);
  if (!current) return notify(t("Stockage indisponible. Tes données sont conservées."));
  const updated = change(current);
  if (!updated) return;
  try {
    localStorage.setItem(key, JSON.stringify(updated));
    return true;
  } catch {
    notify(t("Espace insuffisant pour enregistrer cette modification."));
  }
}

// Catalogue strings and values read from this device are always inserted as text.
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function button(label, action, className, title) {
  const node = element("button", className, label);
  node.type = "button";
  if (title) node.setAttribute("aria-label", title);
  node.onclick = action;
  return node;
}
function link(href, label, className) {
  const node = element("a", className, label);
  node.href = href;
  return node;
}
function photo(id) {
  const source = covers.get(id);
  if (!source) return element("span", "fallback", "R");
  const image = element("img");
  image.src = source;
  image.alt = "";
  return image;
}
function heart(id, saved) {
  const node = button(
    "",
    () => {
      if (
        edit(favoriteKey, (ids) =>
          ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id].slice(-200),
        )
      ) {
        saved = read(favoriteKey)?.includes(id);
        if (location.pathname === "/favoris") render();
        else update();
      }
    },
    "heart",
  );
  function update() {
    node.setAttribute("aria-pressed", String(saved));
    node.setAttribute("aria-label", saved ? t("Retirer des favoris") : t("Ajouter aux favoris"));
    node.textContent = saved ? "♥" : "♡";
  }
  update();
  return node;
}

function card(item, saved) {
  const article = element(t("article"), "card");
  const open = link(detailsPath(item.id), "");
  open.append(photo(item.id));
  if (item.category) open.append(element("span", "category", t(item.category)));
  const caption = element("div", "caption");
  const stars = Math.max(0, Math.min(5, Math.round(item.rating || 0)));
  const rating = "★".repeat(stars) + "☆".repeat(5 - stars);
  caption.append(
    element("small", "rating", rating + " · " + (item.count || 0) + " " + t("avis")),
    element("b", "", item.name),
    element("strong", "", money(item.price, item.currency)),
  );
  open.append(caption);
  article.append(open, heart(item.id, saved));
  return article;
}

function catalogue(onlyFavorites) {
  const search = element("input");
  search.type = "search";
  search.placeholder = t("Rechercher un article");
  search.setAttribute("aria-label", search.placeholder);
  search.maxLength = 120;
  search.value = new URLSearchParams(location.search).get("q") || "";
  const grid = element("div", "grid");
  function filter() {
    const ids = new Set(read(favoriteKey) || []);
    const rows = [...products.values()].filter((item) => !onlyFavorites || ids.has(item.id));
    const query = normalize(search.value.trim());
    grid.replaceChildren();
    for (const item of rows) {
      if (normalize(item.name + " " + (item.category || "")).includes(query))
        grid.append(card(item, ids.has(item.id)));
    }
    if (!grid.childElementCount) {
      const text = rows.length
        ? t("Aucun résultat dans ces articles.")
        : onlyFavorites
          ? t("Aucun favori disponible hors ligne.")
          : t("Ouvre le catalogue avec Internet pour conserver des articles ici.");
      grid.append(element("p", "empty", text));
    }
  }
  search.oninput = filter;
  filter();
  content.append(
    element("h1", "", onlyFavorites ? t("Mes favoris") : t("Mes articles hors ligne")),
    search,
    grid,
    element("p", "muted", currencyNote),
  );
}

function product(item) {
  content.append(link("/", "← Catalogue", "back"));
  if (!item) {
    content.append(
      element("h1", "", t("Article non enregistré")),
      element("p", "muted", t("Retrouve cette fiche dès le retour d’Internet.")),
    );
    return;
  }
  const cover = element("div", "cover");
  cover.append(photo(item.id), heart(item.id, read(favoriteKey)?.includes(item.id) || false));
  const heading = element("div", "product-heading");
  heading.append(element("h1", "", item.name), element("strong", "price", money(item.price, item.currency)));
  content.append(cover, heading);
  const sizes = Object.entries(item.sizes || {});
  let variant = null;
  const limit = () =>
    Math.min(99, item.stock, sizes.length ? (variant === null ? 0 : item.sizes[variant] || 0) : item.stock);
  const add = button(
    t("Ajouter au panier"),
    () => {
      const max = limit();
      if (max < 1) return;
      const success = edit(cartKey, (lines) => {
        const index = lines.findIndex(
          (line) => line?.id === item.id && (line.variantLabel || null) === variant,
        );
        const quantity = index === -1 ? 1 : (Number(lines[index].quantity) || 1) + 1;
        if (quantity > max) return notify(t("Quantité maximale enregistrée atteinte."));
        const entry = {
          id: item.id,
          name: item.name,
          currency: item.currency,
          price: item.price,
          image: item.image,
          shopId: item.shopId,
          variantLabel: variant,
          quantity,
          limit: max,
        };
        if (index === -1) lines.push(entry);
        else lines[index] = { ...lines[index], ...entry };
        return lines;
      });
      if (success) notify(t("Ajouté au panier sur cet appareil."));
    },
    "action",
  );
  if (sizes.length) {
    const choices = element("div", "sizes");
    for (const [size, available] of sizes) {
      const choice = button(size, () => {
        variant = size;
        for (const other of choices.children) other.setAttribute("aria-pressed", String(choice === other));
        add.disabled = !limit();
      });
      choice.disabled = !(available > 0);
      choice.setAttribute("aria-pressed", "false");
      choices.append(choice);
    }
    content.append(element("h2", "", t("Choisir une taille")), choices);
  }
  add.disabled = !limit();
  if (!item.stock) add.textContent = t("Épuisé");
  content.append(element("p", "muted", currencyNote), add);
  if (item.description) content.append(element("p", "description", item.description));
}

function cart() {
  content.append(element("h1", "", t("Mon panier")));
  const lines = read(cartKey);
  if (!lines) return content.append(element("p", "empty", t("Lecture du panier impossible.")));
  if (!lines.length)
    return content.append(
      element("p", "empty", t("Ton panier est vide.")),
      link("/", t("Voir les articles"), "action"),
    );
  const totals = new Map();
  for (const item of lines) {
    if (
      !item ||
      typeof item.name !== "string" ||
      !Number.isFinite(item.price) ||
      typeof item.currency !== "string"
    )
      continue;
    const quantity = Math.min(99, Math.max(1, Number(item.quantity) || 1));
    const adjust = (delta) => {
      const ok = edit(cartKey, (current) => {
        const index = current.findIndex(
          (line) => line?.id === item.id && (line.variantLabel || null) === (item.variantLabel || null),
        );
        if (index < 0) return;
        if (delta === 0) current.splice(index, 1);
        else {
          const next = (Number(current[index].quantity) || 1) + delta;
          if (next < 1 || (delta > 0 && next > Math.min(99, current[index].limit ?? 99))) return;
          current[index].quantity = next;
        }
        return current;
      });
      if (ok) render();
    };
    const row = element(t("article"), "line");
    const info = element("div", "info");
    info.append(
      link(detailsPath(item.id), item.name),
      element("small", "muted", item.variantLabel || ""),
      element("strong", "", money(item.price, item.currency)),
    );
    const controls = element("div", "controls");
    const minus = button("−", () => adjust(-1), "", t("Diminuer la quantité de ") + item.name);
    const plus = button("+", () => adjust(1), "", t("Augmenter la quantité de ") + item.name);
    minus.disabled = quantity <= 1;
    plus.disabled = quantity >= Math.min(99, item.limit ?? 99);
    controls.append(
      minus,
      element("span", "", quantity),
      plus,
      button(t("Retirer"), () => adjust(0), "remove", t("Retirer ") + item.name),
    );
    info.append(controls);
    row.append(photo(item.id), info);
    content.append(row);
    totals.set(item.currency, (totals.get(item.currency) || 0) + item.price * quantity);
  }
  content.append(element("h2", "", t("Sous-total hors livraison")));
  for (const [currency, amount] of totals) {
    content.append(element("strong", "price", money(amount, currency)));
    if (estimate(amount, currency)) content.append(element("small", "muted", original(amount, currency)));
  }
  content.append(
    element(
      "p",
      "muted",
      t("Ton panier est enregistré sur cet appareil. Reconnecte-toi pour vérifier les prix, le stock et passer commande."),
    ),
  );
  content.append(button(t("Revenir au panier en ligne"), retry, "action"));
}

function render() {
  content.replaceChildren();
  const path = location.pathname;
  const active = path === "/panier" || path === "/favoris" ? path : "/";
  for (const tab of document.querySelectorAll("nav a")) {
    if (tab.pathname === active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  if (path.startsWith("/produit/")) product(products.get(path.split("/")[2]));
  else if (path === "/panier") cart();
  else catalogue(path === "/favoris");
}

function connectivity() {
  state.textContent = navigator.onLine
    ? t("Version locale · Vérifie ta connexion")
    : t("Hors ligne · Articles sur cet appareil");
  reconnect.textContent = navigator.onLine ? t("Revenir en ligne") : t("Réessayer");
}
async function retry() {
  if (reconnect.disabled) return;
  reconnect.disabled = true;
  try {
    const res = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout?.(6000) });
    if (!res.ok || typeof (await res.json()).version !== "string") throw new Error();
    location.replace(location.pathname.startsWith("/offline/") ? "/" : location.href);
  } catch {
    notify(t("Connexion indisponible. Ton panier reste sur cet appareil."));
    reconnect.disabled = false;
  }
}
function route() {
  render();
  window.scrollTo(0, 0);
}
document.addEventListener("click", (event) => {
  const a = event.target.closest("a");
  if (
    !a ||
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    a.origin !== location.origin
  )
    return;
  event.preventDefault();
  history.pushState(null, "", a.href);
  route();
});
window.addEventListener("popstate", route);
window.addEventListener("storage", (event) => {
  if ([cartKey, favoriteKey].includes(event.key)) render();
});
window.addEventListener("offline", connectivity);
window.addEventListener("online", connectivity);
reconnect.onclick = retry;
connectivity();
const cookie = (key) =>
  document.cookie
    .split("; ")
    .find((pair) => pair.startsWith(key + "="))
    ?.split("=")[1];
document.documentElement.dataset.theme = cookie("revant-display-mode") || "system";
document.documentElement.dataset.palette = cookie("revant-palette") || "lime";
try {
  const rows = await updateLibrary();
  for (const item of rows) {
    products.set(item.id, item);
    if (item.photo instanceof Blob) covers.set(item.id, URL.createObjectURL(item.photo));
  }
} catch {
  notify(t("Catalogue indisponible. Ton panier reste accessible."));
}
render();
