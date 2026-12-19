import { Inbox } from "lucide-react";

type Cell = string | number | null;

export type AdminColumn = { key: string; label: string };

export default function AdminDataTable({
  columns,
  rows,
  emptyLabel = "Aucun enregistrement pour le moment.",
}: {
  columns: AdminColumn[];
  rows: Array<Record<string, Cell>>;
  emptyLabel?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="rv-empty">
        <Inbox size={25} aria-hidden="true" />
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="rv-records" tabIndex={0} role="region" aria-label="Liste des résultats">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-black/5 bg-black/[0.02] text-[11px] uppercase tracking-wide text-black/45">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-4 py-3 font-semibold">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={String(row.id ?? index)} className="border-b border-black/5 last:border-0">
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-3">
                  <span aria-hidden="true">{column.label}</span>
                  <span>{row[column.key] ?? "—"}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
