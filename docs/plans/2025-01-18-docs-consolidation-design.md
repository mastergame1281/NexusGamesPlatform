# Documentation Consolidation Design

## Goal

Clean up and consolidate ~180 scattered markdown files into a centralized, organized documentation structure generated from current code.

## New Structure

```
docs/
├── architecture/
│   ├── OVERVIEW.md              # Platform high-level architecture
│   ├── DATA_FLOW.md             # How data moves between services
│   ├── MULTI_TENANCY.md         # Tenant isolation design
│   └── SECURITY.md              # Auth, encryption, API security
│
├── api-reference/
│   ├── AUTH_SERVICE.md          # Auth endpoints
│   ├── BONUS_ENGINE.md          # Bonus/promotions API
│   ├── CASINO_ENGINE.md         # Game launch, sessions
│   ├── MONEY_MATRIX.md          # Payments, wallets
│   ├── PARTNER_MATRIX.md        # Affiliate API
│   └── GAMMATRIX_CORE.md        # Player management
│
├── deployment/
│   ├── KUBERNETES.md            # K8s manifests, kubectl commands
│   ├── AZURE.md                 # ACR, AKS setup
│   └── LOCAL_DEVELOPMENT.md     # Running locally
│
├── compliance/
│   ├── PCI_DSS.md               # Payment card security
│   ├── GDPR.md                  # Data privacy
│   ├── KYC_AML.md               # Identity verification
│   └── RESPONSIBLE_GAMING.md    # Player protection
│
├── integrations/
│   ├── GAME_PROVIDERS.md        # GSC, Evolution, etc.
│   └── PAYMENT_PROVIDERS.md     # Payment gateway integrations
│
├── services/
│   └── [one page per agent]     # Purpose, config, key endpoints
│
└── _archive/                    # Old docs preserved here
```

## Migration Steps

### Step 1: Create new folder structure
Create all new directories under `docs/`.

### Step 2: Archive old docs
Move to `docs/_archive/`:
- All files from `doc/` (6 files)
- All existing files from `docs/` (except new folders)
- Root-level test reports (11 files)
- Scattered docs from `agents/*/docs/`
- Prompt files from `docs/prompts/`

### Step 3: Keep service READMEs
Each `agents/*/README.md` stays in place as entry point for that service.

### Step 4: Generate fresh documentation
Scan current code to create accurate docs:

| Document | Source |
|----------|--------|
| `architecture/OVERVIEW.md` | `agents/` structure, K8s deployments |
| `architecture/DATA_FLOW.md` | Kafka topics, service calls |
| `architecture/MULTI_TENANCY.md` | Tenant guards, entities |
| `api-reference/*.md` | Controllers, GraphQL resolvers, DTOs |
| `deployment/KUBERNETES.md` | `infrastructure/k8s/` manifests |
| `deployment/AZURE.md` | ACR/AKS configs |
| `compliance/*.md` | Compliance modules in code |
| `integrations/*.md` | Provider configs |
| `services/*.md` | Agent modules, entities |

## Output

~15-20 markdown files, each 200-500 lines, accurate to current codebase.

## Notes

- Old docs archived, not deleted (can reference or remove later)
- Service READMEs remain in `agents/*/` for developer convenience
- All new docs generated from code analysis, not copied from outdated sources
