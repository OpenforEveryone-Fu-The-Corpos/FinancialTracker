<div align="center">

<a href="https://www.dllusion.com">
  <img src="assets/dllusion-hero.svg" alt="FinancialTracker (FiT) · Studio DLLusion · www.dllusion.com" width="100%" />
</a>

<br />
<br />

<a href="https://www.dllusion.com"><img src="assets/nav-website.svg" alt="DLLusion Official Website www.dllusion.com" height="34" /></a>&nbsp;
<a href="https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg"><img src="assets/nav-youtube.svg" alt="YouTube .keng" height="34" /></a>&nbsp;
<a href="#architecture"><img src="assets/nav-architecture.svg" alt="Architecture" height="34" /></a>&nbsp;
<a href="#security"><img src="assets/nav-security.svg" alt="Security Model" height="34" /></a>&nbsp;
<a href="#clone"><img src="assets/nav-build.svg" alt="Build from Source" height="34" /></a>&nbsp;
<a href="LICENSE"><img src="assets/nav-license.svg" alt="Noncommercial 1.0.0" height="34" /></a>

<br />

<a href="https://www.dllusion.com">
  <img src="assets/dllusion-badge.svg" alt="Studio DLLusion · www.dllusion.com · .keng" height="32" />
</a>

</div>

<br />

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

<a id="about"></a>

# FinancialTracker · FiT

