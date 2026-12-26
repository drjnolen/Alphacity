# Alpha City website review

The local production build passed. All 24 routes loaded at desktop and phone widths in an isolated Edge profile. The checks covered page startup, layout, missing local files, script policy violations and selected interactive flows. The browser tests used synthetic balances for gated pages and blocked external page requests. No live transfers, wallet signatures, API billing or deployments were performed.

## Remaining issues and deployment checks

- **Dependency checks** — The main site and Climb returned zero npm advisories. The separate LP Share worker is outside the scope of this patch.
- **Access control** — The Tools and Secrets checks control what the browser displays. Their cache and public HTML cannot protect confidential data. Require authenticated server-side authorization for any private data or paid operation. The [analysis proxy](../api/openai-proxy/README.md) limits request size, rate and output, but has no wallet authentication or global spend cap.
- **Deployment settings** — The checked-in Climb leaderboard and Intel data endpoints are empty. Sluice V2 also needs its package and oracle settings from deployment variables. Confirm these values and the analysis rate-limit binding before relying on those services. The [deployment guide](deployment.md) explains how the separate workflows fit together.
- **External integrations** — Real wallet providers, live Sui execution, Telegram verification, external charts, shop destinations and production services still require live acceptance checks. This review did not audit Move contracts or perform a penetration test.

## Changes by route

| Routes | Main findings and fixes |
| --- | --- |
| `/` | Replaced all four portraits and the project scene. The browser selects a combined 196–755 KB of WebP images from 14.34 MB of supplied PNGs. The scene loads lazily at its full aspect ratio. Added mobile navigation state and Escape handling. |
| `/tools/`, `/secrets/` | Count all stake pages, discard late responses after account changes, recover from cancelled connections and restrict automatic redirects to the gated routes. Fixed hidden-state styling on Secrets. |
| `/districts/`, `/construct/` | Share incremental event reads. Districts avoids unused stake queries and pauses while hidden. Construct keeps selection focus and identifies sample data when offline. |
| `/staking/`, `/swap/` | Guard concurrent submissions, preserve position buttons during countdowns and validate amounts. Simulate swap balance changes and compare them with the reviewed quote before requesting a signature. |
| `/pay/`, `/pay/request/`, `/sluice/` | Scope polling to the current wallet, handle zero-decimal amounts, tighten payment request validation and preserve Sluice links through indexer outages. |
| `/lpshare/` | Checked that the existing dashboard still loads from the staged site. No changes to the dashboard or its local worker. |
| `/airdrop/`, `/alchemy/` | Fixed CSV handling and stale token or NFT selections. Check execution receipts and avoid presenting uncertain submissions as confirmed. |
| `/launchpad/`, `/launchpad/operator/` | Fixed media verification and narrow-screen table overflow. Shared bounded media signature reads. Tested both export flows with local example data. |
| `/mint/`, `/mint2/` | Checked execution status before reporting a mint. Suspended background animation when hidden. Removed the retired Launchpad mint client and its build task. |
| `/intel/`, `/predict/` | Limited proxy requests and added a sandboxed chart with a fallback link. Guarded stale portfolio results and rejected expired or imprecise prediction entries. |
| `/climb/`, `/asunder/`, `/venture/` | Validated leaderboard sign-in messages, checked saved game data and prevented overlapping combat turns and stale rewards. |
| `/merch/`, `/verify/` | Restricted destination links, improved keyboard navigation and rejected stale wallet signatures. |

## Shared infrastructure and verification

The connector uses one canonical session with one-time legacy migration. The old storage interception code and unused global fetch bridge are gone. Pages stages public files separately from worker code, development dependencies and tests. The final script policies on Intel and Predict use hashes calculated after endpoint substitution. The remaining routes use external scripts. The standalone LP Share dashboard is copied unchanged.

The [build guide](../BUILDING.md) lists the commands. The final run passed 381 website and service tests and 127 Climb tests. Browser checks also exercised the five responsive images, mobile navigation, Secrets visibility, swap simulations, Venture combat, and Launchpad imports, drafts, exports and mobile dialogs.
