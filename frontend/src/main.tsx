import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorBoundary";

function renderFatalBootError(err: unknown) {
  const rootEl = document.getElementById("root");
  if (!rootEl) return;
  const message =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Failed to initialize UI";
  const stack = err instanceof Error ? err.stack ?? "" : "";

  rootEl.replaceChildren();
  const wrapper = document.createElement("div");
  wrapper.style.cssText =
    "min-height:100vh;width:100%;background:#12151c;color:#e2e8f0;display:flex;align-items:center;justify-content:center;padding:24px;font-family:Inter,system-ui,sans-serif;";

  const card = document.createElement("div");
  card.style.cssText =
    "max-width:680px;width:100%;background:#1e2330;border:1px solid #5b2b34;border-radius:12px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,0.55);";

  const label = document.createElement("div");
  label.textContent = "Startup Error";
  label.style.cssText =
    "font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#f87171;margin-bottom:6px;";

  const title = document.createElement("h1");
  title.textContent = message;
  title.style.cssText = "margin:0 0 10px;font-size:17px;font-weight:700;color:#f8fafc;";

  const hint = document.createElement("p");
  hint.textContent =
    "If you recently updated packages or .env, restart `npm run dev` in frontend/ and hard-reload this page.";
  hint.style.cssText = "margin:0 0 12px;font-size:13px;color:#94a3b8;line-height:1.45;";

  const pre = document.createElement("pre");
  pre.textContent = stack || message;
  pre.style.cssText =
    "margin:0 0 14px;padding:10px;border-radius:8px;background:#12151c;border:1px solid #323b4f;color:#cbd5e1;font-size:11px;overflow:auto;max-height:240px;white-space:pre-wrap;word-break:break-word;";

  const reloadBtn = document.createElement("button");
  reloadBtn.type = "button";
  reloadBtn.textContent = "Reload Page";
  reloadBtn.style.cssText =
    "padding:8px 14px;border-radius:7px;border:none;background:#2563eb;color:#ffffff;font-size:12.5px;font-weight:600;cursor:pointer;";
  reloadBtn.addEventListener("click", () => window.location.reload());

  card.append(label, title, hint, pre, reloadBtn);
  wrapper.append(card);
  rootEl.append(wrapper);
}

async function bootstrap() {
  const rootEl = document.getElementById("root");
  if (!rootEl) return;

  try {
    const { default: App } = await import("./App");
    createRoot(rootEl).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>
    );
  } catch (err) {
    console.error("[Trace-Twin-Coder] Boot failure:", err);
    renderFatalBootError(err);
  }
}

void bootstrap();
