import React from "react";
import Icon from "./Icon";
import { PAGES, TABS, tabOf, type PageId } from "./meta";

/** iPhone-style tab bar: five labelled tabs, always at the bottom. */
export default function TabBar({ page, onNavigate, badges }: {
  page: PageId; onNavigate: (page: PageId) => void; badges: Partial<Record<PageId, number>>;
}) {
  const active = tabOf(page);
  return (
    <nav className="tabbar" aria-label="Main navigation">
      {TABS.map((id) => {
        const item = PAGES.find((entry) => entry.id === id)!;
        return (
          <button key={id} data-page={item.label} className={active === id ? "active" : ""} onClick={() => onNavigate(id)} aria-current={active === id ? "page" : undefined} aria-label={item.label}>
            <span className="tab-icon">
              <Icon name={item.icon} size={23} />
              {!!badges[id] && <span className="tab-badge">{badges[id]}</span>}
            </span>
            <span className="tab-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
