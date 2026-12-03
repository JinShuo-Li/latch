# AGENTS.md — Latch

Latch is a Rust terminal coding agent for Linux, Windows, and Apple Silicon macOS (v0.3.4). Users drive
it through the `latch` TUI. Binary installers are in `scripts/install.{sh,ps1}`;
`cargo install --path crates/latch-cli --locked` remains the source install path.

## Hard constraints

- `.references/` holds ignored, read-only upstream research checkouts (Pi, Codex).
  Never edit, commit, vendor, import, link against, or add a dependency on them.
  Latch is an independent implementation; revisions are pinned in `references/*.rev`
  and materialized by `scripts/fetch-references.sh`.
- First-party crates forbid unsafe code (`[workspace.lints.rust] unsafe_code = "forbid"`).
- Preserve unrelated and pre-existing workspace changes. Ground edits against
  observed file content/hashes. Never use destructive Git recovery (`checkout --`,
  `reset --hard`, `clean -f`) to undo.
- Do not add product features or change user-visible behavior unless asked; fix
  concrete bugs. Preserve resume/safety/provider semantics by default.
- Keep the OpenCode Go integration intact: endpoint behavior, the stable
  `x-opencode-session` header, and model selection are not to be changed.
- Keep provider-specific serialization in `crates/latch-kernel/src/provider.rs`:
  OpenAI-compatible reasoning replay (DeepSeek tool-call turns) and Anthropic
  role merging plus its system cache breakpoint must stay valid. Internal memory
  and event types remain provider-neutral.

## Commands

Default CI (`.github/workflows/ci.yml`) is a fast Linux and Windows smoke gate:
formatting, kernel architectural invariants, a real Bubblewrap probe, an
embedded Windows boundary command, and a CLI build/start on both hosts. The
manual `Full validation` workflow runs the complete Linux release gate and
Windows native security and Rust runtime suites, including Web transport.
Smoke jobs separate compilation from bounded runtime checks (Linux 20 minutes,
Windows 35); same-branch/PR pushes cancel superseded CI runs. Full validation
runs are serialized per ref without cancellation. Windows tests remain serial;
Web readiness allows 60 seconds on Windows for native startup (10 on Linux).
Rust caches separate smoke/full-validation profiles and only main saves them.

The deterministic Linux release gate remains `bash scripts/release-gate.sh`.
The manual CI workflow installs Bubblewrap, ripgrep, and Python and enables
user namespaces. The gate probes the required sandbox namespaces and mounts,
then runs:

```sh
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features --locked -- -D warnings
cargo test -p latch-kernel --test invariants --locked
cargo test --workspace --locked
cargo build --release --locked
```

`crates/latch-kernel/tests/invariants.rs` remains the fast architectural tier.
The full workspace suite covers detailed correctness, including the
deterministic `f4_*` bounded-read regressions, and sandbox behavior; a failed
Bubblewrap probe fails either gate rather than skipping security coverage.
Live/paid/network-provider tests remain opt-in and ignored.

For significant changes, run the release gate plus relevant cache/long-session
tests before committing:

```sh
cargo fmt --all -- --check
bash scripts/release-gate.sh
```

- Single test: `cargo test -p latch-kernel --lib -- <name>`
- One integration file: `cargo test -p latch-kernel --test dogfood`
- CLI machine interface: `cargo test -p latch-cli` spawns the real binary
  against a loopback SSE mock provider with an isolated state dir; it needs no
  network, credentials, or TTY. It is included in the workspace CI suite.
- Preflight: `latch doctor` is a read-only check of the execution backend, `rg`, Git, config,
  state dir, profile, and credential. It never contacts the provider; exit 0
  (all pass), 1 (runtime prerequisite), 2 (config/CLI). Keep it in sync when
  adding a prerequisite.
- `cargo test --workspace` takes ~12s: sandbox/command tests spawn `bwrap`,
  `search` tests need `rg`, and the multi-agent dogfood suites dominate the
  remainder. Keep process fixtures short-lived; a long natural lifetime makes
  teardown races expensive under a parallel suite.
- Cache/long-session stress (run locally, normally not in CI):
  `cargo test -p latch-kernel --lib continuity -- --nocapture`.
