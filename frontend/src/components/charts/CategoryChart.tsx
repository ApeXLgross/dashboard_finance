import React, { useState } from "react";
import type { Transaction } from "../../types";
import { byCategory, sum } from "../../lib/aggregate";
import { money, percent } from "../../lib/format";
import { useApp } from "../../state";
import { CategoryIcon } from "../AppIcon";
import { colorFor } from "../meta";
import { Empty } from "../ui";

/** Spending per category as bars or a donut. Categories beyond `limit` are combined into Other. */
export default function CategoryChart({ rows, mode = "bars", onSelect, limit }: {
  rows: Transaction[];
  mode?: "bars" | "donut";
  onSelect?: (category: string) => void;
  limit?: number;
}) {
  const { dark } = useApp();
  const [hover, setHover] = useState<string | null>(null);
  const groups = byCategory(rows);
  if (!groups.length) return <Empty icon="chart">No spending in this period.</Empty>;
  const total = sum(groups.map(([, value]) => value));
  const shown: [string, number][] = limit && groups.length > limit
    ? [...groups.slice(0, limit - 1), ["Other", sum(groups.slice(limit - 1).map(([, value]) => value))]]
    : groups;

  if (mode === "bars") {
    return (
      <div className="category-bars">
        {shown.map(([name, value]) => (
          <button key={name} onClick={() => onSelect?.(name)} title={`${name}: ${money.format(value)} (${percent(value / total)})`}>
            <CategoryIcon category={name} size={34} />
            <span className="bar-body">
              <span className="bar-label"><b>{name}</b><strong>{money.format(value)}</strong></span>
              <span className="bar-track"><i style={{ width: `${(value / shown[0][1]) * 100}%`, background: colorFor(name, dark) }} /></span>
            </span>
            <small>{percent(value / total)}</small>
          </button>
        ))}
      </div>
    );
  }

  const gap = 0.012;
  let angle = -Math.PI / 2;
  const point = (radius: number, a: number) => `${130 + radius * Math.cos(a)},${130 + radius * Math.sin(a)}`;
  const slices = shown.map(([name, value]) => {
    const sweep = (value / total) * Math.PI * 2;
    const start = angle + (shown.length > 1 ? gap : 0);
    const end = angle + sweep - (shown.length > 1 ? gap : 0);
    angle += sweep;
    const large = end - start > Math.PI ? 1 : 0;
    const d = sweep >= Math.PI * 2 - 0.001
      ? `M${point(104, 0)} A104,104 0 1 1 ${point(104, Math.PI)} A104,104 0 1 1 ${point(104, 0)} M${point(70, 0)} A70,70 0 1 0 ${point(70, Math.PI)} A70,70 0 1 0 ${point(70, 0)}`
      : `M${point(104, start)} A104,104 0 ${large} 1 ${point(104, end)} L${point(70, end)} A70,70 0 ${large} 0 ${point(70, start)} Z`;
    return { name, value, d };
  });
  const active = shown.find(([name]) => name === hover);

  return (
    <div className="donut-layout">
      <svg viewBox="0 0 260 260" className="donut" role="img" aria-label="Spending by category">
        {slices.map((slice) => (
          <path key={slice.name} d={slice.d} fill={colorFor(slice.name, dark)} fillRule="evenodd"
            className={hover && hover !== slice.name ? "dim" : ""}
            onMouseEnter={() => setHover(slice.name)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(slice.name)}>
            <title>{`${slice.name}: ${money.format(slice.value)} (${percent(slice.value / total)})`}</title>
          </path>
        ))}
        <text x={130} y={126} className="donut-value">{money.format(active ? active[1] : total)}</text>
        <text x={130} y={148} className="donut-label">{active ? active[0] : "spent"}</text>
      </svg>
      <div className="donut-legend">
        {shown.map(([name, value]) => (
          <button key={name} onMouseEnter={() => setHover(name)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(name)}>
            <i style={{ background: colorFor(name, dark) }} />
            <span>{name}</span>
            <strong>{money.format(value)}</strong>
            <small>{percent(value / total)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
