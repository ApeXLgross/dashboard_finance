import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./react.css";
import "./chart-lab.css";
import "./forecast.css";
import type { GraphGroup, PeriodTotals, Transaction } from "./types";
import BudgetPage from "./budget";

const STORAGE_KEY = "ledgerly-master-ledger-v1";
const CATEGORIES = ["Uncategorized", "Housing", "Groceries", "Transport", "Dining", "Health", "Shopping", "Entertainment", "Income", "Other"];
const COLORS = ["#7167ff", "#ff8b72", "#32c99a", "#ed6f91", "#f0bd48", "#5689ee", "#a975d4", "#71847d"];
const euro = new Intl.NumberFormat("en-DE", { style: "currency", currency: "EUR" });

const loadLedger = (): Transaction[] => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; } };
const sortRows = (rows: Transaction[]) => [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
const keyOf = (row: Transaction) => [row.date, row.description.trim().toLowerCase(), Number(row.amount).toFixed(2), row.balance ?? ""].join("|");
const monthName = (month: string) => new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { day: "numeric", month: "short" });

function aggregate(rows: Transaction[], daily = false): [string, PeriodTotals][] {
  const map: Record<string, PeriodTotals> = {};
  rows.forEach((row) => {
    const key = daily ? row.date : row.date.slice(0, 7);
    map[key] ||= { income: 0, expenses: 0, count: 0, net: 0 };
    map[key].count += 1;
    map[key].net += row.amount;
    if (row.amount >= 0) map[key].income += row.amount;
    else map[key].expenses += Math.abs(row.amount);
  });
  return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
}

function Timeline({ rows, drillMonth, onDrill, onBack }: { rows: Transaction[]; drillMonth: string; onDrill: (period: string) => void; onBack: () => void }) {
  const scoped = drillMonth ? rows.filter((row) => row.date.startsWith(drillMonth)) : rows;
  const entries = aggregate(scoped, Boolean(drillMonth)).slice(drillMonth ? -31 : -12);
  if (!entries.length) return <div className="empty">Import a PDF to create your cash-flow timeline.</div>;
  const width = 960, height = 340, pad = { left: 55, right: 28, top: 28, bottom: 46 };
  const max = Math.max(1, ...entries.flatMap(([, v]) => [v.income, v.expenses]));
  const maxCount = Math.max(1, ...entries.map(([, v]) => v.count));
  const x = (i) => pad.left + (entries.length === 1 ? (width - pad.left - pad.right) / 2 : i * (width - pad.left - pad.right) / (entries.length - 1));
  const y = (value) => height - pad.bottom - (value / max) * (height - pad.top - pad.bottom);
  const points = (field) => entries.map(([, v], i) => `${x(i)},${y(v[field])}`).join(" ");
  return <>
    <div className="drill-head">
      {drillMonth ? <button className="back" onClick={onBack}>‹ All months</button> : <span>All months</span>}
      <strong>{drillMonth ? monthName(drillMonth) : "Monthly cash flow"}</strong>
      <small>{drillMonth ? "Daily activity" : "Select a month to drill down"}</small>
    </div>
    <div className="timeline-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="timeline" role="img" aria-label="Income and expense timeline">
        <defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#32c99a" stopOpacity=".25"/><stop offset="1" stopColor="#32c99a" stopOpacity="0"/></linearGradient></defs>
        {[0, .25, .5, .75, 1].map((ratio) => <line key={ratio} x1={pad.left} x2={width-pad.right} y1={y(max*ratio)} y2={y(max*ratio)} className="grid-line" />)}
        <polyline points={points("income")} className="income-line" />
        <polyline points={points("expenses")} className="expense-line" />
        {entries.map(([period, v], i) => <g key={period} className="chart-point" onClick={() => onDrill(period)}>
          <circle cx={x(i)} cy={y(v.income)} r={7 + (v.count/maxCount)*7} className="income-point"><title>{`${period}: ${euro.format(v.income)} income, ${v.count} transactions`}</title></circle>
          <circle cx={x(i)} cy={y(v.expenses)} r={7 + (v.count/maxCount)*7} className="expense-point"><title>{`${period}: ${euro.format(v.expenses)} expenses, ${v.count} transactions`}</title></circle>
          <text x={x(i)} y={height-15} className="axis-text">{drillMonth ? new Date(`${period}T12:00:00`).getDate() : new Date(`${period}-01T12:00:00`).toLocaleDateString("en-US", { month: "short" })}</text>
        </g>)}
      </svg>
    </div>
    <div className="legend"><span><i className="dot income"/>Income</span><span><i className="dot expense"/>Expenses</span><em>Point size = transaction volume</em></div>
  </>;
}

