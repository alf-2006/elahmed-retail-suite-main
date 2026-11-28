# Data contract: frontend domain types vs Prisma schema

The project has two data models that must stay aligned:

| Layer | File | Purpose |
| --- | --- | --- |
| Frontend domain | `src/domain/types.ts` | String-literal unions used by the React app and the local (Electron/SQLite) store |
| API server | `server/prisma/schema.prisma` | Prisma enums used by the Express/PostgreSQL backend |

`npm run check:contract` (`scripts/check-domain-contract.mjs`) parses both files and fails when a value exists on one side only. It runs in CI right after the layer-architecture check.

## Shared vocabulary

| Frontend union | Prisma enum | Notes |
| --- | --- | --- |
| `UserRole` | `UserRole` | The local model keeps the legacy values `user` and `super_admin`; they map to `employee` and `owner` when syncing to the server. |
| `PaymentMethod` | `PaymentMethod` | Identical values (`cash`, `card`, `split`). |
| `StockMovementType` | `StockMovementType` | Identical values (`sale`, `return`, `manual_adjustment`, `import`, `correction`). |

## Not yet mirrored (local-only concepts)

`ProductSource`, `ProductCondition`, `ExpenseCategory`, `DamagedItemCategory`, `BatchInventoryType` and the per-section item types exist only in the local model. When they gain server-side counterparts, add them to `MAPPING` in the check script so drift is caught automatically.

## Adding a new value

1. Add it to the Prisma enum **and** create the matching migration.
2. Add the same literal to the frontend union.
3. Run `npm run check:contract` — CI will also run it.
4. If the value is intentionally local-only, register it as a `legacy` alias in the script with a comment explaining the mapping.
