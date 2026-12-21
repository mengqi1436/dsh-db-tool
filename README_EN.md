# dsh-db-tool

English | [简体中文](README.md)

A DSH host plugin. Operate databases safely from chat: nine databases, project-scoped fine-grained grants, dangerous-operation confirmation, full audit logging, plus a right-sidebar admin console and SQL console.

## Feature flow

The full path of one database operation, from entry point to audit record — both entries (chat tool and right sidebar) share one set of semantics and must pass through two gates: project-scoped authorization and statement-level risk classification.

![dsh-db-tool feature flow](assets/feature-flow.png)

[Open the interactive version](assets/feature-flow.html) — supports zoom, pan, path highlighting, and source-evidence inspection per node.

> Questions or suggestions? [Open an issue](https://github.com/mengqi1436/dsh-db-tool/issues/new/choose).

---

## Supported databases

| Category | Databases |
| --- | --- |
| Relational | MySQL, PostgreSQL, GaussDB, SQLite, Oracle, Dameng DM, SQL Server |
| NoSQL | Redis, MongoDB |

Connections, metadata browsing, queries and previews cover all nine databases. Data transfer is layered by capability: eight kinds (MySQL / PostgreSQL / GaussDB / SQLite / MongoDB / Oracle / Dameng / SQL Server) transfer natively table-to-table, while Redis takes part through the fixed envelope table `__redis_keys`. Redis keyspace fidelity beyond that is out of scope (stream consumer groups, cross-version `DUMP`, logical databases `dbN`).

Dialect differences are handled inside the adapters; the upper layers see a uniform `?` placeholder and a standard result set.

---

## Core capabilities

### Model tool `DatabaseManager`

One tool with several actions, reducing ambiguity in tool selection:

| action | Purpose |
| --- | --- |
| `list_connections` | List available connections (no credentials) |
| `query` | Run a read-only query, return columns and rows |
| `execute` | Run a write statement; dangerous operations need confirmation |
| `schema` | Inspect database / table / column structure |
| `preview` | Preview table data (paged, up to 50 rows per page) |
| `run_script` | Run a script in the sandbox, calling `db.query` / `db.execute` repeatedly |

`run_script` isolation boundary: a separate child process plus a `node:vm` sandbox, killed at 60 seconds, with only a restricted `db.{query,execute}` handle injected — no filesystem, no network, no `require`.

### Project-scoped grants (ro / rw)

Grants are stored in three levels (project path → connection → mode) in `grants.json`:

- **ro (read-only)**: queries and browsing allowed, all writes rejected
- **rw (read-write)**: statements, scripts and transactions allowed

An unauthorized project is rejected for every connection. Changing a grant mode (including rw → ro downgrade) invalidates old sessions immediately, no reconnect needed.

On Windows, paths are normalized with NTFS semantics (case-insensitive), so `E:\GitHub\MyApp` and `e:\github\myapp` are the same project.

### Data lock (data scope)

On top of ro / rw, a data scope is configured per "project × connection" (the `dataScope` field in `grants.json`) from the Project grants panel:

- **All data** (default): no lock, behavior identical to unconfigured
- **Read scope configurable per level**: inside the lock, "full data / partial data" is configured per database (`databaseModes`) → schema (`schemaModes`, PostgreSQL / GaussDB / SQL Server only) → table (`tables[].mode`); the table level wins — every table can be opened for full data or restricted to partial data individually
- **Full-data tables**: data browsing supports pagination and totals; free SQL reads (SELECT/WITH, including console and scripts) and Mongo read commands are allowed (writes still go through danger classification)
- **Partial-data tables** (default): at most 50 rows per read, no pagination (`offset` rejected), no total count; the browse UI hides the pager
- **Allowlist and hiding**: objects outside the database/table allowlist never appear in any listing or search result, and access to out-of-scope objects is rejected with `DATA_DENIED`
- **Date filtering**: rows are filtered by a date column (rolling days or absolute from/to); the server folds the window into bound-parameter conditions applied to preview and field filters; rule tables are always partial (a configuration contradicting an explicit full-data mode is rejected)
- **Random sampling**: tables without a date rule are sampled randomly, ≤50 rows per read, frozen per day — repeated reads on the same day return the same sample, preventing enumeration by repeated sampling
- **One gate for AI and sidebar**: the model tool and the panel share the same server-side gate; free SQL reads and Mongo read commands on partial-data and rule tables are always rejected — reads go through the browse path (preview / field filters) only, and a partial-data connection cannot be used as a transfer source; the tool description tells the model that `DATA_DENIED` is a permission boundary that neither confirmation nor retry can bypass
- Scope changes take effect immediately (adapters, console transaction sessions and running transfer tasks are recycled); Redis connections do not support partial data (KV model has no database/table semantics); connections without a schema layer (MySQL / MongoDB / SQLite / Oracle / DM) reject `db.schema`-shaped table keys and `schemaModes`

The data lock is an application-layer gate (same class as the five SQL Server ro gates): for strong isolation of out-of-scope objects, configure a restricted database account on the connection; the row-level constraints apply to the read path, while the rw write channel (such as `INSERT … SELECT`) is outside row-level constraints.

### Dangerous-operation confirmation

DDL, `FLUSHALL`, `dropDatabase` and similar statements return `NEEDS_CONFIRMATION` first instead of executing:

1. The first call returns a pending state with a one-time `challengeId`
2. The `challengeId` is bound to the statement's SHA256, valid for 5 minutes, single use
3. Execution happens only when the user confirms and retries with the same `challengeId`

The chat tool confirms through conversation and the SQL console confirms through a dialog — both paths share the same semantics, and neither can be bypassed.

### Full audit logging

Every execution (including rejected requests) appends one line to `audit.jsonl`: statement, danger level, whether it was confirmed, result and duration. The right sidebar shows it live.

### Data browsing

- Tree expansion: connection → database → schema → table/view
- Four-level tree: connection → database → schema → table
- The tree is filtered by the connected database account's privileges: databases, schemas and tables/views are listed only when at least `SELECT`-able (view-only access still counts); entries without permission are hidden. MySQL / PostgreSQL / GaussDB / SQL Server filter inside the server-side dictionary queries; Oracle / Dameng / MongoDB / Redis / SQLite keep their original visibility scope due to different permission models
- Database filter plus cross-database table-name search (MySQL / PostgreSQL / GaussDB query `information_schema` natively; other kinds fall back to in-memory filtering)
- Table/view structure viewing and data preview; the result grid supports sorting, paging and cell copying
- The pager shows the total row count with first/last page and page-number jump (the total comes from a server-side `COUNT`; Redis is a KV store without row-level paging and keeps prev/next only)
- Per-column filters in data preview (aligned with the Navicat "Filter & Sort" builder layout; content lookup goes through filtering): the filter pane is a toolbar (add condition / apply / clear) plus condition rows, each row = enable checkbox + field dropdown + operator dropdown (contains / equals / comparison / begins with / ends with / is null / is empty / between / in list, each with its negation) + value input + per-row AND/OR dropdown + remove; row connectors are set per row and mixed AND/OR is evaluated with left-associative parentheses; the header funnel adds a condition for the current column quickly (a contains match on one column is the Navicat-style per-column content filter; the former cross-column "search cell content" box was removed — the `/api/preview` `search` parameter and the adapter `searchRows` contract remain for API callers, the browse UI no longer offers it); while filtering, paging and counts follow the matching rows; condition values always go through bound parameters and column names pass identifier validation plus dialect quoting; not supported on Redis
- **Multi-table tabs (Navicat-style)**: clicking a table in the tree opens it as a tab, and several tables can be open at once for side-by-side switching; each tab keeps its own filter conditions, page and loaded data — switching to another table and back restores filter and pagination as they were, with no refetch, and only "Clear filter" or closing the tab resets them (closing discards that table's filter and page; reopening starts fresh); each tab marks its own applied filter count with a ▽N badge; when a table's query is still in flight and you switch away, the response lands in that table's own tab (visible again on return, never overwriting the table you are viewing), so its filtered result is not lost; tabs of connections whose grant is revoked are closed wholesale. Cross-table JOIN queries go through the SQL console
- The breadcrumb row spells out the current position (connection / database[.schema] / table), with the type suffix (views and other non-table objects) and the table comment next to the table name
- **@ database/table/column/row mention**: the @ button is always visible before the name (same order as the in-chat reference chip) — on object-tree database rows and table rows, before the breadcrumb database segment and table name, before structure field names, and before data-preview column names; the database-row / breadcrumb-database @ click inserts that database as an `@database:<connection>/<database>` token; the table-row / breadcrumb-table @ click inserts that table as an `@db:<connection>/<database>[/<schema>]/<table>` token; a column is referenced by **double-clicking its row** in the structure tab or **double-clicking its column header** in the data preview, which inserts `@col:<connection>/<database>[/<schema>]/<table>/<column>` (field rows and column headers carry an equivalent @ button); a row is referenced from the detail bar that opens when **any cell in the data preview is clicked** — its @ button inserts `@row:<connection>/<database>[/<schema>]/<table>/<key-conditions>` (conditions are `column=value` joined by `&`, taken from the primary-key column values — mongo uses `_id`; tables without a primary key, Redis, and rows whose key values are truncated / BLOB offer no row mention). The insertion lands in the chat composer as an official-style reference chip — only `@database` (or `@table` / `@table.column` / `@table.key-conditions`) in the blue reference styling — and is expanded back to the full token for the model at send time through the registered trigger source's codec; hosts without the reference channel degrade to the plain-text token, and the clipboard fallback applies only when the composer refuses an insert mid-submission, with every failure stage logged to the console; all tokens render as dedicated reference chips in conversation text, and the model reads the database, table or column live, or locates the row by its key conditions, through the `DatabaseManager` query / preview / schema actions per the tool guidance

### SQL console

A Navicat-style multi-tab editor in the right sidebar (CodeMirror 6):

- **Multiple tabs**: each tab keeps its own SQL, results and history (50 entries, click to restore)
- **Highlighting and completion**: dialect switches automatically (MySQL / PostgreSQL / SQLite / PL-SQL / T-SQL), with table and column metadata feeding completion
- **Shortcuts**: `Ctrl/Cmd+Enter` runs everything, `Ctrl/Cmd+Shift+Enter` runs the selection
- **Formatting**: sql-formatter per dialect, falling back to the original text when parsing fails
- **Per-statement execution**: the client pre-classifies read and write statements and routes them to the query and execute channels; under an ro grant, write statements are skipped and marked
- **Batch separator `GO`**: supports `GO` and `GO n` (sqlcmd semantics, `GO 0` / `GO 1` both mean once), with a repeat cap of 1000 to prevent amplification
- **Transactions**: under an rw grant you can begin / commit / roll back on a sticky server-side connection; idle sessions roll back automatically after 5 minutes and are audited
- **Result grid**: three-state sorting, 50 rows per page, CSV / JSON export

### Data transfer

Moving table data between databases of the same or different kinds:

- **Write modes**: `insert` (append), `ignore` (skip conflicts), `replace` (overwrite), `truncate` (clear first)
- **Automatic table creation**: generates DDL from the source table structure when the target table is absent
- **Dependency ordering**: when the target schema already has foreign keys, operations are ordered automatically — child tables are dropped/cleared first, parent tables are loaded first; mutually referencing table groups are dropped as a group via each database's official mechanism (their load order is not guaranteed and foreign key conflicts fail as-is); target tables referenced by tables outside the selection fail fast with a clear message on overwrite
- **Paged reads**: ordered cursor (keyset), range, or offset strategies
- **Progress and history**: live progress push plus per-project transfer history
- **Transfer configuration**: saved per project, auto-saved, restored after restart, cleared when a connection becomes invalid
- **Intermediate type model**: heterogeneous columns are normalized to a common intermediate type before mapping to the target column, avoiding point-to-point conversion across nine databases
- **Redis envelope fallback**: Redis participates through the fixed table `__redis_keys` with these six columns

| Column | Meaning |
| --- | --- |
| `key` | Key name |
| `type` | string / hash / list / set / zset / stream, etc. |
| `ttl_ms` | Remaining TTL in milliseconds, 0 when no expiry |
| `encoding` | `OBJECT ENCODING` memory-encoding diagnostic value, unrelated to `payload` serialization |
| `payload` | Value flattened by type, always a UTF-8 JSON string |
| `dump` | `DUMP` RDB serialized bytes, used only by homogeneous Redis via `RESTORE` |

### Connection export / import

Export every connection (including passwords) into a passphrase-encrypted file for cross-machine migration:

- scrypt-derived key plus AES-256-GCM over the whole payload; the file has no plaintext when opened
- Passphrase minimum length 8, enforced server-side
- On import, existing connection ids are skipped and never overwritten; the summary reports imported / skipped / failed

---

## Right sidebar

Registers one tab through the official DSH right sidebar (`@deepseek-ai/dsh-client-ui-sidebar-right`), with no third-party sidebar dependency. The tab contains five panels (bilingual):

| Panel | Purpose |
| --- | --- |
| Connections | Create / edit / delete connections, adaptive card layout, per-connection or one-click connectivity test, export and import |
| Project grants | Tick ro / rw per connection for the current project, and configure the data scope per connection (read scope per database / schema / table: full data or partial data) |
| Data browsing | Tree browsing, search, data preview |
| SQL console | Multi-tab editor, transactions, history, result grid |
| Data transfer | Table-level migration with batch / parallel options and a transfer log |

### Notes

Both are contracts of the official right sidebar and are easily mistaken for plugin defects:

- **With no session selected, the right sidebar shows no database panel.** The official right sidebar keys its layout state by session id; without a session there is no docking surface, hence no entry card or tab — select a session first, then expand the right sidebar.
- **When DSH has exactly one ready entry card, the "+" new-slot cell opens the database tab directly instead of the guide page.** This is the official default-page rule, not a skipped guide page.

---

## Security model

| Layer | Mechanism |
| --- | --- |
| Storage | Passwords and full URLs live in `secrets.json` (0600) and are never returned to the model; connection info returned to the UI is always masked as `***` |
| Authorization | Project-scoped ro / rw allowlist; no grant means rejection |
| Data lock | Per project×connection data-scope allowlist (databases / schemas / tables, with the read scope "full data / partial data" configurable per level, table level wins) plus row-level constraints on partial-data tables (date window / per-day frozen sampling / 50-row cap, no pagination); full-data tables allow pagination and free SQL reads; the AI tool and the sidebar share one server-side gate, violations return DATA_DENIED |
| Statement level | Risk classification (danger / warning / none) plus one-time confirmation |
| Read-only enforcement | MySQL / PostgreSQL use session-level `SET TRANSACTION READ ONLY`; SQL Server degrades to five application-level gates |
| Transport encryption | Plaintext first, upgrading only when the server insists; see "Transport encryption" |
| Model egress | Model tools default to `balanced`: non-sensitive columns in query/preview/run_script results are returned as-is (objects/JSON keep their structure), while built-in sensitive columns (password/phone/email/id_card/bank_card, etc.) default to `***`; per-column token/mask/allow/hide can be configured via rules; `strict` (all values tokenized) and `allowlist` (only explicitly allowed non-sensitive columns) are explicit stricter modes, and `off` requires explicit configuration and is audited; schema default/comment and list_connections metadata are minimized; results are capped by maxRows=200/maxBytes=262144/maxCellChars=4096 |
| Error and log redaction | Connection-string, driver, tool and HTTP error text is redacted (duplicate-key values, failing rows, URL credentials, phone/email/JWT, etc.); before hitting audit.jsonl / transfer-log.jsonl, SQL literals, filter/search values, errors and lastKey are redacted (hashed) with 0600 file permissions (POSIX best-effort) |
| Data-lock residuals | Partial/rule tables reject write-statement `RETURNING`/`OUTPUT` readback; scoped sessions reject `SET`/`RESET`/`ALTER SESSION` state changes; Mongo distinct is truncated to the row cap |
| Downloads | The Oracle Instant Client auto-download only touches hard-coded official `download.oracle.com` https addresses, and only fires when thin mode is rejected by an old server and no usable local client exists; the trust anchor is Oracle CDN TLS, with no extra hash verification |
| Script isolation | Separate child process + vm sandbox + 60-second hard kill + only the db handle injected |

**SQL Server's ro enforcement is weaker than MySQL / PostgreSQL**: SQL Server has no equivalent session-level read-only statement, so under an ro grant five application-level gates apply — first-word allowlist, multi-statement rejection, `SELECT ... INTO` rejection, `WITH ... (INSERT|UPDATE|DELETE|MERGE)` rejection, and `OPENQUERY` / `OPENROWSET` / `OPENDATASOURCE` rejection. This remains application-level interception; for hard isolation, configure a database-side read-only account for the connection.

**Model context and memory boundary**: tool results enter the current session as tool results; the host may persist sessions, generate summaries/titles, and memory plugins may capture user/assistant messages. `dsh-db-tool` blocks raw values through the model egress gateway (tokens default to a 10-minute TTL and are bound to project+connection; grant/connection changes or service disposal revoke them; tokens may only be placed in `params` for bound parameters and are never dereferenced inside SQL text; `dbtok_` must not be written to memory/files). Data lock decides which tables/rows are readable; it is not an output or memory protection. For stronger isolation, combine host/memory policies and least-privilege database accounts.

### Transport encryption

**Connecting first, encrypting only when required.** SQL Server defaults to `encrypt=auto`: connect without encryption first; only when the server **forces encryption** does it upgrade and retry once, trusting the server certificate — one retry, for that reason only, and never when `encrypt` is written explicitly. Dameng behaves the same way: only when the server negotiates an algorithm that the local OpenSSL has dropped (`[6071]`) does it disable transport encryption and retry once.

**Plaintext is the cost of that policy**: SQL Server's `auto` / `encrypt=false` and Dameng's `loginEncrypt=false` all send credentials and results in the clear. Fine on a trusted internal network; for public or untrusted networks, demand encryption explicitly and deal with the certificate or algorithm issues it brings.

---

## Installation

**Runtime requirements**: Node.js ≥ 22 (required by some database drivers); the DSH host must provide the official right sidebar.

```bash
# npm (recommended — pin the current version; @latest falls back to an older release due to release-age checks)
dsh plugin --profile desktop add dsh-db-tool@<version> --registry=https://registry.npmjs.org/

# From GitHub source
dsh plugin --profile web add "dsh-db-tool@github:mengqi1436/dsh-db-tool"

# Local development
dsh plugin --profile web add "link:/path/to/dsh-db-tool"
```

If the `dsh` command is not on PATH in the desktop app, open the menu bar and click **Manage dsh command** to register it. Restart the DSH desktop app after installing.

**About oracledb**: its install script is blocked by pnpm by default, so the first install reports a failure. Click **Allow these scripts and retry** in the DSH plugin installation UI — the script only checks the Node version and prints a banner, and the approval persists in the profile.

**Oracle Instant Client local discovery and auto-download**: when connecting to an old server whose TNS protocol is too low (NJS-138), the plugin tries zero-config options in order — (1) local discovery of an already-installed client, including the OCI bundled inside Navicat's install directory (reusing the client already on the machine — the local equivalent of "the Navicat way" — plus common `C:\oracle` Instant Client locations); (2) the system Instant Client via PATH/LD_LIBRARY_PATH; (3) downloading the 19c basiclite from Oracle's official address (download.oracle.com, no login) into the data directory `oci/`. One download per machine, reused afterwards. Connections that succeeded via Thick are remembered, so after a host restart they connect via Thick first regardless of other connections' order. The auto-download honors the `HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY` environment variables (local-proxy setups). The download path covers platforms for which Oracle publishes a 19c client (Windows / Linux x64, Linux arm64, macOS x64; Apple Silicon has no 19c client and is not covered); Windows needs the VC++ 2017+ runtime installed. Thick mode floors — client version 19, server version 11.2 — are set by the driver and the interoperability matrix; older servers still require a manually provided matching client.

**Where the frontend mounts**: the database panel mounts on DSH's built-in right sidebar; no extra sidebar plugin is needed. `dsh.client.inject` already declares `@deepseek-ai/dsh-client-ui-sidebar-right` as a load prerequisite.

### ZCode plugin form

This repository is also a ZCode plugin: the root-level `marketplace.json` is the local marketplace manifest, and `.zcode-plugin/plugin.json` is the plugin manifest (MCP server name `dsh-db-tool`).

- **Build**: `npm run build:mcp` produces `dist-mcp/` (single-file server bundle, script sandbox worker, driver loader self-check), fully isolated from the DSH-side `dist/`; the `npm pack` payload contains no ZCode-form files.
- **Install**: after building, in ZCode "Settings → Plugins → Add marketplace" pick the root-level `marketplace.json` (market name `dsh-db-tool-market`), then install the `dsh-db-tool` plugin (installation = directory copy, so `dist-mcp/` enters the plugin cache as-is).
- **Launcher path**: the MCP server launch command in `.zcode-plugin/plugin.json` is configured for the publisher's own ZCode installation path (`command` and the first two `args` entries point to the ZCode executable and its CLI entry script). Before installing on another machine or at another ZCode install location, edit these two places to the actual paths, otherwise the MCP server (`DatabaseManager` / `DbToolApi`) cannot start. To locate the local paths: the ZCode installation directory is the directory containing `ZCode.exe` (on Windows, view the full path via the shortcut properties or Task Manager), and the launcher `zcode.cjs` lives under `resources/glm/` in that directory.
- **Capability shape**: the ZCode side is MCP tools + a skill manual, with no right-sidebar panel. Database business operations (query/write/schema/preview/script) go through the `DatabaseManager` tool; connection management and read-only state endpoints go through the `DbToolApi` tool (an allowlisted bridge).
- **Shared data**: the data directory is shared with the DSH form (`<My Documents>/DSH/db-tool`) — connections, credentials and project grants configured once work in both hosts.
- **Grants are not model-facing**: project grants (ro/rw) and the data lock can only be changed in the DSH panel, or by the user editing `grants.json` manually; business operations on an unauthorized project returning `UNAUTHORIZED_PROJECT` is expected behavior.

---

## Data layout

`<My Documents>/DSH/db-tool/` (directory mode 0700; shares its root with the transfer log so users can open it directly):

| File | Contents |
| --- | --- |
| `connections.json` | Connection definitions (`urlSafe` masks passwords as `***`) |
| `secrets.json` | 0600, passwords and full URLs, never returned to the model |
| `grants.json` | Project grants and data locks (normalized path → connId → ro / rw + data scope) |
| `transfer-config.json` | 0600, per-project connection and option config for the transfer page |
| `audit.jsonl` | Append-only audit log, one JSON object per line |
| `oci/` | Auto-downloaded Oracle Instant Client and thick-connection preference marker (for Thick connections to old servers; delete the directory any time — the next connection re-downloads) |

`transfer-log.jsonl` (transfer process log and history) sits alongside. Path resolution priority: explicit injection (tests) > `DSH_DB_TOOL_DIR` > `<My Documents>/DSH`. On Windows "My Documents" is resolved through the Shell API and follows redirection (OneDrive etc.); elsewhere it uses `XDG_DOCUMENTS_DIR` or `~/Documents`. Data from older versions stored under `$DSH_HOME/db-tool/` is migrated file-by-file on first start (skipped when the target exists; old files are kept).

---

## Development

```bash
npm install
npm run build        # compile + build vendor bundles (mongodb / sqlserver / codemirror)
npm test             # full vitest run
npm run typecheck    # tsc --noEmit
```

Real-database smoke tests are gated by environment variables and only run when set:

```
DBT_TEST_MYSQL_URL / DBT_TEST_PG_URL / DBT_TEST_REDIS_URL / DBT_TEST_DM_CONNECT
DBT_TEST_MONGO_URL / DBT_TEST_ORACLE_CONNECT / DBT_TEST_SQLSERVER_URL
```

CI lives in [`.github/workflows/ci.yml`](.github/workflows/ci.yml): Node 22 and 24, running `npm ci → build → typecheck → test`.

### Repository layout

```
lib/          plugin body
  adapters/   9 database adapters + transfer implementations
  store/      connection / grant / audit / secret storage
  guard/      statement risk classification
  manager.ts  business orchestration (authorize, dispatch, confirm, audit)
  http/       right-sidebar HTTP routes
  script/     run_script sandbox and child process
client/       right-sidebar single-file bundle
skills/       db-admin skill
scripts/      build and tooling scripts
patches/      DSH host hotfix patches
tests/        vitest (offline mocks + gated real-database tests)
assets/       feature flow diagram
vendor/       driver and editor bundles (build artifacts, included on publish)
```

---

## Contributors

Thanks to every external contributor whose work landed on `master`; per-item details are in [CONTRIBUTORS.md](CONTRIBUTORS.md):

- [a19920714liou](https://github.com/a19920714liou) — [PR #1](https://github.com/mengqi1436/dsh-db-tool/pull/1): ro connection hook hang + Windows path case mismatch in grants
- [weicy98](https://github.com/weicy98) — [PR #12](https://github.com/mengqi1436/dsh-db-tool/pull/12): Dameng DM connection failure when communication encryption is DES_CFB

Bug fixes and adapter support are welcome; contribution conventions are in [CONTRIBUTORS.md](CONTRIBUTORS.md#贡献方式).

---

## License

[Apache License 2.0](LICENSE) © 2026 mengqi1436

Free to use commercially, modify, distribute and sublicense, provided copyright and license notices are retained and modified files are marked. The included patent grant is irrevocable, but terminates if you bring a patent suit over this work.