- Live-model acceptance is opt-in and ignored:
  `LATCH_LIVE_TESTS=1 cargo test -p latch-kernel --test live_acceptance -- --ignored --nocapture`
  (`LATCH_LIVE_SCENARIO=<name>` filters; reports land in `target/live-acceptance/`).
- Live effort benchmark is opt-in and ignored:
  `LATCH_LIVE_TESTS=1 cargo test -p latch-kernel --test live_benchmark -- --ignored --nocapture`
  (`LATCH_BENCH_PROVIDER` / `LATCH_BENCH_MODEL` / `LATCH_BENCH_EFFORTS` filter;
  reports land in `target/live-benchmark/`).
- Linux CLI benchmark pilot (opt-in, paid provider):
  `python3 benchmark/run.py list` and
  `python3 benchmark/run.py run --case stream_records --config <config.toml>`.
  It requires Python 3.11+, a built `target/release/latch`, the usual Linux
  sandbox prerequisites, and a DeepSeek v4.1 Flash credential. Isolated
  workspaces and reports land in ignored `benchmark/runs/`; see
  `benchmark/README.md`. The 25 candidate cases can be checked without a
  model call using `python3 benchmark/verify_cases.py` (requires Bubblewrap).
- Working-history calibration (Linux, opt-in, paid):
  `python3 benchmark/run_thresholds.py --source <saved-pytest-case> --live`
  compares isolated copies of the preserved pytest #14998 experiment; defaults
  to 32k/64k/96k/128k, two concurrent runs and per-run time/token ceilings.
  `benchmark/analyze_thresholds.py <run-dir> --source <saved-pytest-case>`
  reports repeats, rotations, independent acceptance and hypothetical prices.
  Raw configs/databases/transcripts stay private in ignored `benchmark/runs/`;
  see `benchmark/README.md`. Never use `.references/` as fixture sources.
- OpenCode comparison (local, opt-in, paid):
  `python3 benchmark/run_opencode.py --case stream_records --jobs 3` requires
  installed `opencode`, Bubblewrap and the same `OPENCODE_GO_API_KEY` as Latch.
  It runs private OpenCode servers in isolated attempts, caps concurrency at
  three and normalizes provider token counts; see `benchmark/README.md`.
  Full paired comparison: `python3 benchmark/compare.py --latch-config <config>
  --jobs 3` additionally requires GNU `/usr/bin/time`; one global cap covers
  both agents. `benchmark/report_comparison.py` exports performance and dated
  DeepSeek price scenarios without configs, credentials or databases.
- Publication tables: `python3 benchmark/render_tables.py --font-dir <fonts>`
  renders tables; `benchmark/render_charts.py` renders transparent per-task
  charts. Both use recorded results without model calls and require optional
  Matplotlib and actual Times New Roman `times.ttf` / `timesbd.ttf` fonts.
- Snapshot updates: `LATCH_UPDATE_SNAPSHOTS=1 cargo test -p latch-tui --lib`.
  Exceptions: `crates/latch-tui/tests/snapshots/{v31_diff,v31_sidebar,v3_semantic,v3_narrow}.txt`
  use `include_str!`; edit them by hand and keep `cargo test -p latch-tui --lib` green.
- Extension fixture tests need `python3`; the reference TS extension needs
  `node` + `npm ci && npm run build` in `sdk/typescript` and `extensions/example-ts`.
- Docker dogfood harness (local, not in CI): `./scripts/dogfood.sh "<task>"`
  runs the machine CLI in an isolated, non-root container against a disposable
  workspace; `./scripts/dogfood-test.sh` builds the `test` image stage and runs
  the deterministic, credential-free integration checks. See
  `docs/DOGFOOD_DOCKER.md`.

Runtime prerequisites are mandatory, not optional: system `bwrap` on Linux or
the embedded native AppContainer runner on Windows (all command execution is
sandboxed; there is no unsandboxed fallback), and `rg` (the `search`
tool; it must fail with an actionable message, never bare ENOENT). State lives in
`~/.latch/` by default; legacy XDG installs stay in place until `latch migrate`
copies them. Config example is `config.example.toml`. Docker (or a
compatible CLI via `DOCKER=…`) is required only for the optional dogfood harness,
never by Latch itself.