function CategoryChart({ rows, onSelect }: { rows: Transaction[]; onSelect: (category: string) => void }) {
  const categories = Object.entries(rows.filter((r) => r.amount < 0).reduce<Record<string, number>>((all, row) => {
    const name = row.category || "Uncategorized"; all[name] = (all[name] || 0) + Math.abs(row.amount); return all;
  }, {})).sort((a,b) => b[1]-a[1]);
  const total = categories.reduce((sum, [,value]) => sum + value, 0);
  if (!categories.length) return <div className="empty">No spending categories for this period.</div>;
  return <div className="category-bars">{categories.map(([name, value], i) => <button key={name} onClick={() => onSelect(name)}>
    <span><i style={{background: COLORS[i % COLORS.length]}} />{name}</span><strong>{euro.format(value)}</strong>
    <b><i style={{width: `${value/total*100}%`, background: COLORS[i % COLORS.length]}} /></b><small>{Math.round(value/total*100)}%</small>
  </button>)}</div>;
}

function Kpis({ rows, onFlow }: { rows: Transaction[]; onFlow: (type: string) => void }) {
  const income = rows.filter((r) => r.amount > 0).reduce((s,r) => s+r.amount, 0);
  const expenses = Math.abs(rows.filter((r) => r.amount < 0).reduce((s,r) => s+r.amount, 0));
  const data: [string, number, string, string][] = [["Income", income, "income", "↗"], ["Expenses", expenses, "expense", "↘"], ["Net flow", income-expenses, "net", "◉"], ["Transactions", rows.length, "count", "≡"]];
  return <div className="kpis">{data.map(([label,value,type,icon]) => <button key={label} className={`kpi ${type}`} onClick={() => onFlow(type)}><span>{icon} {label}</span><strong>{type === "count" ? value : euro.format(value)}</strong><small>Selected period</small></button>)}</div>;
}

