# Security Policy

## Security Model

The **Mora Suite** is built with minimal dependencies, zero telemetry, and strict separation between code and user-supplied data:

- **Zero runtime dependencies** in `mora-kana` (Ruby & TypeScript), `mora-speech` client SDKs (Ruby & TypeScript), and `@mora-jp/sim` core.
- **Static, zero-backend playground:** The [Mora Sim Web Playground](https://quintinadam.github.io/mora/) runs 100% client-side in the browser with no accounts, analytics, or external API calls.
- **Local-first `mora-speech` sidecar:** Runs as a non-root user (`uid 1001`) inside Docker with `MORA_NLP_ENGINE=sudachi` (or `mock`) and `MORA_TTS_ENGINE=mock` by default. CORS origins default to empty everywhere (server and Docker Compose) and are opt-in via `MORA_CORS_ORIGINS`.
- **Clean-room BYO data:** No licensed corpora, API keys, or neural voice weights are bundled. User-supplied accent dictionaries are mounted read-only via `MORA_ACCENT_DICT_PATH`.
- **Automated hardening:** Every commit is checked by CI, CodeQL (`javascript-typescript`, `python`, `ruby`), OpenSSF Scorecard, and Dependabot.

## Supported Versions

Only the latest commit on `main` and the most recent tagged `v*.*.*` release receive security fixes.

## Reporting a Vulnerability

Please **do not** open a public issue for security vulnerabilities.

Instead, report privately via **GitHub Security Advisories** (*Security → Advisories → Report a vulnerability*) on [`QuintinAdam/mora`](https://github.com/QuintinAdam/mora/security/advisories). Please include:

1. Affected package(s) (`mora-kana`, `mora-speech` server/SDK, `mora-sim` core/web).
2. Clear description of the vulnerability and potential impact.
3. Minimal reproduction steps or proof-of-concept input (e.g., crafted YAML curriculum, TSV accent line, HTML diff input, or HTTP request).

We will acknowledge reports promptly and coordinate a fix and advisory before public disclosure.
