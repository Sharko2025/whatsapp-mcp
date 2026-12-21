import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LangProvider } from "../../src/shared/i18n/react";
import { App } from "./app";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LangProvider>
      <App />
    </LangProvider>
  </StrictMode>,
);
