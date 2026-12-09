# Trace-Twin-Coder (WIP)

**Interactive codebase call-graph, blast-radius, and duplicate-code explorer.**

> **Status:** Active development (working MVP). Core backend indexer, FastAPI service, and interactive React Flow frontend are functional; APIs and UI are still evolving.

---

## The Idea

Understanding an unfamiliar codebase—or checking what breaks before editing a function—usually means grepping across dozens of files. **Trace-Twin-Coder** turns a repository into an interactive, zoomable map so you can:

1. **Explore structure at your own pace (LOD Map):** Start at top-level folders, double-click (or click `+N`) to expand subfolders, files, classes, and functions, and collapse back with `−`.
2. **Trace Blast Radius:** Pick any function and see every direct and indirect caller upstream, color-coded by hop depth, with unrelated nodes and edges dimmed.
3. **Spot Duplicate Logic (Twin Clones):** Detect exact and near-miss code clones across functions using normalized token shingling, and inspect them side by side with a line-by-line diff and refactor folder hint.
4. **Inspect Symbols & Cross-File Usage:** View syntax-highlighted source code, incoming/outgoing calls with confidence levels (`certain`, `likely`, `possible`), unresolved dynamic calls, file/folder connection tables, and GitHub / VS Code deep links.

---

## Supported Languages

- **Python** (`.py`) via stdlib `ast` & `tokenize`
- **JavaScript / TypeScript** (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx`) via Tree-sitter
- **8 Additional Languages** via `tree-sitter-language-pack`: **Java**, **Go**, **C++**, **C**, **C#**, **Rust**, **PHP**, **Ruby**

---

## Project Structure

- `backend/` — FastAPI server, repository discovery, AST/Tree-sitter extractors, call/import resolver, clone detector, GitHub shallow cloner, and CLI (`python -m app.cli index <path> --out <graph.json>`).
- `frontend/` — Vite + React + TypeScript + `@xyflow/react` + `@dagrejs/dagre` interactive map, Inspector drawer, Blast Radius panel, and Compare modal.
- `render.yaml` & `backend/Dockerfile` — Render deployment configuration for the backend service.

---

## Running Locally

### 1. Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Or index a local repository directly to JSON via the CLI:

```powershell
cd backend
.\.venv\Scripts\python.exe -m app.cli index tests/fixtures/sample_shop --out ../frontend/public/demos/sample_shop.json --pretty
```

### 2. Frontend (Vite + React)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The built-in `sample_shop` demo loads immediately even if the backend is offline, or you can paste any public `https://github.com/<owner>/<repo>` URL in the repo picker when the backend is running.

### 3. Tests & Build Checks

```powershell
# Backend tests
.\backend\.venv\Scripts\pytest.exe backend/tests -v

# Frontend production build
cd frontend
npm run build
```