Windows diagnostic evidence and native Web/status qualification are in
`docs/WINDOWS_DIAGNOSTICS.md`; keep qualification gaps distinct from proven bugs.
Windows workspace reads and writes use authenticated native file brokers and
do not require `WRITE_DAC` on ordinary source objects. Runtime bootstrap grants
and scratch ACLs remain journaled; package-readable sensitive objects require
recoverable sealing or fail closed. Sensitive ACL audits must include broad
Everyone/Users/enabled-Administrators/authenticated principals as well as package grants.
Prefer a focused checkout and avoid local-clone hardlinks to outside roots.

## Testing philosophy

> Memory decides what the model needs to know. Cache decides how cheaply we can
> send it.

> Default CI protects architecture and basic runtime execution. Manual full
> validation protects deterministic release reliability. Local stress and live
> tests verify scale and real-provider behavior separately.

Three tiers:

- **Default CI (architectural invariants plus runtime smoke):** durable history is the source of truth,
  cache epochs are not memory boundaries, canonical state stays authoritative,
  no hidden destructive compaction, resume equivalence, kernel-owned
  validation/evidence, safety/sandbox rules, steering/tool protocol
  correctness, append-only cache-epoch behavior, deterministic serialization.
- **Deterministic workspace suite (manual CI and local):** detailed correctness,
  providers, sandbox/command execution, snapshots, extensions, and release build.
- **Stress (local, ignored/opt-in by convention):** long-session, large-history,
  scaling, and extreme behavior. Normally stays out of CI.

Keep the full tests and security assertions in the manual gate. Keep paid-provider,
network-dependent, flaky, benchmark, and stress tests out of CI. Cache locality
must never override long-horizon correctness.

## Architecture map

Five crates: `latch-protocol` (durable event/model schema shared by all),
`latch-kernel` (agent loop, providers, tools, sandbox, continuity, SQLite store),
`latch-ui` (interface-neutral contracts, slash catalog, semantic reducers),
`latch-tui` (Ratatui app), `latch-cli` (wiring and `latch` binary).
The shared interactive controller is `latch-cli/src/cli/interactive.rs`;
terminal rendering stays in the TUI, persistence and execution stay in the kernel.
The Linux/Windows Web adapter is `latch-cli/src/web/{mod,actor,http,state}.rs`; production
assets in `web/app/` are embedded. The Web host reuses its `EventStore` for
listing/selection; HTTP reads must never reopen/migrate the store or rebuild
group projections. `latch --web` binds loopback port 6006;
`--web-port <PORT>` selects a local port and `--ssh <REMOTE_WEB_PORT>` suppresses
browser launch and prints SSH forwarding instructions. The workspace is the
canonical launch directory. HTTP/SSE and browser projections never own durable
truth, execution or approvals. See `docs/WEB_UI.md`; the original agreed plan
is `docs/WEB_UI_PLAN.md`. Linux and Windows Web transport tests reuse the CLI's isolated
mock provider: `cargo test -p latch-cli --test cli web_transport --locked`.
Session history deletion is logical: `EventStore::delete_sessions` atomically
tombstones root sessions (1–100 per batch); history/latest/resume omit them while
raw events, child topology and workspace mutation evidence remain intact. TUI
`/resume` owns selection/confirmation; Web Manage uses actor-serialized deletion,
protects the current session and enforces the launch workspace. It does not reclaim
disk space.
Optional browser setup regressions: `node scripts/test_web_setup.mjs <chromium>`
(Node 22+ and Chromium; isolated transport fixtures, no provider calls; development
only). Session management regressions: `node scripts/test_web_sessions.mjs <chromium>`
(same dependencies and isolated transport). `node scripts/test_web_markdown.mjs` checks Markdown parsing without a
browser. `node scripts/test_web_transport.mjs` checks subscription cancellation
and reconnect ordering without a browser (Node 22+).
`web/app/markdown.js` owns browser formatting, including tables; keep
live text, assistant cells and agent reports on the same escaped renderer.
Default interactive startup requires a resolved config file or explicit
profile overrides; missing config opens setup, never a displayed fallback account.
Run Windows Web transport tests natively with `-- --test-threads=1`; use a
user-owned NTFS fixture and preserve Windows CLI/TUI behavior and default CI.
The reviewed English, dark-default example remains separate in `web/prototype/`:
`python3 web/prototype/serve.py --port 6006` (loopback, Python 3, illustrative
fixtures only). It never executes tools or calls providers; see its README.
The GitHub Pages site lives in `site/` and is published by
`.github/workflows/pages.yml`. `site/build.py` generates static docs from repository
Markdown using `site/navigation.json`; Python 3.11+ and `site/requirements.txt`
are build-only requirements. Build with `python3 site/build.py`, then check with
`python3 scripts/test_site.py target/site-preview`. Optional browser checks:
`node scripts/test_site.mjs <chromium> target/site-preview` (Node 22+).
Version labels come from Cargo.toml. Keep install snippets aligned with the README.
Captures use actual TUI fixtures and production Web UI; provenance and refresh
commands are in `site/README.md`. Pages builds and validates HTML, then stages
`scripts/install.sh` and `scripts/install.ps1` in the generated artifact; do not
duplicate the scripts in `site/`. `.github/workflows/release.yml` builds glibc 2.35+ Linux x86_64/ARM64
and static-CRT Windows x86_64 binaries on matching version tags. Manual dispatch
is build-only by default; explicit `publish=true` publishes the workspace version,
creating a missing tag at the built commit. `skip_checks=true` skips runtime and
installer checks only when explicitly requested by the operator. See `docs/INSTALL.md` and `docs/RELEASING.md`.
Installer checks: `python3 scripts/test_install.py`, `shellcheck scripts/install.sh`,
and `scripts/test-install.ps1` on Windows (PowerShell 5.1 and 7). These offline
checks are part of default CI and tag-release builds.
Reference-fetch recovery is checked offline by
`bash scripts/test-fetch-references.sh` (local git upstreams, no network; part
of the Linux smoke job alongside `shellcheck scripts/fetch-references.sh`).
Resolve latest installer versions through GitHub's public release redirect,
not its rate-limited unauthenticated API; keep both PowerShell response shapes covered.

