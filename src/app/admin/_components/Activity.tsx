"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  ArrowUpRight, BadgePercent, Box, CircleCheck, Clock3, Eye, Inbox, Megaphone, MousePointerClick,
  MessagesSquare, RotateCcw, Search, SearchX, Store, type LucideIcon,
} from "lucide-react";
import AdminDataTable, { type AdminColumn } from "./AdminDataTable";
import "./activity.css";

const icons = {
  products: Box, shops: Store, messages: MessagesSquare, subscriptions: BadgePercent,
  promotions: Megaphone, pending: Clock3, active: CircleCheck, views: Eye, clicks: MousePointerClick,
} satisfies Record<string, LucideIcon>;

type Metric = { label: string; value: number; icon: keyof typeof icons };
type Cell = string | number | null;
type TableEntry = { group: string; row: Record<string, Cell> };
type CardEntry = { group: string; search: string; content: ReactNode; id: string };
type Props = {
  title: string;
  description: string;
  metrics: Metric[];
  empty: { title: string; description: string };
  beforeList?: ReactNode;
  shortcut?: { href: string; label: string };
  filterLabel: string;
  searchLabel: string;
} & (
  | { columns: AdminColumn[]; entries: TableEntry[] }
  | { columns?: never; entries: CardEntry[] }
);

function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
}

export default function Activity(props: Props) {
  const { title, description, metrics, entries, empty, shortcut, searchLabel, filterLabel } = props;
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const term = fold(query.trim());
  const groups = [...new Set(entries.map((entry) => entry.group))].sort((a, b) => a.localeCompare(b, "fr"));
  const matches = (entry: CardEntry | TableEntry) =>
    (!group || group === entry.group) &&
    (!term || fold("row" in entry ? Object.values(entry.row).join(" ") : entry.search).includes(term));
  const count = entries.filter(matches).length;
  const EmptyIcon = entries.length ? SearchX : Inbox;

  return (
    <section className="activity-view">
      <header>
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {shortcut && (
          <Link href={shortcut.href} prefetch={false}>{shortcut.label}<ArrowUpRight size={16} /></Link>
        )}
      </header>
      <dl className="activity-stats">
        {metrics.map(({ label, value, icon }) => {
          const Icon = icons[icon];
          return (
            <div key={label}>
              <dt><Icon size={19} aria-hidden />{label}</dt>
              <dd>{value.toLocaleString("fr-FR")}</dd>
            </div>
          );
        })}
      </dl>
      {props.beforeList}
      {entries.length > 0 && (
        <div className="activity-filters" role="search" aria-label={title}>
          <label>
            <Search size={17} aria-hidden />
            <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={query}
              onChange={(event) => setQuery(event.target.value)} />
          </label>
          <select aria-label={filterLabel} value={group} onChange={(event) => setGroup(event.target.value)}>
            <option value="">{filterLabel}</option>
            {groups.map((g) => <option value={g} key={g}>{g}</option>)}
          </select>
          <span role="status">{count} résultat{count > 1 ? "s" : ""}</span>
          {(query || group) && (
            <button type="button" onClick={() => { setQuery(""); setGroup(""); }}>
              <RotateCcw size={15} /> Réinitialiser
            </button>
          )}
        </div>
      )}
      {!count ? (
        <div className="activity-empty">
          <EmptyIcon size={26} aria-hidden />
          <h2>{entries.length ? "Aucun résultat" : empty.title}</h2>
          <p>{entries.length ? "Essaie une autre recherche ou réinitialise les filtres." : empty.description}</p>
        </div>
      ) : props.columns ? (
        <AdminDataTable columns={props.columns} rows={props.entries.filter(matches).map(({ row }) => row)} />
      ) : (
        <div className="activity-cards">
          {props.entries.filter(matches).map(({ id, content }) => <article key={id}>{content}</article>)}
        </div>
      )}
    </section>
  );
}