function ConnectionGraph({ rows, onSelect }: { rows: Transaction[]; onSelect: (group: GraphGroup | { name: string; rows: Transaction[] }) => void }) {
  const incomeRows = rows.filter((row) => row.amount > 0);
  const expenses = Object.entries(rows.filter((row) => row.amount < 0).reduce<Record<string, { amount: number; count: number; rows: Transaction[] }>>((all, row) => {
    const description = row.description || "Unnamed transaction";
    const name = /überweisung|ueberweisung|transfer|sepa/i.test(description) ? "Transfers" : description;
    all[name] ||= { amount: 0, count: 0, rows: [] };
    all[name].amount += Math.abs(row.amount); all[name].count += 1; all[name].rows.push(row); return all;
  }, {})).sort((a,b) => b[1].amount-a[1].amount);
  const totalExpense = expenses.reduce((sum,[,v]) => sum+v.amount,0);
  const threshold = Math.max(25,totalExpense*.04);
  const major = expenses.filter(([,v],i) => v.amount>=threshold && i<7);
  const minor = expenses.filter(([,v],i) => !(v.amount>=threshold && i<7));
  const groups: GraphGroup[] = major.map(([name,value])=>({name,...value}));
  if (minor.length) groups.push({name:"Other",amount:minor.reduce((s,[,v])=>s+v.amount,0),count:minor.reduce((s,[,v])=>s+v.count,0),rows:minor.flatMap(([,v])=>v.rows),members:minor.map(([name])=>name)});
  const income = incomeRows.reduce((sum,row)=>sum+row.amount,0); const max=Math.max(income,...groups.map(g=>g.amount),1);
  const center={x:520,y:280}; const scale=(value: number)=>Math.sqrt(value/max); const position=(i: number)=>{const angle=(-72+i*(144/Math.max(groups.length-1,1)))*Math.PI/180;return{x:center.x+330*Math.cos(angle),y:center.y+230*Math.sin(angle)}};
  if (!rows.length) return <div className="empty">Import transactions to build the connection graph.</div>;
  return <><div className="connection-wrap"><svg viewBox="0 0 1040 560" className="connection-chart" role="img" aria-label="Money flow connection graph">
    <defs><linearGradient id="flowIn" x1="0" x2="1"><stop stopColor="#32c99a"/><stop offset="1" stopColor="#7167ff"/></linearGradient></defs>
    {income>0&&<path d={`M 105 280 Q 300 205 ${center.x} ${center.y}`} className="connection income-connection" style={{strokeWidth:5+scale(income)*10}}/>}
    {groups.map((group,i)=>{const p=position(i);return <path key={group.name} d={`M ${center.x} ${center.y} Q ${(center.x+p.x)/2+35} ${(center.y+p.y)/2} ${p.x} ${p.y}`} className="connection expense-connection" style={{strokeWidth:3+scale(group.amount)*11}}/>})}
    {income>0&&<g className="network-node floating-node" style={{animationDelay:"-.8s"}} onClick={()=>onSelect({name:"Income",rows:incomeRows})}><circle cx="105" cy="280" r={30+scale(income)*14} className="node-income"/><text x="105" y="276">Income</text><text x="105" y="296" className="node-value">{euro.format(income)}</text></g>}
    <g className="network-node center-node floating-node" onClick={()=>onSelect({name:"All transactions",rows})}><circle cx={center.x} cy={center.y} r="58"/><text x={center.x} y={center.y-3}>Account</text><text x={center.x} y={center.y+19} className="node-value">{rows.length} items</text></g>
    {groups.map((group,i)=>{const p=position(i);return <g key={group.name} className="network-node floating-node" style={{animationDelay:`-${(i+1)*.55}s`}} onClick={()=>onSelect(group)}><circle cx={p.x} cy={p.y} r={25+scale(group.amount)*16} className={group.name==="Other"?"node-other":group.name==="Transfers"?"node-transfer":"node-expense"}/><text x={p.x} y={p.y-3}>{group.name.length>18?`${group.name.slice(0,16)}…`:group.name}</text><text x={p.x} y={p.y+17} className="node-value">{euro.format(group.amount)}</text><title>{group.members?`Other includes: ${group.members.join(", ")}`:`${group.count} transaction(s)`}</title></g>})}
  </svg></div>{minor.length>0&&<p className="other-note"><b>Other</b> combines {minor.length} small payees: {minor.map(([name])=>name).join(", ")}.</p>}</>;
}

function weightedForecast(entries: [string, PeriodTotals][], field: "income" | "expenses") {
  const recent=entries.slice(-3); if(!recent.length)return 0;
  const weightTotal=recent.reduce((sum,_,i)=>sum+i+1,0);
  return recent.reduce((sum,[,value],i)=>sum+value[field]*(i+1),0)/weightTotal;
}

function HorizontalMonthBars({ rows, forecast=false }: { rows: Transaction[]; forecast?: boolean }) {
  const entries=aggregate(rows).slice(-6); const income=weightedForecast(entries,"income"); const expenses=weightedForecast(entries,"expenses");
  const lastMonth=entries.at(-1)?.[0]; const next=lastMonth?new Date(`${lastMonth}-01T12:00:00`):new Date(); next.setMonth(next.getMonth()+1); const nextKey=next.toISOString().slice(0,7);
  const display: [string, PeriodTotals, boolean?][]=forecast?[...entries.map(([key,value])=>[key,value] as [string,PeriodTotals]),[nextKey,{income,expenses,net:income-expenses,count:0},true]]:entries; const max=Math.max(1,...display.flatMap(([,v])=>[v.income,v.expenses]));
  if(!entries.length)return <div className="empty">Import transactions to compare months.</div>;
  return <div className="horizontal-months">{display.map(([month,value,isForecast])=><div key={month} className={isForecast?"forecast-row":""}><b>{monthName(month)}{isForecast&&<small>Forecast</small>}</b><div className="horizontal-series"><span>Income</span><i><em className="income-fill" style={{width:`${value.income/max*100}%`}}/></i><strong className="positive">{euro.format(value.income)}</strong></div><div className="horizontal-series"><span>Expenses</span><i><em className="expense-fill" style={{width:`${value.expenses/max*100}%`}}/></i><strong className="negative">{euro.format(value.expenses)}</strong></div></div>)}</div>;
}