Kernel ownership boundaries — put changes in the right child module:
`agent.rs` keeps the run loop and public facade, with `agent/{steering,request,
permissions,dispatch,agent_controls,kernel_tools,group_tools,validation,
supervision}.rs`;
root-scoped child ownership is in
`agents/{supervisor,worker,graph,mailbox,profile,group}.rs`. `tools.rs` keeps
`ToolExecutor` + dispatch, with `tools/{policy,ownership,process,files,write,git}.rs`.
`context.rs` owns the replaceable `ContextEngine` port (request/budget/view
objects and trait); `capability.rs` owns the kernel-declared runtime capability
vocabulary (kind/owner/lifetime/scope/permissions); `continuity.rs` is the
default engine implementation and intentionally one module (rollover, episodes,
recall share one invariant). `media.rs` owns image validation/ingestion and the
artifact media resolver; provider adapters serialize durable `MediaRef`s to
wire images.
`execution/` owns the platform backend boundary used by command-starting tools
and extension hosts, plus shell guidance, conservative read-only command
classification, search prerequisite discovery, and platform process cleanup.
Shell drift keeps dirty-path baselines separate from bounded undo-byte captures;
uncaptured pre-existing dirt must never be attributed to a later command.
Shell mutation audits stay durable and in the sidebar without transcript notices.
`workspace_path.rs` shares alias-safe resolution and platform file-alias
checks between tools and execution.
Linux delegates to the mandatory Bubblewrap runner in
`sandbox.rs`; Standard/Autonomous shell, validation and managed commands receive
network by default, while Strict requires explicit network approval. Network
profiles inherit a bounded proxy/CA environment allowlist. Linux file tools and
WORK mutation profiles share host `/tmp`; inspection mounts it read-only.
Freshness, alias checks and credential/state protection still apply. Other host
roots require approval. Private build scratch at `/run/latch` is partitioned by
session and used as inspection `TMPDIR`; WORK uses `/tmp`. Private scratch is
removed at runner close; host `/tmp` files are not cleaned by Latch.
Windows uses the embedded `native/windows/boundary/` runner,
`cmd.exe`, a per-call AppContainer, a write-restricted token, durable ACL
recovery, and a Job Object. It has no unsandboxed or local-account fallback.
The native runner is built by
`crates/latch-kernel/build.rs` on Windows (x64 MSVC C++ Build Tools + Windows
SDK required). Its Rust adapter is `execution/windows_runtime.rs`; fixed
program aliases, Rust toolchain grants, and read-only Python/Node/ripgrep/PowerShell 7
staging belong to `execution/windows_runtime_tools.rs`. Fixed headless `pwsh` calls
default to MTA (explicit apartment flags are preserved); PowerShell 7 is an
optional prerequisite for PowerShell extensions, not for ordinary commands.
Read-only runtime ACL grants are limited to the root and immediate native
bootstrap files; nested assets use the read broker without recursive grants.
Read-only calls without external writable roots skip recursive Git discovery.
Default Windows CI runs one production embedded-boundary smoke test; the manual
workflow runs all native security fixtures and a focused Rust runtime gate.
The manual Linux job runs the full workspace suite. Windows runtime tests run
serially because ACL recovery has a per-user lock. Focused check:
`cargo test -p latch-kernel --lib native_shell_and_fixed_git_use_embedded_boundary --locked`.
See `native/windows/boundary/README.md` for native fixture commands, verified
results, and known limitations.
The candidate helper has public-launcher and trusted-cleanup-owner roles;
`lifecycle.ps1` verifies launcher cancellation, tree termination and temporary
ACL/profile cleanup. `recovery.ps1` adds forced owner-kill and stale-state checks;
its CMake runner needs `-DLATCH_RECOVERY_TESTING=ON` (never enabled by Cargo).
The journal/identity protocol and remaining unsealed-profile blocker are in
`native/windows/boundary/RECOVERY.md`. Run overlapping native fixtures
sequentially: test-only journal overrides do not share the production lock.
Workspace grants include directory enumeration, traversal, metadata and file
reads. Ancestor handles remain metadata-only; protected journal and credential
subtrees remain inaccessible when a user's home is the workspace. A whole
live home directory is not yet qualified at scale; see
`native/windows/boundary/CURRENT_STATE.md` before testing one.
Native ownership is split into runner/token/AppContainer/ACL/recovery/desktop/
job/process modules; Win32 complexity stays outside the safe Rust kernel.
`read_broker.{h,cpp}` owns scoped read opens and authenticated capability transport;
`socket_broker.{h,cpp}` owns Network-authorized TCP/UDP socket transfer/lifetime; `broker_protocol.h` is its bounded
pipe contract. The broker verifies job/package identity, paths, reparses and
hardlinks before duplicating a read-only handle. DLL hooks only route requests.
`read_broker.ps1` and `write_broker.ps1` test source access without `WRITE_DAC`
or ACL changes; `developer.ps1 -Mediated` and `scale.ps1 -Mediated` qualify
the production file broker. Legacy ACL fixtures remain separate recovery tests.
`latch-ui/src/activity.rs` owns the shared activity reducer; provider stream
signals are transient and contain no reasoning text. TUI tool blink ticks every 400ms;
pending tool dots blink yellow, success/failure stay green/red. Activity
indicators in the sidebar and above the composer use steady blue dots with a
two-cell gutter matching transcript tool rows. Web emits five-second connection
heartbeats. Silence never proves thinking,
failure or completion; replayed unfinished activity is interrupted.
TUI: `lib.rs` is app state/reducer plus `{transcript,markdown,chrome,
theme,runtime,agents,configuration_center}.rs` and existing siblings.
`markdown`/`transcript` own display-cell hanging wraps and physical row counts;
transcript caches compact/raw rows until content or width changes; chrome draws
only visible rows. Runtime coalesces redraws on a 16ms timer while consuming
all input/output events. Tables measure styled spans, keep fixed
column origins, and separate records with one blank row. Ctrl+T retains full
command/output details.
TUI chrome uses adaptive outer margins (two columns/one row on ordinary
terminals), a padded rounded composer with no background fill, and a padded
sidebar. Keep wrapping,
cursor positions, mouse hit bounds and transcript cache widths tied to the
inset content rectangles rather than the full terminal dimensions.
Mouse capture defaults on to prevent wheel-to-arrow history navigation;
`LATCH_MOUSE_CAPTURE=0` opts out. Keep terminal mouse cleanup symmetric.

