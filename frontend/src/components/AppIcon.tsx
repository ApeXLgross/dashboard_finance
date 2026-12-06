import React from "react";
import Icon from "./Icon";
import { metaFor } from "./meta";

/** iPadOS-style app icon: a gradient squircle with a glossy top highlight. */
export default function AppIcon({ icon, gradient, size = 44, className = "" }: { icon: string; gradient: readonly [string, string] | readonly string[]; size?: number; className?: string }) {
  return (
    <span
      className={`app-icon ${className}`}
      style={{ width: size, height: size, background: `linear-gradient(160deg, ${gradient[0]}, ${gradient[1]})` }}
      aria-hidden="true"
    >
      <Icon name={icon} size={Math.round(size * 0.52)} strokeWidth={2.1} />
    </span>
  );
}

export function CategoryIcon({ category, size = 38 }: { category?: string; size?: number }) {
  const meta = metaFor(category);
  return <AppIcon icon={meta.icon} gradient={meta.gradient} size={size} />;
}