Developed by **[Studio DLLusion](https://www.dllusion.com)** (`www.dllusion.com`, founded by **.keng**) · free for all people, never for corporate profit or the top 1%.

> **Your money is your business. Not theirs.**

**FinancialTracker (FiT)** is an open, source available desktop application created solo by **.keng** at **Studio DLLusion** ([www.dllusion.com](https://www.dllusion.com)). The mission is to build uncompromising local software with zero paywalls, zero telemetry, and zero corporate control. Everyone is welcome to use the software for noncommercial purposes, inspect its architecture, and contribute to the project. Commercial resale or corporate exploitation is strictly prohibited.

<br />

<img src="assets/dllusion-bento.svg" alt="FinancialTracker (FiT) Core Capabilities Bento Grid" width="100%" />

<br />

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

<a id="screenshots"></a>

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/screenshots/simple-overview.png" alt="Simple Single Page Overview" width="100%" />
      <br />
      <sub><strong>Simple (Single Page)</strong> · Default single column view with Quick Expense bar</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/screenshots/microsoft-overview.png" alt="Microsoft Sorted Overview" width="100%" />
      <br />
      <sub><strong>Microsoft Sorted</strong> · Windows 11 sidebar, ledger table, due items & category bars</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/screenshots/settings-themes.png" alt="Vault Settings, Layouts and Themes" width="100%" />
      <br />
      <sub><strong>Settings & Themes</strong> · Switch layouts, color & gradient themes, languages and backups</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/screenshots/unlock-screen.png" alt="Unlock Local Vault" width="100%" />
      <br />
      <sub><strong>Encrypted Local Vault</strong> · PIN protected local SQLCipher storage & backup restore</sub>
    </td>
  </tr>
</table>

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

<a id="features"></a>

## Core Capabilities

* **Two Workspace Layouts**: Starts in **Simple (Single Page)** for calm one page tracking, or switch to **Microsoft Sorted** for a Windows 11 sidebar layout with dedicated views.
* **Payday Based Cycles**: Every cycle runs from payday to payday and computes what remains until the next payday, per day.
* **Quick Expense Bar & Categories**: Log single expenses in one line directly on the overview, manage custom color categories, inline rename (`F2` or double click), and reorder items.
* **Subscriptions Workbench**: Monthly and yearly recurring items grouped by category, with a visual cycle billing timeline and one click settle for due items.
* **Debts & Installments**: Payoff cycle tracking and live SEPA IBAN validation (masked by default; copied IBANs are excluded from Windows clipboard history and cleared automatically after 20 seconds).
* **Encrypted Local Vault (SQLCipher AES 256 + DPAPI)**: Vault keys are derived via Argon2id and bound to your Windows user account via DPAPI inside a user restricted NTFS folder, with an optional secondary profile protected by its own independent PIN.
* **Privacy Veil & Multi Folder Backups**: Hides ledger contents on window blur, locks with `Ctrl+L` or inactivity, supports live screen capture toggle, and saves encrypted `.fitbackup` snapshots across multiple local or USB folders.
* **Non Retroactive History & EU CSV Export**: Salary updates, subscription price changes, pauses, and deletions apply from the viewed cycle onward so past cycles and carryovers never rewrite. Export cycles to semicolon (`;`) separated EU CSV protected against spreadsheet formula injection.

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

<a id="architecture"></a>

## Architecture Blueprint

<img src="assets/dllusion-architecture.svg" alt="FinancialTracker (FiT) Five Stage Offline Architecture Blueprint" width="100%" />

<br />

<a id="security"></a>

### Security Model

* **Dual Layer Key Sealing**: The vault key is derived from your PIN via Argon2id and bound to your Windows user account via DPAPI. Moving to another PC uses an encrypted `.fitbackup` snapshot.
* **Portable Mode**: Placing `fit.portable` next to the executable stores the vault beside the app on an NTFS volume while preserving Windows user binding.
* **Profile Symmetry**: A secondary database file always exists on disk so the vault folder does not reveal whether a secondary profile PIN has been configured.
* **Clipboard Hygiene**: Copied SEPA IBANs bypass cloud and history clipboards and self clear after 20 seconds.
* **Strict WebView2 CSP**: Outbound network connections are blocked by the Tauri Content Security Policy.

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

<a id="clone"></a>

## Clone & Build from Source

### Requirements

* **Windows 10 / 11 (x64)** with Microsoft Edge WebView2 Runtime
* **Rust Toolchain** (`rustup`, stable MSVC target; the first build compiles bundled SQLCipher and vendored OpenSSL)
* **Node.js** 20 or newer (with `npm`)

### Commands

```bash
git clone https://github.com/OpenforEveryone-Fu-The-Corpos/FinancialTracker.git
cd FinancialTracker

# 1. Install frontend dependencies
npm ci

# 2. Run TypeScript check & production frontend bundle
npm run check

# 3. Run full Rust workspace test suite (domain, SQLCipher storage, core services & Win32 ports)
cargo test --workspace

# 4. Launch in development mode or build the Windows NSIS installer
npm run tauri dev
npm run tauri build
```

The standalone installer is written to `target/release/bundle/nsis/`.

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

## Project Layout

<table>
  <thead>
    <tr>
      <th align="left">Path</th>
      <th align="left">Responsibility</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>crates/fit_domain</code></td>
      <td>Money arithmetic, payday cycle boundaries, rollover rules, LexoRank ordering, and SEPA IBAN validation</td>
    </tr>
    <tr>
      <td><code>crates/fit_storage</code></td>
      <td>SQLCipher AES 256 connection management, schema migrations, checkpoint cache, and repositories</td>
    </tr>
    <tr>
      <td><code>crates/fit_core_services</code></td>
      <td>Application service layer, Argon2id + ChaCha20Poly1305 backup crypto, EU CSV export, and guard log</td>
    </tr>
    <tr>
      <td><code>crates/fit_shell</code></td>
      <td>Tauri v2 desktop shell, Specta typed IPC commands, DPAPI, NTFS ACLs, and Win32 clipboard / window ports</td>
    </tr>
    <tr>
      <td><code>src</code></td>
      <td>React 19 + TypeScript frontend (<code>bindings.ts</code> is generated automatically from Rust commands)</td>
    </tr>
  </tbody>
</table>

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

## Studio & Attribution

<table>
  <thead>
    <tr>
      <th align="left">Role</th>
      <th align="left">Identity</th>
      <th align="left">Official Link</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Studio</strong></td>
      <td><strong>DLLusion</strong></td>
      <td><a href="https://www.dllusion.com">www.dllusion.com</a></td>
    </tr>
    <tr>
      <td><strong>Founder &amp; Lead Developer</strong></td>
      <td><strong>.keng</strong></td>
      <td><a href="https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg">Official YouTube Channel (.keng / DLLusion)</a></td>
    </tr>
    <tr>
      <td><strong>Official Repository</strong></td>
      <td><strong>OpenforEveryone-Fu-The-Corpos</strong></td>
      <td><a href="https://github.com/OpenforEveryone-Fu-The-Corpos/FinancialTracker">FinancialTracker on GitHub</a></td>
    </tr>
    <tr>
      <td><strong>Community</strong></td>
      <td>All Contributors</td>
      <td><a href="https://github.com/OpenforEveryone-Fu-The-Corpos/FinancialTracker/graphs/contributors">GitHub Contributors</a></td>
    </tr>
  </tbody>
</table>

> **Required Notice:**
> `Required Notice: Copyright (c) 2026 DLLusion (https://www.dllusion.com) / .keng (https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg)`
> In any redistribution, fork, modification, or derivative work, the studio name **DLLusion**, the official website [www.dllusion.com](https://www.dllusion.com), the founder and author name **.keng**, and the link to the [official YouTube channel](https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg) must remain intact in accordance with [LICENSE](LICENSE) and [NOTICE](NOTICE).

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

## Contributing, Disclaimer & License

* **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on reporting issues and submitting pull requests.
* **Disclaimer**: FiT is not financial advice. Always keep your own encrypted `.fitbackup` copies.
* **License**: Licensed under the **PolyForm Noncommercial License 1.0.0**. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for full legal terms.

<br />

<div align="center">
  <a href="https://www.dllusion.com">
    <img src="assets/dllusion-footer.svg" alt="The DLLusion Pledge · www.dllusion.com" width="100%" />
  </a>
</div>