Runtime platform rules: kernel invariants, port rules, capability semantics,
transport independence, and the implemented-vs-deferred port map are normative
in `docs/RUNTIME_CAPABILITY_MODEL.md`. Keep the `ContextEngine` port narrow
(request/result objects, no `EventStore`/SQLite in the contract) and keep
provider-specific serialization in `provider.rs`.

Memory/cache invariants (do not violate):
- Memory decides what the model needs to know. Cache decides how cheaply we can
  send it. Cache epochs are performance boundaries, not memory boundaries, and
  cache locality must never override long-horizon correctness. Conversation
  thresholds exclude kernel-context bytes; the hard request budget includes them.
  Default `context.recent_tokens` is 64,000; rotation retains about three quarters
  in whole units.
- The raw event log is the source of truth and is never deleted or lossily
  summarized; canonical task state is authoritative; archival episodes and FTS
  recall stay independently available.
- Provider-visible history is append-only within an epoch; kernel context is
  durable `KernelContext` snapshot/delta events, and rotation is hysteretic,
  whole-unit, and replayable.
- The provider `system` field is session-independent (behavioral core + kernel
  semantics only). Per-session context (workspace, repository instructions,
  mode) is the first provider-visible message, so `system` + tools stays
  cacheable across sessions and mode switches; keep `PromptCompiler`'s
  `stable`/`session` split and `ContextEngine`'s `session_context` intact.
