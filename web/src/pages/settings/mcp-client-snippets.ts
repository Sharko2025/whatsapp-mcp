import type { en } from "../../i18n/settingsMcp.en";

/**
 * Đoạn cấu hình để chép vào từng ứng dụng AI (mục Kết nối AI). Token chỉ có lúc vừa tạo; không có token thì dùng chữ giữ
 * chỗ <TOKEN> để người dùng tự điền token đã cất.
 */
export type McpClientId = "claude-code" | "claude-ai" | "chatgpt" | "gemini-cli" | "antigravity";

/**
 * Thứ tự tab: Claude.ai / Claude Desktop trước (đa số người dùng), chọn sẵn sau khi tạo token. `hint` là khóa từ điển
 * settingsMcp.* (chữ hướng dẫn nhiều dòng = các bước); đoạn cấu hình (mcpClientSnippet) không dịch.
 */
export const MCP_CLIENTS = [
  { id: "claude-ai", label: "Claude.ai / Claude Desktop", hint: "hintClaudeAi" },
  { id: "chatgpt", label: "ChatGPT Desktop", hint: "hintChatgpt" },
  { id: "claude-code", label: "Claude Code", hint: "hintClaudeCode" },
  { id: "gemini-cli", label: "Gemini CLI", hint: "hintGeminiCli" },
  { id: "antigravity", label: "Antigravity", hint: "hintAntigravity" },
] as const satisfies ReadonlyArray<{ id: McpClientId; label: string; hint: Extract<keyof typeof en, `hint${string}`> }>;

const SERVER_NAME = "wa-mcp";

export function mcpClientSnippet(client: McpClientId, url: string, token: string | null): string {
  const t = token ?? "<TOKEN>";
  const json = (urlKey: "httpUrl" | "serverUrl") =>
    JSON.stringify({ mcpServers: { [SERVER_NAME]: { [urlKey]: url, headers: { Authorization: `Bearer ${t}` } } } }, null, 2);
  switch (client) {
    case "claude-code":
      return `claude mcp add --transport http ${SERVER_NAME} ${url} \\\n  --header "Authorization: Bearer ${t}"`;
    case "claude-ai":
      return `Server URL: ${url}\nName:       Pebsteel WhatsApp MCP\nAPI key:    ${t}`;
    case "chatgpt":
      return `Name:   Pebsteel WhatsApp MCP\nType:   Streamable HTTP\nURL:    ${url}\nHeader: Authorization = Bearer ${t}`;
    case "gemini-cli":
      return json("httpUrl");
    case "antigravity":
      return json("serverUrl");
  }
}
