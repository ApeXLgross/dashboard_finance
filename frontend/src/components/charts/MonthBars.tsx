import React from "react";
import type { PeriodTotals, Transaction } from "../../types";
import { byPeriod } from "../../lib/aggregate";
import type { NextMonthForecast } from "../../lib/forecast";
import { money, monthName } from "../../lib/format";
import { Empty } from "../ui";

/** Horizontal income/expense bars per month, optionally followed by a hatched forecast row. */
export default function MonthBars({ rows, forecast, limit = 6, onSelect }: {
  rows: Transaction[];
  forecast?: NextMonthForecast | null;
  limit?: number;
  onSelect?: (month: string) => void;
}) {
  const items: [string, PeriodTotals, boolean][] = byPeriod(rows).slice(-limit).map(([month, value]) => [month, value, false]);
  if (!items.length) return <Empty icon="bars">Import transactions to compare months.</Empty>;
  if (forecast) {
    items.push([forecast.month, { income: forecast.income, expenses: forecast.expenses, net: forecast.net, transfers: 0, count: 0 }, true]);
  }
  const max = Math.max(1, ...items.flatMap(([, value]) => [value.income, value.expenses]));

  return (
    <div className="month-bars">
      <div className="legend">
        <span><i className="swatch income" />Income</span>
        <span><i className="swatch expense" />Expenses</span>
        {forecast && <span><i className="swatch hatched" />Forecast</span>}
      </div>
      {items.map(([month, value, isForecast]) => (
        <button key={month} className={`month-row ${isForecast ? "forecast" : ""}`} onClick={() => !isForecast && onSelect?.(month)} disabled={isForecast || !onSelect}>
          <span className="month-name">{monthName(month)}{isForecast && <em className="chip">Forecast</em>}</span>
          <span className="pair">
            <span className="hbar"><i className="income" style={{ width: `${(value.income / max) * 100}%` }} /><small>{money.format(value.income)}</small></span>
            <span className="hbar"><i className="expense" style={{ width: `${(value.expenses / max) * 100}%` }} /><small>{money.format(value.expenses)}</small></span>
          </span>
          <strong className={value.net < 0 ? "negative" : "positive"}>{value.net >= 0 ? "+" : ""}{money.format(value.net)}</strong>
        </button>
      ))}
    </div>
  );
}
