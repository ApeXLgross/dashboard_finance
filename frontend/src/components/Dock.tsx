import React from "react";
import AppIcon from "./AppIcon";
import Icon from "./Icon";
import { PAGES, type PageId } from "./meta";

/** Floating glass dock with iPad-style app icons, magnification on hover, and an active dot. */
export default function Dock({ page, onNavigate, theme, onTheme, badges }: {
  page: PageId; onNavigate: (page: PageId) => void; theme: string; onTheme: () => void; badges: Partial<Record<PageId, number>>;
}) {
  const themeIcon = theme === "dark" ? "moon" : theme === "light" ? "sun" : "auto";
  return (
    <nav className="dock glass" aria-label="Main navigation">
      {PAGES.map((item) => (
        <button key={item.id} className={`dock-item ${page === item.id ? "active" : ""}`} onClick={() => onNavigate(item.id)} aria-current={page === item.id ? "page" : undefined} aria-label={item.label}>
          <span className="dock-label">{item.label}</span>
          <AppIcon icon={item.icon} gradient={item.gradient} size={52} />
          {!!badges[item.id] && <span className="dock-badge">{badges[item.id]}</span>}
          <i className="dock-dot" />
        </button>
      ))}
      <span className="dock-divider" />
      <button className="dock-item" onClick={onTheme} aria-label={`Theme: ${theme}`}>
        <span className="dock-label">Theme: {theme}</span>
        <span className="app-icon theme-icon" style={{ width: 52, height: 52 }}><Icon name={themeIcon} size={26} /></span>
      </button>
    </nav>
  );
}
