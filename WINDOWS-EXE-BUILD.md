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
- On first launch, DeskBill **automatically creates** `Documents\DeskBill\deskbill-data.json` and a `Documents\DeskBill\backups\` folder (no manual setup required).
- Every change to invoices, clients, services, user accounts, or settings auto-saves atomically straight to that file.
- Open **Settings** inside DeskBill to open either folder in File Explorer or click **Save Backup Snapshot (.json)** to drop a dated backup directly into `Documents\DeskBill\backups\`.
- Default first-time login: username **`admin`**, password **`admin`** (you'll be prompted to change it after signing in). Only administrators can create new user accounts under **Users**.