- `complete.final_answer` is the model's final user reply after validation. Publish
  it once after the whole batch and pending steering checks. Incomplete required
  validation always returns a mutable (WORK) run to the agent, with or without a
  completion claim; read-only ASK/PLAN answers are never gated on requirements
  they cannot discharge. Interruption/resume cannot erase mutation obligations.
  Legacy calls without the slot retain bounded reporting/fallback, subject to the
  same validation gate.
- Transitions that must survive resume fail closed: a live state change must not
  be reported successful before its durable event commits.
- A Passed validation certifies only its durable workspace generation. Edits
  and write-capable commands from any session sharing the workspace make older
  passes stale; replay must derive the
  same completion state without deleting historical evidence. Active managed
  processes block certification until exit and revalidation. Managed exits commit automatically without model
  polling; failed exit commits stay retryable. Certification blockers name
  process ids/owners, and unchanged writer-blocked retries are suppressed after
  the retry budget without deleting evidence or requirements.
- Validation uses the configured shell timeout. Linux proving pipelines use
  Bash `pipefail`; Windows proving commands must run without pipelines.
  Refresh multiple requirements with one covering `validate` command and its
  exact-name `requirements` array; do not delete obligations to obtain a pass.
- First child starts reserve the worker registry before graph publication;
  first starts and reconstruction serialize worker creation and registration.
- Child agents are independent durable sessions. Their task/evidence/continuity
  never becomes root truth; only semantic reports cross the boundary. Agent
  notifications are appended to root history only at safe model boundaries.
- Agent groups are an optional, root-scoped coordination overlay (shared task
  DAG, atomic claims, durable peer mailbox); they never own workers or replace
  the supervisor. Group SQLite projections must stay rebuildable from durable
  group events, claims stay transactional compare-and-set, and group completion
  is coordination truth, never root evidence.
- The initial agent architecture has maximum depth 1. All sessions retain one
  stable generic agent-control schema; child control attempts are denied.

## Working preferences (maintainer)

- Keep the root README focused on showcasing the product and results; put
  detailed methodology and implementation explanations in linked documentation.
