# Building the Windows `.exe` for DeskBill

Because DeskBill is built inside a cloud web workspace, it cannot compile a Windows `.exe` binary directly inside the browser. Everything needed to package DeskBill as a real standalone Windows program (both an **Installer `.exe`** and a **Portable `.exe`**) is included right in this project.

## Option 1: Build directly on your Windows PC

1. Download or export this project folder to your Windows computer.
2. Make sure **Node.js LTS** is installed (`https://nodejs.org`).
3. Double-click **`build-windows-exe.bat`** in the project folder.
4. When it finishes, File Explorer opens `electron\release\` containing:
   - `DeskBill Setup 1.0.0.exe` (standard Windows installer with Desktop & Start Menu shortcuts)
   - `DeskBill-1.0.0-Portable.exe` (standalone single file you can run from any folder or USB drive)

## Option 2: Build automatically on GitHub (no Node.js required)

1. Push this project to a GitHub repository.
2. Open the repository on GitHub and go to the **Actions** tab.
3. Select **Build Windows EXE** and click **Run workflow**.
4. Once finished, download the **`DeskBill-Windows-EXE`** artifact zip to get both `.exe` files.

## Where your data lives

When running DeskBill as a Windows `.exe`:
- DeskBill stores your records locally inside its own app window (no cloud, no account, no browser tabs).
- Open **Settings** inside DeskBill to connect a standalone `.json` data file in any folder (such as `Documents` or a USB drive) so every change auto-saves directly to that file.
- Use **Save Backup Snapshot (.json)** anytime to save dated backup copies.
