# ElAhmed Retail Suite

A full retail management suite for an Arabic shop: point of sale, inventory across mobiles, computers, cars and their spare parts, a repair workshop, installments, wallets and shifts, and the reports that tie them together. It runs as a Windows desktop app on a local SQLite database, with a browser fallback and an optional network API.

![Point of sale after a completed sale](assets/pos.png)

![Mobile inventory, captured from the browser build](assets/inventory.png)

![Dashboard, captured from the browser build](assets/dashboard.png)

The point of sale is captured from the desktop build; the inventory and dashboard shots come from the same code built for the web and opened in a browser, with the repository's `sample_backup.json` loaded so the tables have stock in them.

## What this is

A React 18 and TypeScript front end, packaged with Electron, built around a rule the rest of the code follows: money and business logic live in a framework-free domain layer, and nothing in that layer knows about React, SQLite, `localStorage` or HTTP.

That split is the reason this repository can be read. The shop's arithmetic is in `src/domain`: integer piasters instead of floats, FIFO batch allocation as pure functions, sales analytics that filter voided invoices and bucket by date, discount and return rules, installment schedules. Services in `src/services` turn those rules into use cases: complete a sale, print an invoice, back up the shop. The data layer behind them is interchangeable, which is why the same app runs on SQLite inside Electron, on `localStorage` in a browser, and against an Express and Prisma API on a network.

A script enforces the boundaries. `npm run check:architecture` fails a pull request that imports a forbidden layer, so the layering survives past the week it was introduced.

The interface is Arabic and right to left, and the shop's day is the unit everything is organised around: a shift opens, sales and expenses accumulate against it, and closing the shift produces a counted difference.

## Screens

The point of sale, captured from the desktop build right after a completed sale: the receipt panel on the left with its invoice number, the total and the print action, the category rail above the grid, and the shop's navigation on the right because the whole layout is right to left.

Behind it: a dashboard of the day's takings and low stock, the POS screen with barcode search and a suspended-sale tray, inventory per category with sub-categories for new, used, spare parts and accessories, purchase invoices, stocktake, damaged items and transfers, sales and returns with void reasons, maintenance tickets that draw parts from stock, installment plans with schedules and collection reminders, partners, wallets and shift closing, reports, and an admin area for users, roles, backup, diagnostics and the audit log.

## What it includes

**Point of sale.** Barcode or name search, a cart with line discounts and invoice discounts, several payment methods, held and resumed sales, a thermal receipt, and a change calculation that is a pure function rather than a subtraction buried in a component.

**Inventory that fits a real shop.** The same suite carries mobiles, devices, computers, car spare parts and car oils, each with its own sub-inventory for new, used, spare parts and accessories. Batches are consumed FIFO, so the cost of a sold item is the cost of the batch it actually came from. Stocktake, damaged stock and warehouse transfers are separate flows, not edits to a quantity.

**Sales, returns and invoices.** Invoice numbers are stable and sequential. A return references the original sale and snapshots what was sold, so a later price change cannot rewrite history. Voiding needs a reason, and the audit log records it.

**Maintenance.** Repair tickets with a status, parts pulled from inventory at the moment they are used, labour, and a printed receipt for the customer.

**Installments.** A plan per sale with a schedule of payments, a state of active, complete or overdue, and reminders for collection.

**Money and shifts.** Wallets, shift opening and closing, expenses, other revenue, and a closing report that compares counted cash against expected cash.

**Partners.** Customers and suppliers with balances and a movement history, plus supplier payment allocation.

**Reports.** Sales, profit and margin, item performance, date ranges and exports.

**System.** Users, roles and permissions, backup and restore, a diagnostics page, an audit log and settings.

## Architecture

![Architecture](assets/architecture.svg)

The interactive version is [`assets/architecture.html`](assets/architecture.html): open it in a browser and click a box. GitHub renders the SVG above but will not run the script inside the HTML file, so there it downloads instead of running.

```mermaid
flowchart LR
  subgraph UI["UI"]
    Pages["Pages<br/>POS, inventory, maintenance,<br/>installments, reports, admin"]
    Ctx["Contexts and hooks"]
  end
  subgraph UseCases["Use cases"]
    Svc["services<br/>sale, invoice, printer, backup"]
  end
  subgraph Rules["Domain, no framework"]
    Calc["calculations<br/>money, FIFO, analytics"]
    Biz["sale, stock, discount,<br/>returns, installments"]
  end
  subgraph Adapters["Data ports"]
    Repo["repositories and data<br/>localStorage, SQLite, HTTP"]
  end
  subgraph Backends["Backends"]
    Sqlite[("SQLite<br/>in Electron")]
    Ls[("localStorage<br/>in the browser")]
    Api["Express and Prisma<br/>optional"]
  end

  Pages --> Ctx
  Pages --> Svc
  Svc --> Calc
  Svc --> Biz
  Svc --> Repo
  Repo --> Sqlite
  Repo --> Ls
  Repo --> Api
```

