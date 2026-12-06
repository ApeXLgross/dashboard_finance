# Design system (iPadOS-inspired)

- **Wallpaper.** Four large blurred color blobs drift slowly behind the app (`styles/tokens.css`). Light and dark modes each have their own palette. Motion stops when the system's "reduce motion" setting is on.
- **Glass.** Panels, the top bar, the dock, sheets, and toasts use `.glass`: a semi-transparent surface with a 28px blur, 180% saturation, a thin border, and a top highlight.
- **App icons.** `AppIcon` draws an inline SVG glyph on a squircle with a gradient and a glossy highlight (radius 23%). Every page and every category has its own icon and gradient (`components/meta.ts`). Icons come from `components/Icon.tsx`, so no icon library is needed.
- **Dock.** A floating glass dock at the bottom. Icons magnify on hover, the active page shows a dot, labels appear as tooltips, red badges count alerts and rows to review, and the theme switch (auto, light, dark) is the last item.
- **Motion.** Pages fade in, buttons have a spring press, and sheets and toasts slide in.
- **Charts.** Category colors use the validated 8-slot categorical palette and are fixed per category, never by rank. Other and Uncategorized are neutral gray. Lines are thin (2.5px), grids are muted, and the timeline shows a crosshair tooltip. Forecast bars are hatched.
- **Theme.** `auto` follows the operating system. The choice is stored per browser.
