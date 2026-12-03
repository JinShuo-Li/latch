# Latch

Latch is a terminal coding agent for Linux, Windows, and Apple Silicon macOS. It keeps sessions on disk and runs commands inside a mandatory platform sandbox. The current version is 0.3.4.

[Website](https://jinshuo-li.github.io/latch/) · [Documentation](https://jinshuo-li.github.io/latch/docs/introduction/) · [Example configuration](config.example.toml) · [Report a problem](https://github.com/JinShuo-Li/latch/issues)

## Install

Install the latest precompiled release for Linux (x86_64 or ARM64), Windows (x86_64), or Apple Silicon macOS; no Rust toolchain is needed.

**Linux / Apple Silicon macOS (Bash)**

```sh
curl -fsSL https://jinshuo-li.github.io/latch/install.sh | bash
```

**Windows (PowerShell)**

```powershell
& { $ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12; irm -DisableKeepAlive https://jinshuo-li.github.io/latch/install.ps1 | iex; $env:Path="$env:LOCALAPPDATA\Programs\Latch\bin;$env:Path"; latch --version }
```

The Windows command enables TLS 1.2, adds the default installation directory to
the current terminal PATH, and prints the installed version. It does not change
your persistent user PATH.

For future terminals, add `%LOCALAPPDATA%\Programs\Latch\bin` to your **user Path**
in Windows Environment Variables, then reopen PowerShell. Use your chosen
directory instead if you customized the install location.

Both installers require the release's SHA256 checksum and verify it before installing.
Latest-release lookup uses GitHub's public redirect; no API token is needed.
Linux and macOS install to `~/.local/bin`; Windows installs to `%LOCALAPPDATA%\Programs\Latch\bin`.
Follow the installer's PATH instructions, then open a terminal in your project.
[Download releases](https://github.com/JinShuo-Li/latch/releases) or see the
[install guide](docs/INSTALL.md) for version pins, custom directories, and troubleshooting.
The Linux installer also supports older versioned release archives.

Linux needs glibc 2.35+, `bwrap` (Bubblewrap), `rg` (ripgrep), and Git on `PATH`.
Apple Silicon macOS 14+ uses mandatory Seatbelt (`/usr/bin/sandbox-exec`), Git, and ripgrep (`brew install ripgrep`). macOS binaries are available starting with v0.3.3. See [macOS qualification](docs/MACOS.md).
Windows needs Git for Windows, ripgrep, and a focused NTFS workspace readable/modifiable by your account.
The native Windows sandbox is embedded in `latch.exe`; binary installs need no MSVC, WSL, or Git Bash.
Scoped workspace access and capability-authorized localhost networking are supported. See [Windows evidence and current limits](docs/WINDOWS_DIAGNOSTICS.md) for qualification boundaries.
Latch refuses to run commands if its sandbox is unavailable.

**Build from source**

Install stable Rust and a C toolchain. On Windows, also install x64 MSVC C++ Build Tools and the Windows SDK.

```sh
git clone https://github.com/JinShuo-Li/latch.git
cd latch
cargo install --path crates/latch-cli --locked
```

To uninstall, run `latch uninstall`. The English menu defaults to keeping data
and configuration; permanent data removal requires explicit confirmation.
See [uninstall options](docs/INSTALL.md#uninstall).

## Get started

Open a terminal in your project and run:

```sh
latch
```

The terminal interface uses a padded layout, a rounded multiline input box, and a responsive session sidebar (Ctrl+B to toggle).

On first launch, use `/setup` to choose a provider, enter or reference its API key, choose a model, and save. **Have a ChatGPT subscription?** Use `/login` (or `latch login`) to connect through OpenAI Codex device authorization—no API key needed. Subscription eligibility and usage limits apply; API billing is separate. See [ChatGPT sign-in](docs/CHATGPT_LOGIN.md).

Setup adds providers without removing existing ones: OpenCode Go, DeepSeek, and ChatGPT subscription can coexist in `/model`. One credential covers all supported models on that service; new setup enables the full catalog. `/model refresh` updates service catalogs (including automatic stable-version tracking for ChatGPT), and `/model all` clears older local model filters. Account permissions and quotas still apply. Use `/setup` to edit or remove an existing provider explicitly.

Model requests have configurable connection/TLS, header, stream-idle and total deadlines. Automatic retries are limited to recognized temporary failures before a response starts; see [request timeouts and retries](docs/PROVIDER_REQUESTS.md). Provider errors have bounded, credential-redacted diagnostics; malformed tool arguments fail before execution.

Run `latch doctor` to check local prerequisites and configuration without contacting a model provider. `/model` changes the model for the current session. You can also run one prompt without the TUI:

```sh
latch -p "Explain this repository"
```

Resume or manage saved sessions with `latch --resume` or `/resume` in the TUI. Use Ctrl+Space to mark sessions, Delete to remove the selected row or marked sessions, and confirm with `y`. For scripts, use `latch run --workspace ./project --prompt "Fix the failing test" --output json`; `latch sessions list` shows saved sessions. Run `latch --help` for all options.
The agent submits its final reply in a completion slot after validation; Latch
publishes it once. In Work mode, missing, failed or stale required checks return
to the agent until completed, even if it already claims to be done. An interrupted
run keeps its validation obligations on resume. Ask/Plan can answer while future
checks remain pending. Legacy empty completion replies retain a durable kernel fallback.
Managed processes record natural exits automatically. If saving their output
fails, polling reports lost output and labels any partial log as incomplete.
When validation cannot certify the workspace, it names the blocker. Once the
retry budget is exhausted,
validation commands blocked by the same active processes are not rerun.
When several requirements need fresh evidence, one validation command can
prove them together; older passes remain historical after later writes.
Linux validation preserves failures through output-filtering pipelines. On
Windows, run validation checks separately or redirect output instead of piping it.

## Web UI (Linux, Windows, and macOS)

Use the English, dark-by-default browser interface with the same kernel,
durable sessions, tools, approvals, and sandbox as the TUI:

```sh
cd /path/to/project
latch --web                       # localhost:6006; opens the browser
latch --web --web-port 6007       # choose a local listener port
latch --web --ssh 6006            # remote listener; prints SSH instructions
```

Startup reads `~/.latch/config.toml` (or `--config` / an existing legacy config).
If setup is needed, the browser opens provider configuration automatically; saved
credentials, enabled models and reasoning effort are reused on later starts.

The workspace stays fixed to the launch directory. On Windows, start from a
user-owned NTFS project directory; the embedded sandbox still applies. Conversations, streaming,
steering, model/settings controls, images, diffs and task details are connected
to Latch. Use **Manage** in the conversation sidebar to select and delete history; switch away from the current conversation first. Deletion hides sessions and prevents resume; stored events and artifacts remain for validation evidence. OpenCode Go's `deepseek-v4.1-flash` accepts image input by default;
`/model` labels image-capable models with `vision`. Both interfaces show sidebar activity: waiting for the model,
reasoning when reported by the provider, writing, tools, approvals and stopping,
with elapsed time and time since activity. For remote use, forward with
`ssh -N -L 7000:127.0.0.1:6006 user@remote-host`, open `http://localhost:7000`,
and enter the token printed by the remote process.

Web support is included in the Linux, Windows, and Apple Silicon macOS binaries. See the [Web guide](docs/WEB_UI.md) for resume, controls and
connection details. The [review prototype](web/prototype/README.md) remains a
standalone example; the [integration plan](docs/WEB_UI_PLAN.md) records the scope.
After a connection interruption, the browser resynchronizes with the server's
current session state.

## Working safely

`/mode` selects Ask, Plan, or Work. `/safety` controls which operations need approval; `/permissions` controls how approval requests are handled. Every command still runs inside the platform sandbox. Standard and Autonomous allow command networking by default; Strict requires network approval. On Linux, file tools and Work commands can read and write the real system `/tmp`, sharing temporary files with other programs. Commands classified as inspection run with read-only filesystem access even in Work mode. The final answer is published from the completion slot after required validation passes. `/help` lists TUI controls and commands.

The transcript shows messages and tool activity, with a session sidebar shown automatically on wide terminals. Ctrl+B opens or closes the sidebar. Tables align styled text by display columns and separate records with a blank row. Lists and tool entries keep their body indentation when wrapping; long commands and output stay compact, with complete details available through Ctrl+T. Command-change audits stay in history and the changes sidebar without repetitive transcript notices. Both views cache their layout so scrolling and returning from large outputs reuse the rendered rows. Tool markers blink yellow every 400ms while waiting for completion, then stay green on success or red on failure. Activity indicators in the sidebar and above the input use blue dots aligned with tool rows. The input box keeps room for multiline editing, and the startup screen uses a small Latch title. Mouse capture is enabled by default so the wheel scrolls the composer and transcript instead of recalling input history, including under tmux and Zellij. In terminals that support it, hold Shift while dragging to select text. Set `LATCH_MOUSE_CAPTURE=0` before starting Latch to disable capture and restore native mouse selection; terminals or multiplexers may then translate the wheel into history-navigation keys. PageUp/PageDown and Shift+PageUp/Down remain available for scrolling.

On Windows, scoped file brokers let commands list, read and write ordinary workspace files without changing source ACLs or requiring `WRITE_DAC`. Runtime bootstrap and scratch grants still use durable recovery. Sensitive files with broad package permissions require recoverable sealing or fail closed. A whole live home directory remains unqualified. For a local clone, `git clone --no-hardlinks` avoids links to files outside the workspace. See the [Windows boundary status](native/windows/boundary/CURRENT_STATE.md) and [open issues](https://github.com/JinShuo-Li/latch/issues) for current limits.
With the Network capability (default for Standard/Autonomous commands, approved under Strict), sandboxed Windows tools can access loopback services and start local TCP/UDP listeners without firewall or loopback exemption changes.
PowerShell extensions require PowerShell 7; fixed headless calls use a staged runtime and default to MTA inside AppContainer.

Working history rotates at 64,000 conversation tokens by default (`context.recent_tokens`), subject to the model request budget. Rotation preserves durable history; see the [continuity design](docs/CONTINUITY.md).

## Benchmark results

In this 25-task run, **Latch passed 23/25 tasks** versus OpenCode's **22/25**,
with mean execution times of **34.78 s** and **49.92 s**, respectively.

DeepSeek V4.1 Flash · 6 October 2026 · Single attempt per task ·
[Full results and methodology](benchmark/reports/2026-10-06-full-comparison/README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="benchmark/figures/2026-10-06/task-time-dark.svg">
  <img alt="Per-task execution time in seconds: blue bars represent Latch and orange bars represent OpenCode; hatched bars mark failed tasks." src="benchmark/figures/2026-10-06/task-time-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="benchmark/figures/2026-10-06/task-tokens-dark.svg">
  <img alt="Per-task total input and output token usage: blue bars represent Latch and orange bars represent OpenCode; hatched bars mark failed tasks." src="benchmark/figures/2026-10-06/task-tokens-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="benchmark/figures/2026-10-06/task-cost-dark.svg">
  <img alt="Per-task estimated off-peak direct DeepSeek API cost in CNY: blue bars represent Latch and orange bars represent OpenCode; hatched bars mark failed tasks." src="benchmark/figures/2026-10-06/task-cost-light.svg">
</picture>

## For contributors

Run `cargo fmt --all -- --check` and the platform tests before sending changes. The [architecture](docs/ARCHITECTURE.md), [runtime capability model](docs/RUNTIME_CAPABILITY_MODEL.md), [continuity design](docs/CONTINUITY.md), and [repository instructions](AGENTS.md) contain implementation details. Tag-triggered binary publishing is documented in the [release guide](docs/RELEASING.md). Linux release checks are in `scripts/release-gate.sh`; Windows native fixtures and recovery notes are in `native/windows/boundary/`.
The [Linux benchmark candidate suite](benchmark/README.md) runs isolated CLI coding tasks
against DeepSeek v4.1 Flash and records independent checks, tokens, cache reads,
and wall time. It is opt-in and uses a real provider credential.

Latch is independent software and has no runtime dependency on the upstream projects studied in `.references/`.

### Agent Skills and MCP

Latch discovers Agent Skills in `.latch/skills`, `.agents/skills`, `.claude/skills`
and their user-level equivalents, loading instructions and resources on demand.
Optional operator-installed language servers add semantic definitions, references,
types, symbols and diagnostics through one `lsp` tool. Servers start only on demand,
with read-only workspace access and no network; no LSP schema or process is added
when unconfigured. Diagnostics never replace validation. See [language intelligence](docs/LSP.md).

Operator-configured MCP servers provide tools over sandboxed stdio or Streamable
HTTP with modern and legacy protocol support. Inspect them with `latch skills`,
`latch mcp --check`, `/skills`, and `/mcp`. See [setup and security boundaries](docs/SKILLS_AND_MCP.md).