- Implement the change and validate it; do not stop at a report or plan.
- Small, atomic Conventional Commits grouped by concern; stage only intended files.
- Push to `main` and confirm GitHub Actions is green (`gh run watch <run-id>`).
- "Build + release" means a local release: `cargo build --release --locked`,
  package the stripped binary as `target/dist/latch-v<version>-<host>.tar.gz`
  with `SHA256SUMS` and a `BUILD_INFO`, and `cargo install --path crates/latch-cli
  --locked --force`. Do not create Git tags or GitHub releases unless asked.
- Long-horizon task quality outranks cache locality; prefer explicit, deterministic
  behavior and durable provenance over hidden heuristics.
- When behavior, persistence semantics, module ownership, or runtime
  port/capability semantics change, update `docs/ARCHITECTURE.md` /
  `docs/CONTINUITY.md` / `docs/RUNTIME_CAPABILITY_MODEL.md` and the affected
  `README.md` section in the same change.
- After completing any work, update this `AGENTS.md` if the change altered
  commands, prerequisites, module ownership, constraints, or working
  preferences. Keep it compact and verified; it is guidance, not a changelog.

Agent Skills discovery and bounded resource reads belong to `skills.rs`; MCP
stdio/Streamable HTTP clients and lifecycle belong to `mcp.rs`. Skills are session
context and durable tool results, never permission grants. MCP tool calls require
WORK mode, conservative approval and durable pre-call validation invalidation;
server annotations never authorize calls. Inspect with `latch skills`, `latch mcp`
and `latch mcp --check`; TUI `/mcp stop` disconnects the current session while
retaining schemas. Focused tests: `cargo test -p latch-kernel --lib skills --locked`
and `cargo test -p latch-kernel --lib mcp --locked`; Windows runs serially and needs
Python for the stdio fixture. See `docs/SKILLS_AND_MCP.md`.

Windows MCP stdio connections close after discovery and each call to preserve the
native per-user recovery lock; reconnect verifies the fixed catalog before any
execution. Stateful Windows servers need Streamable HTTP. Keep this lifecycle
covered by `mcp_children_use_independent_clients_and_durable_results`.

Apple Silicon macOS support lives in `execution/macos.rs` (Seatbelt via mandatory
`/usr/bin/sandbox-exec`, no fallback). Native `macos-15` CI runs
`cargo test -p latch-kernel --lib execution::macos --locked` and real CLI/Web
startup against the loopback mock provider. Source builds need Xcode Command
Line Tools; runtime needs Git and ripgrep. Installer selects
`aarch64-apple-darwin`, uses `shasum -a 256` when needed and supports Bash 3.2.
See `docs/MACOS.md` for qualification limits; macOS assets begin with v0.3.3.

Real TUI startup/interaction smoke checks on Linux and Apple Silicon macOS:
`python3 scripts/test_tui_pty.py target/debug/latch` after installing test-only
`scripts/requirements-tui.txt` in a venv (Python 3.11+; Debian/Ubuntu needs
`python3-venv`). CI uploads parsed screen captures and raw PTY output as
`tui-pty-Linux` / `tui-pty-macOS`; see `docs/TUI_TESTING.md`. No provider costs or
real credentials; Windows ConPTY remains unqualified.

Windows installer bootstrap is documented for PowerShell 5.1 and 7 with TLS 1.2,
current-terminal PATH setup and version verification. The installer itself leaves
PATH unchanged. Resolve redirect response properties safely under StrictMode;
use framework SHA256 so mixed PowerShell module paths do not require Get-FileHash.

Windows installer requests close their connection and retry transport failures at
most three times; `scripts/test-install.ps1` covers recovery and exhaustion in
both PowerShell versions. The public bootstrap uses `-DisableKeepAlive` too.

Provider additions must preserve real legacy single-provider installations via
`providers::materialize_legacy_provider`, including their effective default;
never promote missing-config fallback accounts. TUI/Web Add provider allocates
unused instance ids, while explicit edits retain identity. `/setup` and `/login`
keep configured families selectable together in `/model` after reload.

ChatGPT subscription sign-in uses `latch login` / `/login` (OpenAI Codex device
flow), and `latch logout` / `/logout` removes local tokens. `oauth.rs` owns the
restricted `chatgpt-auth.toml` and cross-process refresh lock; `provider.rs` owns
subscription Responses serialization. Keep `openai-codex` OAuth/fixed endpoint
separate from API-key providers and never fall back to API billing. UI device
challenges are transient, not durable events. `doctor` remains offline. Focused:
`cargo test -p latch-kernel --lib oauth --locked`; see `docs/CHATGPT_LOGIN.md`.

