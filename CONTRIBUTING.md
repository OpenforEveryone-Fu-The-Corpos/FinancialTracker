# Contributing to FinancialTracker (FiT)

<p align="center">
  <a href="https://www.dllusion.com">
    <img src="assets/dllusion-badge.svg" alt="Studio DLLusion · www.dllusion.com · .keng" height="32" />
  </a>
</p>

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

## Contributing to Free Software by Studio DLLusion

Welcome! **FinancialTracker (FiT)** is a solo project by **.keng** under **[Studio DLLusion](https://www.dllusion.com)** (`www.dllusion.com`), created for all people, never for corporate profit or paywalls. Community contributions that improve stability, security, performance, or usability are warmly welcome.

### 1. Core Project Principles

Before submitting changes, please verify that your contribution upholds these principles:

1. **100% Offline Operation**: Zero cloud dependencies, zero telemetry, zero outbound HTTP requests, and no weakening of the strict Tauri Content Security Policy.
2. **Honest Security Boundaries**: Cryptographic and OS security guarantees must be documented accurately and verified by tests.
3. **Immutable License & Attribution**: The [`LICENSE`](LICENSE) (PolyForm Noncommercial License 1.0.0) and [`NOTICE`](NOTICE) files as well as the **DLLusion / www.dllusion.com / .keng** source code headers including the official website (`https://www.dllusion.com`) and official YouTube channel link (`https://www.youtube.com/channel/UC4IqXVd9iyJKWGw0u-aQWBg`) must never be removed or weakened. Any new source files must carry the same Studio DLLusion header.
4. **Noncommercial Use Only**: By submitting a pull request, you confirm that your contribution is made permanently available for the noncommercial community under the PolyForm Noncommercial License 1.0.0 and [`NOTICE`](NOTICE).

### 2. Pull Request Workflow

1. **Fork the repository**: Create a fork of [`OpenforEveryone-Fu-The-Corpos/FinancialTracker`](https://github.com/OpenforEveryone-Fu-The-Corpos/FinancialTracker) on GitHub.
2. **Create a topic branch**: Create a dedicated branch for your fix or feature.
3. **Run all local verification gates**:
   ```powershell
   npm run check
   cargo test --workspace
   ```
   All TypeScript checks, production Vite bundle checks, and Rust workspace tests must pass cleanly. Never commit build artifacts (`target/`, `node_modules/`, `dist/`, `.exe`) or local vault files.
4. **Open a Pull Request**: Clearly describe the problem, your solution, and how you verified it.

### 3. Reporting Issues

* Describe clear reproduction steps, your Windows version (Windows 10 or 11), and expected versus actual behavior.
* **Security note**: Never attach real `.fitbackup` files, PINs, passwords, or personal financial records to public issues.

<img src="assets/dllusion-divider.svg" alt="" width="100%" />

<p align="center">
  Studio <strong>DLLusion</strong> · <a href="https://www.dllusion.com">www.dllusion.com</a> · Founded by <strong>.keng</strong>
</p>
