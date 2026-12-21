import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { PROJECT_ROOT } from "../config/env.js";

/**
 * Tầng L3: chạy ĐÚNG lệnh `pnpm mcp` (MCP stdio, như Claude Desktop / Claude Code gọi) trên kho demo, gọi tool như
 * Claude. Kiểm: đủ tool, chữ tin nằm trong khối dữ liệu không tin cậy, daemon không chạy thì không gửi và không xếp hàng.
 */
type ToolText = { content: Array<{ type: string; text?: string }>; isError?: boolean };
const textOf = (r: unknown) => ((r as ToolText).content ?? []).map((c) => c.text ?? "").join("\n");

describe("MCP stdio trên kho demo (L3)", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-l3-"));
  const env = { ...process.env, DATA_DIR: dataDir, LOG_LEVEL: "warn" } as Record<string, string>;
  const tsx = path.join(PROJECT_ROOT, "node_modules", ".bin", "tsx");
  const client = new Client({ name: "l3-test", version: "1.0.0" });

  before(async () => {
    const seeded = spawnSync(tsx, ["src/bin/seed-demo-archive.ts"], { cwd: PROJECT_ROOT, env, encoding: "utf-8" });
    assert.equal(seeded.status, 0, seeded.stderr);
    await client.connect(
      new StdioClientTransport({ command: tsx, args: ["--disable-warning=ExperimentalWarning", "src/bin/run-mcp-stdio-server.ts"], cwd: PROJECT_ROOT, env, stderr: "ignore" }),
    );
  });

  after(async () => {
    await client.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("có tool đọc + gửi, không có tool chạm kill switch", async () => {
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const n of ["list_threads", "read_thread", "search_messages", "sync_status", "send_message", "send_file", "react_to_message", "recall_message", "lookup_phones"]) {
      assert.ok(names.includes(n), `thiếu tool ${n}`);
    }
    assert.ok(!names.some((n) => /kill|setting/i.test(n)), names.join(","));
  });

  it("list_threads -> read_thread: tin của người khác nằm trong khối whatsapp_data", async () => {
    const list = textOf(await client.callTool({ name: "list_threads", arguments: { query: "du an" } }));
    const threadId = /thread_id=([^\s|]+)/.exec(list)?.[1];
    assert.ok(threadId, list);
    assert.match(threadId, /@g\.us$/);
    const read = textOf(await client.callTool({ name: "read_thread", arguments: { thread_id: threadId, limit: 30 } }));
    assert.match(read, /<whatsapp_data_[0-9a-f]+/);
    assert.match(read, /\(group notice\)/);
  });

  it("search_messages tìm không dấu", async () => {
    const r = textOf(await client.callTool({ name: "search_messages", arguments: { query: "chuyen khoan" } }));
    assert.match(r, /chuyển khoản/i);
  });

  it("daemon không chạy: send_message báo lỗi ngay, hàng đợi vẫn trống", async () => {
    const list = textOf(await client.callTool({ name: "list_threads", arguments: { limit: 1 } }));
    const threadId = /thread_id=([^\s|]+)/.exec(list)![1]!;
    const r = (await client.callTool({ name: "send_message", arguments: { thread_id: threadId, text: "thử" } })) as ToolText;
    assert.equal(r.isError, true);
    assert.match(textOf(r), /not ready to send/);
    const outbox = textOf(await client.callTool({ name: "list_outbox", arguments: {} }));
    assert.doesNotMatch(outbox, /thử/);
  });
});