function VerticalMonthBars({ rows }: { rows: Transaction[] }) {
  const entries=aggregate(rows).slice(-8); const max=Math.max(1,...entries.flatMap(([,v])=>[v.income,v.expenses]));
  if(!entries.length)return <div className="empty">Import transactions to compare months.</div>;
  return <div className="vertical-chart"><div className="vertical-columns">{entries.map(([month,value])=><div className="vertical-month" key={month}><div className="vertical-bars"><i className="vertical-income" style={{height:`${Math.max(3,value.income/max*100)}%`}} title={`Income ${euro.format(value.income)}`}/><i className="vertical-expense" style={{height:`${Math.max(3,value.expenses/max*100)}%`}} title={`Expenses ${euro.format(value.expenses)}`}/></div><b>{new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US",{month:"short"})}</b><small>{euro.format(value.net)}</small></div>)}</div><div className="legend"><span><i className="dot income"/>Income</span><span><i className="dot expense"/>Expenses</span></div></div>;
}

function PieChart({ rows, mode }: { rows: Transaction[]; mode: "flow"|"category" }) {
  const values: [string,number][] = mode==="flow" ? [["Income",rows.filter(r=>r.amount>0).reduce((s,r)=>s+r.amount,0)],["Expenses",Math.abs(rows.filter(r=>r.amount<0).reduce((s,r)=>s+r.amount,0))]] : Object.entries(rows.filter(r=>r.amount<0).reduce<Record<string,number>>((all,row)=>{const name=row.category||"Uncategorized";all[name]=(all[name]||0)+Math.abs(row.amount);return all},{})).sort((a,b)=>b[1]-a[1]);
  const total=values.reduce((s,[,v])=>s+v,0); if(!total)return <div className="empty">No values are available for this pie chart.</div>;
  let progress=0; const segments=values.map(([,value],i)=>{const start=progress;progress+=value/total*100;return `${COLORS[i%COLORS.length]} ${start}% ${progress}%`}).join(",");
  return <div className="pie-layout"><div className="pie-visual" style={{background:`conic-gradient(${segments})`}}><div><strong>{euro.format(total)}</strong><span>{mode==="flow"?"total flow":"spent"}</span></div></div><div className="pie-legend">{values.map(([name,value],i)=><div key={name}><span><i style={{background:COLORS[i%COLORS.length]}}/>{name}</span><strong>{euro.format(value)}</strong><small>{Math.round(value/total*100)}%</small></div>)}</div></div>;
}

function OwnAccountPanel({ rows }: { rows: Transaction[] }) {
  const [direction,setDirection]=useState<"all"|"sent"|"received">("all");
  const matches=rows.filter(row=>/arun|trade republic|revolut/i.test(row.description)); const sentRows=matches.filter(r=>r.amount<0); const receivedRows=matches.filter(r=>r.amount>0); const sent=Math.abs(sentRows.reduce((s,r)=>s+r.amount,0)); const received=receivedRows.reduce((s,r)=>s+r.amount,0); const activeRows=direction==="sent"?sentRows:direction==="received"?receivedRows:matches;
  return <section className="panel own-account"><div className="panel-head"><div><p className="eyebrow">OWN ACCOUNT FLOW</p><h2>Arun · Trade Republic · Revolut</h2><p>Select Sent or Received to show every matching transfer.</p></div><span className="badge">{activeRows.length} shown</span></div><div className="own-account-kpis"><button className={direction==="sent"?"active":""} onClick={()=>setDirection("sent")}>Sent<strong className="negative">{euro.format(sent)}</strong><small>{sentRows.length} transactions</small></button><button className={direction==="received"?"active":""} onClick={()=>setDirection("received")}>Received<strong className="positive">{euro.format(received)}</strong><small>{receivedRows.length} transactions</small></button><button className={direction==="all"?"active":""} onClick={()=>setDirection("all")}>Net transfer<strong>{euro.format(received-sent)}</strong><small>Show all transfers</small></button></div>{activeRows.length?<div className="mini-ledger">{sortRows(activeRows).reverse().map(row=><div key={row.id||keyOf(row)}><span>{dayLabel(row.date)}<b>{row.description}</b></span><strong className={row.amount<0?"negative":"positive"}>{euro.format(row.amount)}</strong></div>)}</div>:<div className="empty">No matching {direction==="all"?"Arun, Trade Republic, or Revolut transfers":direction} were found.</div>}</section>;
}

function findRecurring(rows: Transaction[]) {
  const groups=rows.reduce<Record<string,{name:string;rows:Transaction[]}>>((all,row)=>{const key=row.description.toLowerCase().replace(/\d+/g,"").replace(/\s+/g," ").trim();all[key]||={name:row.description,rows:[]};all[key].rows.push(row);return all},{});
  return Object.values(groups).map(group=>{const months=new Set(group.rows.map(r=>r.date.slice(0,7)));const average=group.rows.reduce((s,r)=>s+r.amount,0)/group.rows.length;const day=Math.round(group.rows.reduce((s,r)=>s+Number(r.date.slice(8,10)),0)/group.rows.length);return{...group,months:months.size,average,day}}).filter(group=>group.months>=2).sort((a,b)=>Math.abs(b.average)-Math.abs(a.average));
}

function ForecastPage({ rows }: { rows: Transaction[] }) {
  const entries=aggregate(rows); const predictedIncome=weightedForecast(entries,"income"); const predictedExpenses=weightedForecast(entries,"expenses"); const last=entries.at(-1)?.[0]; const next=last?new Date(`${last}-01T12:00:00`):new Date(); next.setMonth(next.getMonth()+1); const nextLabel=next.toLocaleDateString("en-US",{month:"long",year:"numeric"});
  const monthCount=Math.max(new Set(rows.map(r=>r.date.slice(0,7))).size,1); const categoryForecast: [string,number][]=Object.entries(rows.filter(r=>r.amount<0).reduce<Record<string,number>>((all,row)=>{const c=row.category||"Uncategorized";all[c]=(all[c]||0)+Math.abs(row.amount);return all},{})).map(([name,total]):[string,number]=>[name,total/monthCount]).sort((a,b)=>b[1]-a[1]);
  const recurring=findRecurring(rows);
  if(!rows.length)return <section className="panel"><div className="empty">Import at least one statement to create a forecast.</div></section>;
  return <><section className="forecast-hero panel"><div><p className="eyebrow">NEXT PERIOD ESTIMATE</p><h2>{nextLabel}</h2><p>Weighted estimate from the latest three available months.</p></div><div className="forecast-kpis"><span>Expected income<strong className="positive">{euro.format(predictedIncome)}</strong></span><span>Expected expenses<strong className="negative">{euro.format(predictedExpenses)}</strong></span><span>Expected net flow<strong>{euro.format(predictedIncome-predictedExpenses)}</strong></span></div></section><section className="panel forecast-chart"><div className="panel-head"><div><h2>History and next month</h2><p>Horizontal comparison of observed months and the forecast</p></div></div><HorizontalMonthBars rows={rows} forecast/></section><section className="panel recurring-panel"><div className="panel-head"><div><h2>Expected recurring transactions</h2><p>Transactions found under the same name in at least two different months</p></div></div>{recurring.length?recurring.slice(0,10).map(item=><div key={item.name}><span><b>{item.name}</b><small>Usually near day {item.day} · seen in {item.months} months</small></span><strong className={item.average<0?"negative":"positive"}>{euro.format(item.average)}</strong></div>):<div className="empty">More monthly history is needed to detect fixed transactions.</div>}</section><OwnAccountPanel rows={rows}/><section className="panel forecast-categories"><div className="panel-head"><div><h2>Expected spending by category</h2><p>Average monthly category cost across available history</p></div></div>{categoryForecast.slice(0,8).map(([name,value],i)=><div key={name}><span><i style={{background:COLORS[i%COLORS.length]}}/>{name}</span><strong>{euro.format(value)}</strong></div>)}</section><p className="forecast-note">Forecasts are estimates based only on imported history. They do not account for future salary, bills, or one-off events.</p></>;
}

function ChartLab({ rows, onOpen }: { rows: Transaction[]; onOpen: (row: Transaction) => void }) {
  const [kind,setKind]=useState("connections"); const [selection,setSelection]=useState(null); const [drill,setDrill]=useState("");
  const selectedRows=selection?.rows||rows;
  return <><section className="panel chart-lab"><div className="panel-head"><div><p className="eyebrow">VISUAL ANALYSIS</p><h2>Chart Lab</h2><p>Switch views and select chart elements to inspect their transactions.</p></div><label className="chart-picker">Chart type<select value={kind} onChange={(e)=>{setKind(e.target.value);setSelection(null)}}><option value="connections">Connection graph</option><option value="categories">Category bars</option><option value="timeline">Monthly cash flow</option><option value="horizontal">Horizontal monthly bars</option><option value="vertical">Vertical monthly bars</option><option value="flowPie">Income vs expenses pie</option><option value="categoryPie">Spending category pie</option></select></label></div>
    {kind==="connections"&&<ConnectionGraph rows={rows} onSelect={setSelection}/>} 
    {kind==="categories"&&<CategoryChart rows={rows} onSelect={(name)=>setSelection({name,rows:rows.filter(r=>r.category===name)})}/>} 
    {kind==="timeline"&&<Timeline rows={rows} drillMonth={drill} onDrill={(period)=>/^\d{4}-\d{2}$/.test(period)&&setDrill(period)} onBack={()=>setDrill("")}/>} 
    {kind==="horizontal"&&<HorizontalMonthBars rows={rows}/>} 
    {kind==="vertical"&&<VerticalMonthBars rows={rows}/>} 
    {kind==="flowPie"&&<PieChart rows={rows} mode="flow"/>} 
    {kind==="categoryPie"&&<PieChart rows={rows} mode="category"/>} 
  </section><Transactions rows={selectedRows} onOpen={onOpen} title={selection?`${selection.name} transactions`:"Transactions behind this chart"}/></>;
}

function Transactions({ rows, onOpen, title="Transactions" }: { rows: Transaction[]; onOpen: (row: Transaction) => void; title?: string }) {
  const [query, setQuery] = useState("");
  const filtered = rows.filter((r) => `${r.description} ${r.category} ${r.date}`.toLowerCase().includes(query.toLowerCase()));
  return <section className="panel transactions-panel"><div className="panel-head"><div><p className="eyebrow">LEDGER</p><h2>{title}</h2></div><input className="search" value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search transactions" /></div>
    <div className="transaction-list">{sortRows(filtered).reverse().map((row) => <button key={row.id || keyOf(row)} onClick={() => onOpen(row)}><span><b>{row.description}</b><small>{dayLabel(row.date)} · {row.category || "Uncategorized"}</small></span><strong className={row.amount < 0 ? "negative" : "positive"}>{euro.format(row.amount)}</strong></button>)}{!filtered.length && <div className="empty">No matching transactions.</div>}</div>
  </section>;
}

function ImportPanel({ onSaved }: { onSaved: (rows: Transaction[]) => void }) {
  const [queue, setQueue] = useState<Transaction[]>([]); const [message, setMessage] = useState("Upload a statement when you are ready."); const [busy, setBusy] = useState(false); const details = useRef<HTMLDetailsElement>(null);
  const importPdf = async (file?: File) => {
    if (!file) return; setBusy(true); setMessage("Reading the statement…");
    try { const response = await fetch("/api/import", { method:"POST", headers:{"Content-Type":"application/pdf","X-Filename":encodeURIComponent(file.name)}, body:file }); const payload = await response.json(); if (!response.ok) throw new Error(payload.error); const rows=(payload.transactions||[]).map((r)=>({...r,id:crypto.randomUUID()})); setQueue(rows); setMessage(`${rows.length} rows found. Review them before saving.`); }
    catch(error) { setMessage(error.message || "The PDF could not be read."); } finally { setBusy(false); }
  };
  const update = (index: number, field: keyof Transaction, value: string) => setQueue((rows) => rows.map((row,i) => i===index ? {...row,[field]: ["amount","balance"].includes(field) ? (value===""?null:Number(value)) : value} : row) as Transaction[]);
  const save = () => { const valid=queue.filter((r)=>r.date&&r.description&&Number.isFinite(r.amount)); const current=loadLedger(); const seen=new Set(current.map(keyOf)); const additions=valid.filter((r)=>{const k=keyOf(r);if(seen.has(k))return false;seen.add(k);return true;}); const next=sortRows([...current,...additions]); localStorage.setItem(STORAGE_KEY,JSON.stringify(next)); setQueue([]); setMessage(`${additions.length} transactions saved to the dashboard.`); details.current.open=false; onSaved(next); };
  return <details className="import-drawer" ref={details}><summary><span><b>＋ Import PDF statement</b><small>Closed by default · local processing</small></span><i>Open</i></summary><div className="import-body">
    <label className="drop"><input type="file" accept="application/pdf,.pdf" onChange={(e)=>importPdf(e.target.files[0])} /><strong>{busy ? "Reading PDF…" : "Choose a PDF statement"}</strong><span>Maximum 15 MB</span></label><p className="message">{message}</p>
    {!!queue.length && <><div className="review-table"><table><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Balance</th><th>Category</th><th/></tr></thead><tbody>{queue.map((row,i)=><tr key={row.id}><td><input type="date" value={row.date} onChange={(e)=>update(i,"date",e.target.value)}/></td><td><input value={row.description} onChange={(e)=>update(i,"description",e.target.value)}/></td><td><input type="number" value={row.amount} onChange={(e)=>update(i,"amount",e.target.value)}/></td><td><input type="number" value={row.balance??""} onChange={(e)=>update(i,"balance",e.target.value)}/></td><td><select value={row.category||"Uncategorized"} onChange={(e)=>update(i,"category",e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></td><td><button className="remove" onClick={()=>setQueue(q=>q.filter((_,x)=>x!==i))}>×</button></td></tr>)}</tbody></table></div><button className="primary save-import" onClick={save}>Save rows & update dashboard</button></>}
  </div></details>;
}

function App() {
  const [ledger,setLedger]=useState<Transaction[]>(loadLedger); const [page,setPage]=useState("overview"); const [month,setMonth]=useState("all"); const [drill,setDrill]=useState(""); const [selected,setSelected]=useState<Transaction|null>(null); const [theme,setTheme]=useState(localStorage.getItem("ledgerly-theme")||"light"); const [category,setCategory]=useState(""); const [flow,setFlow]=useState("");
  useEffect(()=>{document.body.dataset.theme=theme;localStorage.setItem("ledgerly-theme",theme)},[theme]);
  const months=useMemo(()=>[...new Set(ledger.map(r=>r.date.slice(0,7)))].sort().reverse(),[ledger]);
  const periodRows=useMemo(()=>ledger.filter(r=>month==="all"||r.date.startsWith(month)),[ledger,month]);
  const visible=useMemo(()=>periodRows.filter(r=>(!category||r.category===category)&&(!flow||(flow==="income"?r.amount>0:flow==="expense"?r.amount<0:true))),[periodRows,category,flow]);
  const openFlow=(type)=>{setCategory("");setFlow(type==="income"||type==="expense"?type:"");if(type==="count")setPage("transactions")};
  const drillChart=(period)=>{if(/^\d{4}-\d{2}-\d{2}$/.test(period)){setMonth(period.slice(0,7));setPage("transactions");return}if(/^\d{4}-\d{2}$/.test(period))setDrill(period)};
  const nav=[['overview','Overview','⌂'],['cashflow','Cash flow','⌁'],['spending','Spending','◔'],['transactions','Transactions','≡'],['charts','Chart Lab','◎'],['forecast','Forecast','↗'],['budget','Budget','▦']];
  return <div className="app-shell"><header><a className="brand" onClick={()=>setPage("overview")}>ledger<span>ly</span></a><nav>{nav.map(([id,label,icon])=><button key={id} className={page===id?'active':''} onClick={()=>setPage(id)}><i>{icon}</i>{label}</button>)}</nav><div className="header-right"><span>{ledger.length} transactions</span><button className="theme" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?'☀':'☾'}</button></div></header>
    <main><div className="page-title"><div><p className="eyebrow">PERSONAL ANALYTICS</p><h1>{nav.find(n=>n[0]===page)?.[1]}</h1></div><div className="filters">{page==="forecast"?<span className="forecast-basis">Using all imported history</span>:page==="budget"?<span className="forecast-basis">Auto-saved plan · Latest month actuals</span>:<label>Period<select value={month} onChange={(e)=>{setMonth(e.target.value);setDrill("")}}><option value="all">All months</option>{months.map(m=><option key={m} value={m}>{monthName(m)}</option>)}</select></label>}{(category||flow)&&!["forecast","budget"].includes(page)&&<button className="clear" onClick={()=>{setCategory("");setFlow("")}}>Clear filter ×</button>}</div></div>
      {page==='overview'&&<><Kpis rows={periodRows} onFlow={openFlow}/><section className="analytics-grid"><article className="panel timeline-panel"><div className="panel-head"><div><h2>Cash-flow timeline</h2><p>Click a month to see daily activity</p></div><span className="badge">LIVE</span></div><Timeline rows={ledger} drillMonth={drill} onDrill={drillChart} onBack={()=>setDrill("")}/></article><article className="panel category-panel"><div className="panel-head"><div><h2>Spending mix</h2><p>Distribution by category</p></div></div><CategoryChart rows={visible} onSelect={(c)=>{setCategory(c);setPage('transactions')}}/></article></section><Transactions rows={visible.slice(-8)} onOpen={setSelected} title="Recent transactions"/></>}
      {page==='cashflow'&&<><Kpis rows={periodRows} onFlow={openFlow}/><section className="panel full-chart"><div className="panel-head"><div><h2>Income and expense movement</h2><p>Select a period, then choose Income or Expenses to inspect its transactions</p></div></div><Timeline rows={ledger} drillMonth={drill||(month!=="all"?month:"")} onDrill={drillChart} onBack={()=>{setDrill("");setMonth("all")}}/></section><Transactions rows={visible} onOpen={setSelected} title={flow==="expense"?`Expenses · ${month==="all"?"All months":monthName(month)}`:flow==="income"?`Income · ${month==="all"?"All months":monthName(month)}`:`Cash-flow transactions · ${month==="all"?"All months":monthName(month)}`}/><OwnAccountPanel rows={periodRows}/><section className="panel summary-table"><h2>Monthly comparison</h2>{aggregate(ledger).map(([m,v])=><button key={m} onClick={()=>{setMonth(m);setDrill(m)}}><b>{monthName(m)}</b><span className="positive">{euro.format(v.income)}</span><span className="negative">{euro.format(v.expenses)}</span><strong>{euro.format(v.net)}</strong></button>)}</section></>}
      {page==='spending'&&<section className="spending-layout"><article className="panel"><div className="panel-head"><div><h2>Category analysis</h2><p>Select a category to inspect transactions</p></div></div><CategoryChart rows={visible} onSelect={(c)=>setCategory(c)}/></article><Transactions rows={visible.filter(r=>r.amount<0)} onOpen={setSelected} title={category?`${category} spending`:"Expense transactions"}/></section>}
      {page==='transactions'&&<Transactions rows={visible} onOpen={setSelected}/>} 
      {page==='charts'&&<ChartLab rows={periodRows} onOpen={setSelected}/>} 
      {page==='forecast'&&<ForecastPage rows={ledger}/>} 
      {page==='budget'&&<BudgetPage rows={ledger}/>}<ImportPanel onSaved={setLedger}/>
    </main><footer>Ledgerly stores confirmed transactions in this browser. Verify imported rows against the original statement.</footer>
    {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><article className="modal" onClick={(e)=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelected(null)}>×</button><p className="eyebrow">TRANSACTION DETAILS</p><h2>{selected.description}</h2><div className="details"><span>Date<strong>{dayLabel(selected.date)}</strong></span><span>Amount<strong className={selected.amount<0?'negative':'positive'}>{euro.format(selected.amount)}</strong></span><span>Balance<strong>{selected.balance==null?'—':euro.format(selected.balance)}</strong></span><span>Category<strong>{selected.category||'Uncategorized'}</strong></span><span>Source<strong>{selected.sourceFile||'Manual entry'}</strong></span></div></article></div>}
  </div>;
}

createRoot(document.getElementById("root")).render(<App />);
