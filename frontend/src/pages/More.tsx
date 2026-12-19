import React from "react";
import { exportExcel } from "../lib/exporter";
import { CURRENCIES } from "../lib/format";
import { createBackup, downloadFile, parseBackup } from "../lib/storage";
import { useApp } from "../state";
import AppIcon from "../components/AppIcon";
import Icon from "../components/Icon";
import { Segmented } from "../components/ui";

const CURRENCY_NAMES: Record<string, string> = { EUR: "Euro (€)", JPY: "Japanese yen (¥)", USD: "US dollar ($)", GBP: "British pound (£)", CHF: "Swiss franc (CHF)",
  AUD: "Australian dollar (A$)", NZD: "New Zealand dollar (NZ$)", CAD: "Canadian dollar (CA$)" };

/** A grouped list like the iPhone Settings app: everything that is not a main tab. */
export default function More() {
  const app = useApp();
  const { rows, settings, setSettings, theme, setTheme, navigate, openImport, notify } = app;
  const stamp = new Date().toISOString().slice(0, 10);

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      app.restore(backup);
      notify(`Backup restored: ${backup.ledger.length} transactions.`, "success");
    } catch (error) {
      notify((error as Error).message, "error");
    }
  };

  const Row = ({ icon, gradient, title, detail, onClick, trailing = "chevronRight", disabled }: {
    icon: string; gradient: [string, string]; title: string; detail?: string; onClick?: () => void; trailing?: string; disabled?: boolean;
  }) => (
    <button className="list-row" onClick={onClick} disabled={disabled} data-page={title}>
      <AppIcon icon={icon} gradient={gradient} size={32} />
      <span><b>{title}</b>{detail && <small>{detail}</small>}</span>
      <Icon name={trailing} size={17} />
    </button>
  );

  return (
    <div className="more">
      <section className="list-group">
        <h3>Planning</h3>
        <div className="list-card">
          <Row icon="target" gradient={["#5fe3a1", "#11a368"]} title="Budgets" detail="Monthly limits, goals, what-ifs and forecast" onClick={() => navigate("plan")} />
          <Row icon="sparkle" gradient={["#ff8ed1", "#a14ef0"]} title="Ask" detail="“How much did I spend on food last month?”" onClick={() => navigate("ask")} />
        </div>
      </section>

      <section className="list-group">
        <h3>Statements & files</h3>
        <div className="list-card">
          <Row icon="upload" gradient={["#7c8cff", "#4b3fe0"]} title="Add statements" detail="Import PDF bank or card statements" onClick={openImport} trailing="plus" />
          <Row icon="file" gradient={["#4fd16a", "#11902a"]} title="Export to Excel" detail={rows.length ? `${rows.length} transactions, monthly summary and categories` : "Nothing to export yet"} disabled={!rows.length}
            onClick={async () => notify(await exportExcel(rows, `ledgerly-${stamp}.xlsx`))} trailing="download" />
          <Row icon="shield" gradient={["#5aa8ff", "#1f6fd6"]} title="Download backup" detail="Everything in one file — keep it in Files or iCloud Drive" trailing="download"
            onClick={() => { downloadFile(`ledgerly-backup-${stamp}.json`, JSON.stringify(createBackup()), "application/json"); notify("Backup downloaded.", "success"); }} />
          <label className="list-row">
            <input type="file" accept="application/json,.json" hidden onChange={(event) => { restore(event.target.files?.[0]); event.target.value = ""; }} />
            <AppIcon icon="upload" gradient={["#b5bfd1", "#7a8599"]} size={32} />
            <span><b>Restore backup</b><small>Replaces the data on this device</small></span>
            <Icon name="chevronRight" size={17} />
          </label>
        </div>
      </section>

      <section className="list-group">
        <h3>Settings</h3>
        <div className="list-card">
          <div className="list-row static">
            <AppIcon icon="coins" gradient={["#ffd76a", "#f0a020"]} size={32} />
            <span><b>Currency</b><small>Set from your first statement · never converted</small></span>
            <select aria-label="Currency" value={settings.currency || "EUR"} onChange={(event) => { setSettings({ ...settings, currency: event.target.value }); notify(`Amounts are now shown in ${event.target.value}.`, "success"); }}>
              {CURRENCIES.map((code) => <option key={code} value={code}>{CURRENCY_NAMES[code]}</option>)}
            </select>
          </div>
          <div className="list-row static">
            <AppIcon icon={theme === "dark" ? "moon" : theme === "light" ? "sun" : "auto"} gradient={["#39425e", "#161b2e"]} size={32} />
            <span><b>Appearance</b></span>
            <Segmented label="Appearance" value={theme} onChange={setTheme} options={[{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
          </div>
          <Row icon="sliders" gradient={["#a9b4c8", "#5d6880"]} title="More settings" detail="Own accounts, learned rules, demo data, delete all" onClick={() => navigate("data")} />
        </div>
      </section>

      <p className="privacy-note"><Icon name="lock" size={13} /> Everything stays on this device. Statements are read here and never uploaded. Download a backup now and then.</p>
    </div>
  );
}
