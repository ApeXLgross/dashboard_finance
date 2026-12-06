import React, { useEffect } from "react";
import Icon from "./Icon";

export function Panel({ title, subtitle, eyebrow, actions, children, className = "" }: {
  title?: React.ReactNode; subtitle?: React.ReactNode; eyebrow?: string; actions?: React.ReactNode; children?: React.ReactNode; className?: string;
}) {
  return (
    <section className={`glass panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2>{title}</h2>}
            {subtitle && <p className="subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string; icon?: string }[]; onChange: (value: T) => void; label: string;
}) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} role="tab" aria-selected={value === option.value} className={value === option.value ? "active" : ""} onClick={() => onChange(option.value)}>
          {option.icon && <Icon name={option.icon} size={15} />}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon = "sparkle", children }: { icon?: string; children: React.ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={26} />
      <p>{children}</p>
    </div>
  );
}

export function Sheet({ title, onClose, children, wide = false, locked = false }: {
  title: React.ReactNode; onClose: () => void; children: React.ReactNode; wide?: boolean;
  /** When true, tapping outside or pressing Escape does not close it (e.g. unsaved import rows). */
  locked?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !locked && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, locked]);
  return (
    <div className="sheet-backdrop" onClick={() => !locked && onClose()}>
      <article className={`glass sheet ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
        </header>
        <div className="sheet-body">{children}</div>
      </article>
    </div>
  );
}

export function ProgressRing({ value, size = 64, stroke = 7, tone = "accent", children }: { value: number; size?: number; stroke?: number; tone?: string; children?: React.ReactNode }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div className={`ring tone-${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} className="ring-track" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} className="ring-value" strokeWidth={stroke} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - clamped)} />
      </svg>
      <span>{children}</span>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle-track"><i /></span>
      <span>{label}</span>
    </label>
  );
}

export function Stat({ label, value, tone, hint, icon }: { label: string; value: React.ReactNode; tone?: "positive" | "negative"; hint?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-label">{icon}{label}</span>
      <strong className={tone || ""}>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}
