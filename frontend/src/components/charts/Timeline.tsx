import React, { useRef, useState } from "react";
import type { Transaction } from "../../types";
import { byPeriod } from "../../lib/aggregate";
import { money, moneyShort, monthName, monthShort, todayIso } from "../../lib/format";
import Icon from "../Icon";
import { Empty } from "../ui";

const WIDTH = 960;
const HEIGHT = 320;
const PAD = { left: 64, right: 24, top: 20, bottom: 40 };

/** Income and expense lines per month, or per day when `drillMonth` is set. */
export default function Timeline({ rows, drillMonth, onDrill, onBack, onDay }: {
  rows: Transaction[];
  drillMonth: string;
  onDrill: (month: string) => void;
  onBack: () => void;
  onDay?: (day: string) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Touch screens have no hover: the first tap shows the numbers, a second tap opens the detail.
  const touch = useRef(false);
  const points = byPeriod(drillMonth ? rows.filter((row) => row.date.startsWith(drillMonth)) : rows, Boolean(drillMonth)).slice(drillMonth ? -31 : -12);
  if (!points.length) return <Empty icon="line">Import a statement to see your cash-flow timeline.</Empty>;

  const max = Math.max(1, ...points.flatMap(([, value]) => [value.income, value.expenses]));
  const step = points.length === 1 ? 0 : (WIDTH - PAD.left - PAD.right) / (points.length - 1);
  const x = (index: number) => (points.length === 1 ? (WIDTH + PAD.left - PAD.right) / 2 : PAD.left + index * step);
  const y = (value: number) => HEIGHT - PAD.bottom - (value / max) * (HEIGHT - PAD.top - PAD.bottom);
  // The current month is not over yet (salary may still be missing): draw it dashed and label it "so far".
  const inProgress = !drillMonth && points.length > 1 && points.at(-1)![0] === todayIso().slice(0, 7);
  const solid = inProgress ? points.length - 1 : points.length;
  const line = (key: "income" | "expenses", from = 0, to = solid) => points.slice(from, to).map(([, value], index) => `${index ? "L" : "M"}${x(from + index)},${y(value[key])}`).join(" ");
  const area = `${line("income")} L${x(solid - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const tap = (index: number, key: string) => {
    if (touch.current && hover !== index) { setHover(index); return; }
    if (drillMonth) onDay?.(key); else onDrill(key);
  };
  const active = hover == null ? null : points[hover];
  const hitWidth = Math.max(step, 40);

  return (
    <div className="timeline-chart">
      <div className="chart-toolbar">
        {drillMonth
          ? <button className="button ghost small" onClick={onBack}><Icon name="chevronLeft" size={15} />All months</button>
          : <span className="muted">Last {points.length} {points.length === 1 ? "month" : "months"}</span>}
        <strong>{drillMonth ? `${monthName(drillMonth)} · daily` : "Monthly cash flow"}</strong>
        <div className="legend">
          <span><i className="swatch income" />Income</span>
          <span><i className="swatch expense" />Expenses</span>
        </div>
      </div>
      <div className="chart-scroll" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="timeline-svg" role="img" aria-label="Income and expenses over time">
          <defs>
            <linearGradient id="incomeArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--income)" stopOpacity=".22" />
              <stop offset="1" stopColor="var(--income)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
            <g key={fraction}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(max * fraction)} y2={y(max * fraction)} className="grid-line" />
              <text x={PAD.left - 10} y={y(max * fraction) + 4} className="axis-text end">{moneyShort.format(max * fraction)}</text>
            </g>
          ))}
          <path d={area} fill="url(#incomeArea)" />
          <path d={line("income")} className="series-line income" />
          <path d={line("expenses")} className="series-line expense" />
          {inProgress && <path d={line("income", solid - 1, points.length)} className="series-line income partial" />}
          {inProgress && <path d={line("expenses", solid - 1, points.length)} className="series-line expense partial" />}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="crosshair" />}
          {points.map(([key, value], index) => (
            <g key={key}>
              <circle cx={x(index)} cy={y(value.income)} r={hover === index ? 6 : 4.5} className="series-dot income" />
              <circle cx={x(index)} cy={y(value.expenses)} r={hover === index ? 6 : 4.5} className="series-dot expense" />
              <text x={x(index)} y={306} className={`axis-text ${points.length > 1 && index === points.length - 1 ? "end" : ""}`}>{drillMonth ? Number(key.slice(8, 10)) : `${monthShort(key)}${inProgress && index === points.length - 1 ? " (so far)" : ""}`}</text>
              <rect x={x(index) - hitWidth / 2} y={PAD.top} width={hitWidth} height={HEIGHT - PAD.top - PAD.bottom} className="hit-area"
                onPointerDown={(event) => { touch.current = event.pointerType !== "mouse"; }}
                onMouseEnter={() => setHover(index)}
                onClick={() => tap(index, key)} />
            </g>
          ))}
        </svg>
        {active && hover != null && (
          <div className="chart-tooltip glass" style={{ left: `${(x(hover) / WIDTH) * 100}%` }}>
            <b>{drillMonth ? active[0] : monthName(active[0])}</b>
            <span><i className="swatch income" />Income <strong>{money.format(active[1].income)}</strong></span>
            <span><i className="swatch expense" />Expenses <strong>{money.format(active[1].expenses)}</strong></span>
            <span>Net <strong>{money.format(active[1].net)}</strong></span>
            <small>{active[1].count} transactions{inProgress && hover === points.length - 1 ? " · month not over yet" : ""} · tap again to {drillMonth ? "open the day" : "see days"}</small>
          </div>
        )}
      </div>
    </div>
  );
}