Model network policy lives in `provider_request.rs`: registry-built adapters
have configurable `[provider_request]` connect/header/idle/total limits
(15/60/180/1800s), independent of command timeouts. New-connection/TLS limits
are enforced by adapter HTTP clients, inside the header budget; preserve them
on child rebinding and OAuth client rebuilds (subscription redirects stay off).
Heartbeats/reasoning renew idle (not a thinking-duration limit), never total; retries
require a recognized transient error before text/tool output, and cancellation
interrupts backoff. Keep wire/status extraction in `provider.rs`, deadline policy
provider-neutral, and child rebinding bounded. Stop at terminal stream events;
reject premature EOF and retry explicit transient stream codes only before output.
Persist sanitized causes in optional `ModelRequestFinished.error`. See `docs/PROVIDER_REQUESTS.md`;
focused checks: `cargo test -p latch-kernel --lib provider_request --locked` and
`cargo test -p latch-kernel --lib model_retr --locked`.

Provider model discovery lives in `latch-cli/src/cli/discovery.rs` (Go/Zen,
DeepSeek, authenticated Codex). `/model refresh` updates sanitized service facts;
`/model all` clears local model filters. New setup enables the full catalog with
one credential. Keep discovered `providers.<id>.catalog` separate from explicit
`models` overrides; retain past descriptors for resume. No remote URLs, prompts
or permission claims are adopted. Codex refresh resolves the official stable
release redirect without credentials, falling back to the last successful catalog
version and then the embedded version; never derive it from model minimums.
Startup/doctor remain offline and service listings never guarantee account
entitlement. Focused checks:
`cargo test -p latch-cli --bin latch discovery --locked` and
`cargo test -p latch-kernel --lib oauth --locked`.

`latch uninstall` is human-only host maintenance in `latch-cli/src/cli/uninstall.rs`.
Default removes the running binary and identical standard-install copies, keeping
storage; option 2 lists storage and requires `DELETE`; option 3/EOF cancels.
Never recursively erase unrecognized custom roots or follow storage symlinks,
and never delete Windows boundary recovery journals. Windows defers executable
removal through built-in Windows PowerShell (no agent execution fallback).
`cargo test -p latch-cli --test uninstall --locked` uses unique disposable binaries;
Windows/macOS smoke CI includes it. Linux also tests isolated full data removal.

Optional LSP configuration/lifecycle belongs to `lsp.rs`, bounded JSON-RPC and
snapshots to `lsp/{protocol,query}.rs`, dispatch to `tools/language.rs`. No new
Rust dependencies or required language servers: one lazy read-only/no-network
client per session, independent children, per-query Windows clients (recovery
lock). Keep schema/context absent when unconfigured and stable when configured.
Server edits/commands are refused; diagnostics never certify validation. LSP
observations share the file drift ledger, and workspace mutation cursors invalidate
indexes. See `docs/LSP.md`. Focused: `cargo test -p latch-kernel --lib lsp --locked`;
optional real clangd: `cargo test -p latch-kernel --lib real_clangd --locked -- --ignored`.
Paid Linux/WSL model qualification: `python3 benchmark/run_lsp.py --live --source-config
<config> --secrets <secrets>` (configured OpenCode Go/DeepSeek V4.1 Flash, clangd,
C++ compiler; private ignored evidence). Offline: `python3 benchmark/test_lsp.py`.
See `benchmark/README.md` for budgets and single-case reruns.

Browser header version comes only from bootstrap metadata; never hardcode a
release fallback in HTML/JS. `node scripts/test_web_view.mjs` checks missing,
initial and updated server versions without a browser (development only).

Ordinary shell cancellation/timeout reuses `execution::kill_sandbox_children`
before killing the runner; output reader tasks must abort on early return.
`cargo test -p latch-kernel --lib shell_cancellation_and_timeout --locked`
checks descendant writes on Linux/macOS and also runs in macOS smoke CI.
