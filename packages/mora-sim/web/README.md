# Mora Sim Web Playground & Suite Hub

Zero-backend interactive Vite + TypeScript static app powered by `@mora-jp/sim`, built with the **Mora** Japanese-modernist Washi Bone / Sumi Ink design system.

**Live demo:** [https://quintinadam.github.io/mora/](https://quintinadam.github.io/mora/)

## Development

```bash
# Build @mora-jp/sim core first (web depends on file:../core)
pnpm --dir ../core install --frozen-lockfile && pnpm --dir ../core build

pnpm install --frozen-lockfile
pnpm dev
```

## Production Build (GitHub Pages subpath-ready)

```bash
pnpm typecheck
pnpm build
```

Configured with `base: "./"` so the compiled `dist/` directory deploys cleanly to `https://quintinadam.github.io/mora/` or any relative subpath.

## Features

- **Workload Simulator:** Live FSRS-6 (21-parameter) vs SM-2 vs Leitner comparison, burnout threshold band, true retention & cumulative mastery charts with crosshair hover tooltips, custom 21-param weights drawer, custom YAML/JSON curriculum loader, shareable URL hash state, and CSV / JSON / standalone SVG export.
- **Mora Suite Hub:** Suite overview, quickstart copy buttons, interactive `mora-kana` diff preview with non-color-only underlines/badges, and `mora-speech` pitch-accent SVG gallery (*heiban*, *atamadaka*, *nakadaka*, *odaka*).
- **Themes:** Accessible Washi Light and Sumi Dark modes.

## License

MIT — see the repository `LICENSE` file.
