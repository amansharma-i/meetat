# MeetAt Desktop (Tauri v2)

This lightweight desktop shell wraps the MeetAt Next.js web studio into native **Windows (.msi/.exe)**, **macOS (.dmg)**, and **Linux (.AppImage)** binaries.

## Setup
1. Install Rust and the Tauri CLI:
   ```bash
   npm install -D @tauri-apps/cli
   ```
2. Update `frontendDist` in [tauri.conf.json](./src-tauri/tauri.conf.json) to your deployed HTTPS URL (e.g., `https://meetat.app`).
3. Run in dev mode while `npm run dev` is running:
   ```bash
   npx tauri dev
   ```
4. Build production installers:
   ```bash
   npx tauri build
   ```
