# Editorial AI Ontology

A practitioner tool that maps AI applicability across an editorial workflow, instantiating concepts from the MIT Sloan deep ontology of work activities.

**Paper reference.** Cai, A., YeckehZaare, I., Sun, S., Charisi, V., Wang, X., Imran, A., Laubacher, R., Prakash, A., & Malone, T. W. (2026). *Where can AI be used? Insights from a deep ontology of work activities.* MIT Center for Collective Intelligence. [arXiv:2603.20619](https://arxiv.org/abs/2603.20619).

**See also.** [`editorial-ai-tool`](https://github.com/thebradking/editorial-ai-tool) — the v1 prototype this work evolved from. v1 is a lightweight workflow tagger; this repo (v2) operationalizes the paper's framework with inheritance, scenario planning, multi-typed risk, and per-activity evidence.

## What this adds over v1

Each editorial activity now has:

- A **parent generic activity** (Write, Edit, Decide, etc.) that sits in the paper's Think/Do/Interact taxonomy, with applicability/mode/risk defaults that descendants inherit
- A **per-field inheritance toggle** so any descendant can override its parent on a specific property
- **Multi-typed risks** drawn from Section 3.2's risk categories (misinformation, dangerous knowledge, undisclosed influence, accountability) plus comms-specific ones (brand voice, rights clearance, privacy)
- An **opportunity type** field (technical / economic / unrecognized) from Section 3.1
- **Evidence** — specific AI tools that perform the activity today
- **Prerequisites** linking activities into a directed workflow
- **Scenario planning** (Section 3.3) — flip a switch like "what if AI video matures?" and watch the change ripple through every descendant that inherits

A full concept-to-feature mapping against the paper is available on request.

## File structure

```
.
├── editorial-ai-tool-v2.json    ← the data (workflows, activities, generics, scenarios)
├── src/
│   ├── App.jsx                  ← the React UI
│   └── main.jsx
├── index.html
├── package.json
├── vite.config.js
└── .github/workflows/deploy.yml ← auto-deploy on push to main
```

**The JSON is the source of truth.** The app imports it at build time. To change seed data, edit the JSON file and rebuild — no code changes needed.

## Run locally

```bash
npm install
npm run dev
```

Opens at `http://localhost:5173/editorial-ai-tool/`.

## Build for production

```bash
npm run build
npm run preview
```

## Deployment

A GitHub Actions workflow (`.github/workflows/deploy.yml`) builds and deploys to GitHub Pages on every push to `main`. To enable:

1. Push this repo to GitHub
2. Go to **Settings → Pages**
3. Under **Source**, select **GitHub Actions**
4. Push to `main` (or trigger the workflow manually)

The site will be live at `https://<your-username>.github.io/editorial-ai-ontology/`.

If you rename the repo, update `base` in `vite.config.js` to match.

## Data schema

See the `schema` field inside `editorial-ai-tool-v2.json` for full field-by-field documentation. Brief overview:

**Activities** sit inside workflows and inherit from generic activities. Key fields:

| Field | Type | Notes |
|---|---|---|
| `activity` | string | Verb-object pair per Section 6.2.1 atomicity principle |
| `parent` | string | Key into `taxonomy` |
| `applicability` | enum | `none` / `emerging` / `available` / `commoditized` |
| `mode` | enum | `human` / `augmentation` / `either` / `automation` |
| `inherited` | object | Per-field flags: when `true`, value comes from parent |
| `riskTypes` | array | `[{ type, severity }]` |
| `opportunityType` | enum | `none` / `technical` / `economic` / `unrecognized` |
| `evidence` | array | Names of AI tools that perform this activity |
| `prerequisites` | array | Activity IDs this one depends on |

**Generics** (the `taxonomy` object) act as parents that provide defaults:

| Field | Type |
|---|---|
| `domain` | `Think` / `Do` / `Interact` |
| `subdomain` | `Create information` / `Modify information` / `Transfer information` / `Decide` / `Investigate` / `Delegate` |
| `applicability`, `mode`, `riskTypes` | inherited by descendants |

**Scenarios** apply overrides at runtime — flipping a generic's applicability to test how a future AI capability would propagate.

## License

Choose your own. The MIT Sloan paper and its ontology are separately licensed by their authors.
