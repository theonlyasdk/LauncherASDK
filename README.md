# LauncherASDK

A Tauri desktop launcher for discovering, categorizing, downloading, and running GitHub Releases from `theonlyasdk` repositories.

## Features

- Scans GitHub repositories and organizes apps by category (`Tauri`, `Python`, `Android`, `Extensions`, `MCP Servers`, `Web Apps`, `Libraries`, `Windows Apps`, `Linux Apps`, `Lazarus Apps`, `Antigravity Plugins`, `Golang Apps`, `CLI`, `Other`).
- Streams GitHub Release assets (`.exe`, `.msi`, `.zip`) with live progress, speed, and ETA.
- Launches and stops local processes with live stdout/stderr output inspection.
- Keyboard-driven Tinder-style sorting dialog (`Sort`) with persistent category overrides (`categories.json`).

## Development

```bash
npm install
npm run tauri dev
```

## Build

```bash
npm run tauri build
```