The Electron main process owns the window, IPC, the SQLite database and its migrations; `preload.ts` exposes the bridge; the renderer never touches SQL directly. The optional server is a second backend with the same port interfaces, so switching is a configuration decision rather than a rewrite.

## Design map

The palette is a set of HSL custom properties in `src/index.css`, mapped to Tailwind tokens. Two themes with different intentions: warm paper in light, a deep navy in dark, and a teal that is the single colour of action in both.

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--background` | `30 25% 97%` | `215 33% 6%` | Page, warm paper against cool night |
| `--foreground` | `25 30% 12%` | `214 32% 91%` | Body text |
| `--card` | white | `216 22% 15%` | Panels, tables, forms |
| `--primary` | `191 91% 36%` | `189 94% 43%` | Every primary action, focus ring |
| `--secondary` | `30 15% 93%` | `220 23% 13%` | Quiet buttons, chips |
| `--muted` | `30 15% 94%` | `217 22% 18%` | Table headers, disabled rows |
| `--success` | `160 84% 39%` | `160 84% 44%` | Paid, in stock, confirmed |
| `--warning` | `38 92% 50%` | `38 92% 50%` | Low stock, overdue installment |
| `--destructive` | `0 72% 51%` | `0 84% 60%` | Void, delete, write off |

Three decisions sit behind the table. Radius is a generous `1rem`, which is why the cards read as soft panels rather than tables. The dark theme is not the light theme dimmed: it has its own hex values, commented in the stylesheet against a design-token set, with `#0a0e14` for the page and `#1e2530` for a card. And the primary stays teal in both themes, shifted from `36%` to `43%` lightness so it holds contrast on the dark background instead of glowing.

Type is Cairo, weights 300 to 800 from Google Fonts, which carries Arabic and Latin in one family so numbers inside Arabic labels do not change shape. Motion is a small set of keyframes in the same stylesheet, fade, slide, scale, shimmer, float and pulse, used for panel entry and for the pulse on a live total rather than decoration.

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 18, TypeScript 5.8 in strict mode, Vite 5, Tailwind, shadcn/ui on Radix |
| Data on the client | TanStack Query, React Router, Recharts, `xlsx`, `jspdf`, `jsbarcode`, `fuse.js` |
| Desktop | Electron 33, `better-sqlite3`, `electron-builder` with NSIS and portable targets |
| Tests | Vitest for units and storage persistence, Playwright for end to end |
| Optional server | Express, Prisma, PostgreSQL, JWT |

## Run it

```bash
npm install
npm run dev          # Vite plus Electron, with reload
npm run build:web    # browser build into dist/, localStorage instead of SQLite
```

The browser build is the quickest way to see the app: it needs no native module, and the data layer falls back to `localStorage` on its own.

Before pushing:

```bash
npm run typecheck && npm run check:architecture && npm run lint && npm test
```

For the Windows installer:

```bash
npm run dist:win     # NSIS installer and a portable build
```

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection for the optional server, assembled from the `DB_*` values |
| `JWT_SECRET` | Token signing for the optional server |
| `VITE_LICENSE_SECRET` | Signing secret for the licence check, injected at build time and never committed |
| `SENTRY_DSN` | Error reporting, optional |
| `GRAFANA_*`, `PROMETHEUS_PORT` | Monitoring stack from `docker-compose.yml`, optional |

Copy `.env.example` for the full list. The desktop app itself needs no environment file: SQLite is created on first launch.

## Repository layout

```
src/domain/          money, FIFO, analytics, sale, stock, discount, returns
src/services/        use cases: sale checkout, invoices, printing, backup
src/data/            ports and adapters: localStorage, SQLite bridge, HTTP
src/repositories/    repository interfaces
src/pages/           POS, inventory per category, maintenance, installments,
                     reports, admin, settings
src/rbac/            roles and permissions
electron/            main process, IPC, SQLite, migrations
server/              optional Express and Prisma API with its own tests
docs/                data contract, guides, QA checkpoints
```

## Where it runs

There is no hosted demo: it is a desktop program for a shop counter, built with `npm run dist:win`. The web build exists for development and for shops that want to try it in a browser first, and the optional server exists for a shop that wants several counters against one database.
