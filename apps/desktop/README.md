# Kizuna Desktop (Tauri 2, Windows)

## One-time setup (Windows 10/11)
1. **Node 20+** — https://nodejs.org
2. **Rust** — https://rustup.rs (choose the default `x86_64-pc-windows-msvc` toolchain).
3. **Visual Studio Build Tools** with the *Desktop development with C++* workload — https://visualstudio.microsoft.com/visual-cpp-build-tools/
4. **WebView2** — already present on current Windows 10/11; otherwise https://developer.microsoft.com/microsoft-edge/webview2/

## Run / build (from the repo root)
```bash
npm install
npm run desktop:dev      # opens the Kizuna window with hot reload
npm run desktop:build    # produces the installer
```
Installer output: `apps/desktop/src-tauri/target/release/bundle/nsis/Kizuna_0.1.0_x64-setup.exe`
The first Rust compile takes several minutes; later builds are fast.

## Notes
- The installer is **unsigned**, so Windows SmartScreen will warn ("More info → Run anyway"). Code signing needs a paid certificate and is optional for a 4-person app.
- Window: frameless; Kizuna draws its own title bar (drag to move, double-click to maximise). Minimum size 1024×640.
- Shortcuts (desktop app only): `Ctrl+K` search · `Ctrl+1…7` sections (Chats, Memories, Shared Space, Calendar, Together, Focus Room, Settings) · `Ctrl+,` settings.
- Capabilities (`src-tauri/capabilities/default.json`) grant only window controls and notifications.
- CSP is locked down in `tauri.conf.json`; Firebase/Cloudinary hosts are pre-allowed .
- Re-generate icons from a 1024px PNG: `npm run icon -w @kizuna/desktop -- path/to/icon.png`.
