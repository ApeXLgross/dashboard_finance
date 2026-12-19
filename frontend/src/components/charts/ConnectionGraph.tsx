import React from "react";
import type { GraphGroup, Transaction } from "../../types";
import { isExpense, isIncome, isTransfer, sum } from "../../lib/aggregate";
import { displayName, merchantKey } from "../../lib/categorize";
import { currencyScale, money } from "../../lib/format";
import { useApp } from "../../state";
import { colorFor } from "../meta";
import { Empty } from "../ui";

type Node = GraphGroup & { category: string };

/**
 * Money-flow network: income flows into the account, which flows out to the largest payees.
 * Payees under 4% of spending (or the 8th and later) are combined into a documented Other node.
 */
export default function ConnectionGraph({ rows, onSelect }: { rows: Transaction[]; onSelect: (group: GraphGroup) => void }) {
  const { dark } = useApp();
  if (!rows.length) return <Empty icon="network">Import transactions to build the flow network.</Empty>;

  const incomeRows = rows.filter(isIncome);
  const transferRows = rows.filter(isTransfer);
  const payees: Record<string, Node> = {};
  for (const row of rows.filter(isExpense)) {
    const key = merchantKey(row.description) || row.description;
    payees[key] ||= { name: displayName(row.description), amount: 0, count: 0, rows: [], category: String(row.category || "Uncategorized") };
    payees[key].amount += Math.abs(row.amount);
    payees[key].count += 1;
    payees[key].rows.push(row);
  }
  const sorted = Object.values(payees).sort((a, b) => b.amount - a.amount);
  const spent = sum(sorted.map((item) => item.amount));
  const threshold = Math.max(25 * currencyScale(), spent * 0.04);
  const major = sorted.filter((item, index) => item.amount >= threshold && index < 7);
  const minor = sorted.filter((item) => !major.includes(item));
  const nodes: Node[] = [...major];
  if (minor.length) {
    nodes.push({
      name: "Other", category: "Other",
      amount: sum(minor.map((item) => item.amount)), count: sum(minor.map((item) => item.count)),
      rows: minor.flatMap((item) => item.rows), members: minor.map((item) => item.name),
    });
  }
  if (transferRows.length) {
    nodes.push({ name: "Own accounts", category: "Transfer", amount: Math.abs(sum(transferRows.map((row) => row.amount))), count: transferRows.length, rows: transferRows });
  }

  // Income branches out by source, using the same names as the rest of the app (a source that paid
  // more than once has its own category, e.g. an employer or a person); the rest is "Other income".
  const sources: Record<string, Node> = {};
  for (const row of incomeRows) {
    const name = !row.category || row.category === "Income" ? "Other income" : String(row.category);
    sources[name] ||= { name, amount: 0, count: 0, rows: [], category: "Income" };
    sources[name].amount += row.amount;
    sources[name].count += 1;
    sources[name].rows.push(row);
  }
  const sortedSources = Object.values(sources).sort((a, b) => (a.name === "Other income" ? 1 : b.name === "Other income" ? -1 : b.amount - a.amount));
  const incomeNodes: Node[] = sortedSources.length > 5
    ? [...sortedSources.slice(0, 4), {
      name: "Other income", category: "Income",
      amount: sum(sortedSources.slice(4).map((item) => item.amount)), count: sum(sortedSources.slice(4).map((item) => item.count)),
      rows: sortedSources.slice(4).flatMap((item) => item.rows), members: sortedSources.slice(4).map((item) => item.name),
    }]
    : sortedSources;

  const income = sum(incomeRows.map((row) => row.amount));
  const max = Math.max(...incomeNodes.map((node) => node.amount), ...nodes.map((node) => node.amount), 1);
  const center = { x: 520, y: 280 };
  const scale = (value: number) => Math.sqrt(value / max);
  const position = (index: number) => {
    const angle = ((-72 + index * (144 / Math.max(nodes.length - 1, 1))) * Math.PI) / 180;
    return { x: center.x + 330 * Math.cos(angle), y: center.y + 230 * Math.sin(angle) };
  };
  /** Income sources fan out on the left, mirroring the payees on the right. */
  const incomePosition = (index: number) => {
    const spread = Math.min(144, 48 * (incomeNodes.length - 1));
    const angle = ((180 - spread / 2 + (incomeNodes.length > 1 ? index * (spread / (incomeNodes.length - 1)) : 0)) * Math.PI) / 180;
    return { x: center.x + 360 * Math.cos(angle), y: center.y + 230 * Math.sin(angle) };
  };
  const short = (name: string) => (name.length > 18 ? `${name.slice(0, 16)}…` : name);

  return (
    <>
      <div className="chart-scroll">
        <svg viewBox="0 0 1040 560" className="network" role="img" aria-label="Money flow network">
          {incomeNodes.map((node, index) => {
            const p = incomePosition(index);
            return <path key={`in-${node.name}`} d={`M ${p.x} ${p.y} Q ${(center.x + p.x) / 2 - 35} ${(center.y + p.y) / 2} ${center.x} ${center.y}`}
              className="flow income" style={{ strokeWidth: 3 + scale(node.amount) * 12 }} />;
          })}
          {nodes.map((node, index) => {
            const p = position(index);
            return <path key={`edge-${node.name}`} d={`M ${center.x} ${center.y} Q ${(center.x + p.x) / 2 + 35} ${(center.y + p.y) / 2} ${p.x} ${p.y}`}
              className="flow" stroke={colorFor(node.category, dark)} style={{ strokeWidth: 3 + scale(node.amount) * 12 }} />;
          })}
          {incomeNodes.map((node, index) => {
            const p = incomePosition(index);
            return (
              <g key={`in-node-${node.name}`} className="node floating" style={{ animationDelay: `-${0.8 + index * 0.45}s` }} onClick={() => onSelect(node)}>
                <circle cx={p.x} cy={p.y} r={25 + scale(node.amount) * 16} fill={colorFor("Income", dark)} opacity={node.name === "Other income" ? 0.7 : 1} />
                <text x={p.x} y={p.y - 3}>{short(node.name)}</text>
                <text x={p.x} y={p.y + 16} className="node-value">{money.format(node.amount)}</text>
                <title>{node.members ? `Other income includes: ${node.members.join(", ")}` : `${node.name}: ${node.count} payment(s), ${money.format(node.amount)} of ${money.format(income)} income`}</title>
              </g>
            );
          })}
          <g className="node floating center" onClick={() => onSelect({ name: "All transactions", amount: spent, count: rows.length, rows })}>
            <circle cx={center.x} cy={center.y} r="58" />
            <text x={center.x} y={center.y - 3}>Account</text>
            <text x={center.x} y={center.y + 18} className="node-value">{rows.length} items</text>
          </g>
          {nodes.map((node, index) => {
            const p = position(index);
            return (
              <g key={node.name} className="node floating" style={{ animationDelay: `-${(index + 1) * 0.55}s` }} onClick={() => onSelect(node)}>
                <circle cx={p.x} cy={p.y} r={25 + scale(node.amount) * 16} fill={colorFor(node.category, dark)} />
                <text x={p.x} y={p.y - 3}>{short(node.name)}</text>
                <text x={p.x} y={p.y + 16} className="node-value">{money.format(node.amount)}</text>
                <title>{node.members ? `Other includes: ${node.members.join(", ")}` : `${node.name}: ${node.count} transaction(s), ${money.format(node.amount)}`}</title>
              </g>
            );
          })}
        </svg>
      </div>
      {minor.length > 0 && <p className="footnote"><b>Other</b> combines {minor.length} smaller payees: {minor.map((item) => item.name).join(", ")}.</p>}
    </>
  );
}
