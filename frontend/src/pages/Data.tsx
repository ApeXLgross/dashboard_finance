import React, { useState } from "react";
import { exportExcel } from "../lib/exporter";
import { CURRENCIES } from "../lib/format";
import { createModelFile, parseModelFile } from "../lib/ml/modelFile";
import { createBackup, downloadFile, parseBackup } from "../lib/storage";
import { useApp } from "../state";
import AppIcon from "../components/AppIcon";
import Icon from "../components/Icon";
import ImportPanel from "../components/ImportPanel";
import { Panel } from "../components/ui";

const readFile = (file: File) => file.text();

export default function Data() {
  const app = useApp();
  const { rows, settings, setSettings, memory, removeMemory, categoryModel, intentModel, importedModel, notify } = app;
  const [account, setAccount] = useState("");
  const [confirmClear, setConfirmClear] = useState("");
  const demoCount = rows.filter((row) => row.demo).length;
  const stamp = new Date().toISOString().slice(0, 10);

  const addAccount = () => {
    const name = account.trim().toLowerCase();
    if (!name || settings.ownAccounts.includes(name)) return;
    setSettings({ ...settings, ownAccounts: [...settings.ownAccounts, name] });
    setAccount("");
    notify(`Payments mentioning “${name}” now count as own-account transfers.`, "success");
  };

  const downloadModel = () => {
    const file = createModelFile(categoryModel, intentModel, memory);
    downloadFile(`ledgerly-model-${stamp}.json`, JSON.stringify(file), "application/json");
    notify("Model file downloaded. Load it on another device to reuse what Ledgerly learned.", "success");
  };

  const loadModel = async (file?: File) => {
    if (!file) return;
    try {
      const model = parseModelFile(await readFile(file));
      app.importModel(model);
      notify(`Model loaded: ${model.stats.categoryExamples} examples, ${model.stats.merchants} merchant rules.`, "success");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  };

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const backup = parseBackup(await readFile(file));
      app.restore(backup);
      notify(`Backup restored: ${backup.ledger.length} transactions.`, "success");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  };

  return (
    <div className="data-grid">
      <div className="span-2"><ImportPanel /></div>

      <Panel eyebrow="EXPORT" title="Excel & backup" subtitle="Your data lives in this browser. Keep a backup file somewhere safe.">
        <div className="action-list">
          <button className="action" onClick={async () => notify(await exportExcel(rows, `ledgerly-all-${stamp}.xlsx`))} disabled={!rows.length}>
            <AppIcon icon="file" gradient={["#4fd16a", "#11902a"]} size={40} />
            <span><b>Export to Excel</b><small>Transactions, monthly summary and categories</small></span>
            <Icon name="download" size={18} />
          </button>
          <button className="action" onClick={() => { downloadFile(`ledgerly-backup-${stamp}.json`, JSON.stringify(createBackup()), "application/json"); notify("Backup downloaded.", "success"); }}>
            <AppIcon icon="shield" gradient={["#5aa8ff", "#1f6fd6"]} size={40} />
            <span><b>Download backup</b><small>Ledger, settings, rules, budgets and goals</small></span>
            <Icon name="download" size={18} />
          </button>
          <label className="action">
            <input type="file" accept="application/json,.json" hidden onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ""; }} />
            <AppIcon icon="upload" gradient={["#b5bfd1", "#7a8599"]} size={40} />
            <span><b>Restore backup</b><small>Replaces the data in this browser</small></span>
            <Icon name="chevronRight" size={18} />
          </label>
        </div>
      </Panel>

      <Panel eyebrow="ON-DEVICE AI" title="Model file" subtitle="Everything Ledgerly learned, as one downloadable file (a safe JSON version of a pickle — it contains only numbers and words, never code).">
        <div className="model-stats">
          <div><strong>{Math.round(categoryModel.documents)}</strong><span>training examples</span></div>
          <div><strong>{categoryModel.classes.length}</strong><span>categories learned</span></div>
          <div><strong>{Object.keys(memory).length}</strong><span>merchant rules</span></div>
          <div><strong>{intentModel.classes.length}</strong><span>question types</span></div>
        </div>
        <div className="action-list">
          <button className="action" onClick={downloadModel}>
            <AppIcon icon="brain" gradient={["#ff8ed1", "#a14ef0"]} size={40} />
            <span><b>Download model file</b><small>ledgerly-model-{stamp}.json</small></span>
            <Icon name="download" size={18} />
          </button>
          <label className="action">
            <input type="file" accept="application/json,.json" hidden onChange={(e) => { loadModel(e.target.files?.[0]); e.target.value = ""; }} />
            <AppIcon icon="upload" gradient={["#9c86ff", "#5b3fd8"]} size={40} />
            <span><b>Load model file</b><small>{importedModel ? `Loaded ${new Date(importedModel.createdAt).toLocaleDateString()} · merged with local learning` : "Adds its knowledge to the local model"}</small></span>
            <Icon name="chevronRight" size={18} />
          </label>
          {importedModel && <button className="button ghost small" onClick={() => { app.removeImportedModel(); notify("Loaded model removed."); }}><Icon name="close" size={14} />Remove loaded model</button>}
        </div>
      </Panel>

      <Panel eyebrow="CURRENCY" title="Ledger currency" subtitle="All amounts are shown in this currency. It is set automatically from your first statement; amounts are never converted.">
        <div className="add-row">
          <select aria-label="Currency" value={settings.currency || "EUR"} onChange={(e) => { setSettings({ ...settings, currency: e.target.value }); notify(`Amounts are now shown in ${e.target.value}.`, "success"); }}>
            {CURRENCIES.map((code) => <option key={code} value={code}>{{ EUR: "Euro (€)", JPY: "Japanese yen (¥)", USD: "US dollar ($)", GBP: "British pound (£)", CHF: "Swiss franc (CHF)" }[code]}</option>)}
          </select>
        </div>
      </Panel>

      <Panel eyebrow="TRANSFERS" title="Your own accounts" subtitle="Money moved to these accounts is a transfer — not income or spending. Matching is by name in the description.">
        <form className="add-row" onSubmit={(e) => { e.preventDefault(); addAccount(); }}>
          <input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="e.g. savings account, broker name, your name" aria-label="Account name" />
          <button className="button primary small" type="submit"><Icon name="plus" size={14} />Add</button>
        </form>
        <div className="tag-list">
          {settings.ownAccounts.length ? settings.ownAccounts.map((name) => (
            <span key={name} className="tag">{name}<button aria-label={`Remove ${name}`} onClick={() => setSettings({ ...settings, ownAccounts: settings.ownAccounts.filter((item) => item !== name) })}><Icon name="close" size={12} /></button></span>
          )) : <span className="muted">No accounts yet.</span>}
        </div>
      </Panel>

      <Panel eyebrow="LEARNED" title="Merchant rules" subtitle="Created when you change a category. New imports from these merchants get your category automatically.">
        {Object.keys(memory).length ? (
          <div className="rule-list">
            {Object.entries(memory).sort().map(([key, category]) => (
              <div key={key}><span>{key}</span><Icon name="chevronRight" size={14} /><b>{category}</b><button className="icon-button" aria-label={`Forget ${key}`} onClick={() => removeMemory(key)}><Icon name="close" size={14} /></button></div>
            ))}
          </div>
        ) : <p className="muted">No rules yet — edit a transaction's category to teach Ledgerly.</p>}
      </Panel>

      <Panel eyebrow="DEMO" title="Fictional demo data" subtitle="Six months of made-up transactions to try every feature. Clearly marked and removable.">
        <div className="sheet-actions start">
          <button className="button primary small" onClick={app.loadDemo} disabled={demoCount > 0}><Icon name="sparkle" size={14} />Load demo data</button>
          <button className="button ghost small" onClick={app.removeDemo} disabled={!demoCount}><Icon name="trash" size={14} />Remove {demoCount || ""} demo rows</button>
        </div>
      </Panel>

      <Panel eyebrow="DANGER ZONE" title="Delete all data" subtitle="Removes transactions, rules, budgets, goals and the loaded model from this browser. Download a backup first.">
        <div className="add-row">
          <input value={confirmClear} onChange={(e) => setConfirmClear(e.target.value)} placeholder='Type "delete" to confirm' aria-label="Confirm deletion" />
          <button className="button danger small" disabled={confirmClear.trim().toLowerCase() !== "delete"} onClick={() => { app.clearEverything(); setConfirmClear(""); notify("All Ledgerly data was deleted from this browser."); }}>
            <Icon name="trash" size={14} />Delete everything
          </button>
        </div>
      </Panel>
    </div>
  );
}
