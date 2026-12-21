import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LangProvider } from "../../src/shared/i18n/react";
import { App } from "./app";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Thiếu phần tử #root trong index.html");

createRoot(root).render(
  <StrictMode>
    {/* Ngôn ngữ giao diện (Anh / Việt): chọn lưu ở kho.lang + cookie lang, mặc định theo trình duyệt rồi tiếng Anh */}
    <LangProvider>
      <App />
    </LangProvider>
  </StrictMode>,
);
