import React from "react";
import type { Transaction } from "../types";
import { sum } from "../lib/aggregate";
import { money, percent } from "../lib/format";
import type { BreakdownLine } from "../lib/payees";
import { useApp } from "../state";
import { CategoryIcon } from "./AppIcon";
import { colorFor } from "./meta";
import { Empty } from "./ui";

/** Spending lines where regular payees (3+ months) appear under their own name. */
export default function PayeeBars({ lines, limit = 6, onSelect, empty = "No spending in this period." }: {
  lines: BreakdownLine[];
  limit?: number;
  onSelect: (title: string, rows: Transaction[]) => void;
  empty?: string;
}) {
  const { dark } = useApp();
  if (!lines.length) return <Empty icon="chart">{empty}</Empty>;
  const total = sum(lines.map((line) => line.value));
  const shown = lines.length > limit
    ? [...lines.slice(0, limit - 1), { name: "Everything else", category: "Other", value: sum(lines.slice(limit - 1).map((line) => line.value)), rows: lines.slice(limit - 1).flatMap((line) => line.rows), regular: false }]
    : lines;
  const top = Math.max(...shown.map((line) => line.value));
  return (
    <div className="category-bars payee-bars">
      {shown.map((line) => (
        <button key={`${line.regular}-${line.name}`} onClick={() => onSelect(line.name, line.rows)} title={`${line.name}: ${money.format(line.value)}`}>
          <CategoryIcon category={line.category} size={34} />
          <span className="bar-body">
            <span className="bar-label">
              <b><span className="payee-name">{line.name}</span>{line.regular && <em className="regular-tag">{line.tag || "regular"}</em>}</b>
              <strong>{money.format(line.value)}</strong>
            </span>
            {line.detail && <span className="payee-detail">{line.detail}</span>}
            <span className="bar-track"><i style={{ width: `${(line.value / top) * 100}%`, background: colorFor(line.category, dark) }} /></span>
          </span>
          <small>{percent(line.value / total)}</small>
        </button>
      ))}
    </div>
  );
}
