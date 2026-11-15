import React, { useEffect, useMemo, useState } from "react";
import type { BudgetItem, BudgetPlan, Transaction } from "./types";
import "./budget.css";

const STORAGE_KEY="ledgerly-budget-plan-v1";
const euro=new Intl.NumberFormat("en-DE",{style:"currency",currency:"EUR"});
const DEFAULT_NAMES=["Rent", "Groceries", "Insurance", "SIM & Mobile", "Transport", "Dining", "Uncategorized"];

function classify(row: Transaction) {
  const text=`${row.description} ${row.category||""}`.toLowerCase();
  if(/miete|rent|studierendenwerk|housing/.test(text))return "Rent";
  if(/aldi|rewe|edeka|lidl|penny|netto|kaufland|grocery|groceries|supermarkt/.test(text))return "Groceries";
  if(/versicherung|insurance/.test(text))return "Insurance";
  if(/sim|mobile|mobilfunk|drillisch|telekom|vodafone|o2/.test(text))return "SIM & Mobile";
  if(/transport|bahn|bus|ticket|train/.test(text))return "Transport";
  if(/dining|restaurant|cafe|mensa|lieferando|wolt/.test(text))return "Dining";
  return row.category&&row.category!=="Income"?row.category:"Uncategorized";
}

function defaultPlan(rows: Transaction[]): BudgetPlan {
  const months=[...new Set(rows.map(r=>r.date.slice(0,7)))].sort(); const sourceMonth=months.at(-1)||""; const scoped=sourceMonth?rows.filter(r=>r.date.startsWith(sourceMonth)):rows;
  const actuals=scoped.filter(r=>r.amount<0).reduce<Record<string,number>>((all,row)=>{const name=classify(row);all[name]=(all[name]||0)+Math.abs(row.amount);return all},{});
  const names=[...new Set([...DEFAULT_NAMES,...Object.keys(actuals)])];
  return {income:scoped.filter(r=>r.amount>0).reduce((s,r)=>s+r.amount,0),savingsTarget:0,sourceMonth,items:names.map((name,index)=>({id:`default-${index}`,name,actual:actuals[name]||0,planned:actuals[name]||0,removable:!DEFAULT_NAMES.includes(name)}))};
}

function loadPlan(rows: Transaction[]): BudgetPlan {
  try {const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");if(saved?.items)return saved;} catch {}
  return defaultPlan(rows);
}

export default function BudgetPage({rows}:{rows:Transaction[]}) {
  const [plan,setPlan]=useState<BudgetPlan>(()=>loadPlan(rows)); const [newName,setNewName]=useState("");
  useEffect(()=>localStorage.setItem(STORAGE_KEY,JSON.stringify(plan)),[plan]);
  const totals=useMemo(()=>{const expenses=plan.items.reduce((s,item)=>s+(Number(item.planned)||0),0);const remaining=plan.income-expenses;return{expenses,remaining,afterSavings:remaining-plan.savingsTarget,reduction:Math.max(0,plan.savingsTarget-remaining)}},[plan]);
  const updateItem=(id:string,field:"name"|"planned",value:string)=>setPlan(current=>({...current,items:current.items.map(item=>item.id===id?{...item,[field]:field==="planned"?Number(value):value}:item)}));
  const addItem=()=>{const name=newName.trim();if(!name)return;setPlan(current=>({...current,items:[...current.items,{id:crypto.randomUUID(),name,planned:0,actual:0,removable:true}]}));setNewName("")};
  const refreshActuals=()=>{const fresh=defaultPlan(rows);setPlan(current=>({...fresh,income:current.income||fresh.income,savingsTarget:current.savingsTarget,items:fresh.items.map(item=>{const existing=current.items.find(old=>old.name===item.name);return existing?{...item,planned:existing.planned,removable:existing.removable}:item}).concat(current.items.filter(item=>!fresh.items.some(f=>f.name===item.name)))}))};
  return <><section className="budget-summary"><article><span>Monthly income</span><strong>{euro.format(plan.income)}</strong></article><article><span>Planned expenses</span><strong>{euro.format(totals.expenses)}</strong></article><article><span>Money remaining</span><strong className={totals.remaining<0?"negative":"positive"}>{euro.format(totals.remaining)}</strong></article><article><span>After savings target</span><strong className={totals.afterSavings<0?"negative":"positive"}>{euro.format(totals.afterSavings)}</strong></article></section>
    <section className="panel budget-sheet"><div className="panel-head"><div><p className="eyebrow">MONTHLY CALCULATOR</p><h2>Budget worksheet</h2><p>Values save automatically. Actual amounts come from {plan.sourceMonth||"the latest imported month"}.</p></div><button className="clear" onClick={refreshActuals}>Refresh actuals</button></div>
      <div className="budget-controls"><label>Income<input type="number" step="0.01" value={plan.income} onChange={e=>setPlan({...plan,income:Number(e.target.value)})}/></label><label>Savings target<input type="number" step="0.01" value={plan.savingsTarget} onChange={e=>setPlan({...plan,savingsTarget:Number(e.target.value)})}/></label><div><span>Reduction needed</span><strong className={totals.reduction>0?"negative":"positive"}>{euro.format(totals.reduction)}</strong></div></div>
      <div className="budget-table"><div className="budget-row budget-head"><span>Expense</span><span>Latest actual</span><span>Planned amount</span><span>Difference</span><span/></div>{plan.items.map(item=><div className="budget-row" key={item.id}><input aria-label="Expense name" value={item.name} onChange={e=>updateItem(item.id,"name",e.target.value)}/><strong>{euro.format(item.actual)}</strong><input aria-label={`${item.name} planned amount`} type="number" step="0.01" value={item.planned} onChange={e=>updateItem(item.id,"planned",e.target.value)}/><strong className={item.planned>item.actual?"negative":"positive"}>{euro.format(item.actual-item.planned)}</strong>{item.removable?<button aria-label={`Remove ${item.name}`} onClick={()=>setPlan(current=>({...current,items:current.items.filter(row=>row.id!==item.id)}))}>×</button>:<span/>}</div>)}</div>
      <div className="add-budget-row"><input value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addItem()} placeholder="Add another expense, e.g. Gym"/><button className="primary" onClick={addItem}>Add expense</button></div>
    </section><section className="budget-guidance panel"><h2>Savings guidance</h2>{totals.reduction>0?<p>Reduce planned expenses by <strong>{euro.format(totals.reduction)}</strong> to reach the {euro.format(plan.savingsTarget)} savings target.</p>:<p>Your plan reaches the savings target and leaves <strong>{euro.format(totals.afterSavings)}</strong> available.</p>}<div className="budget-meter"><i style={{width:`${Math.max(0,Math.min(100,plan.income?totals.expenses/plan.income*100:0))}%`}}/></div><small>{plan.income?Math.round(totals.expenses/plan.income*100):0}% of income is assigned to expenses.</small></section></>;
}
