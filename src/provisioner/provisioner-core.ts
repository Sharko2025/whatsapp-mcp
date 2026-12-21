import { randomBytes } from "node:crypto";
import type { DockerApi } from "./docker-engine-client.js";

/**
 * Provisioner: chương trình DUY NHẤT giữ docker.sock. Chỉ làm 6 việc với container WhatsApp MCP của người dùng:
 * tạo, chạy, tạm dừng, khởi động lại (tạo lại từ image hiện tại, giữ dữ liệu + khóa ký), xóa, đọc tài nguyên.
 * Gateway chỉ gửi được mã người dùng (u<số>) và email - kiểm theo mẫu chặt. Image, mạng, trần RAM, quyền, đường gắn
 * dữ liệu đều ghi cứng ở đây: bị chiếm gateway cũng không mượn được Docker để chạy thứ khác hay gắn ổ đĩa máy chủ.
 */
export type ProvisionerConfig = {
  image: string;
  network: string;
  /** Địa chỉ ngoài (để mục Kết nối AI trong container hiện đúng <PUBLIC_URL>/mcp) */
  publicUrl: string;
  memoryMb: number;
};

const ID = /^u\d{1,6}$/;
const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/;
const containerName = (id: string) => `wamcp-${id}`;
const volumeName = (id: string) => `wamcp-data-${id}`;
export const INSTANCE_LABEL = "wa-mcp.instance";

export class ProvisionError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const checkId = (id: string) => {
  if (!ID.test(id)) throw new ProvisionError(400, "Mã người dùng sai dạng");
};

async function call(docker: DockerApi, method: string, path: string, body?: unknown, okStatus: number[] = [200, 201, 204, 304]) {
  const r = await docker(method, path, body);
  if (!okStatus.includes(r.status)) {
    const msg = (r.json as { message?: string } | null)?.message ?? `Docker trả ${r.status}`;
    throw new ProvisionError(r.status === 404 ? 404 : r.status === 409 ? 409 : 502, msg);
  }
  return r.json;
}

function containerSpec(cfg: ProvisionerConfig, id: string, env: string[]) {
  return {
    Image: cfg.image,
    Env: env,
    Labels: { [INSTANCE_LABEL]: id },
    ExposedPorts: { "3210/tcp": {} },
    HostConfig: {
      Memory: cfg.memoryMb * 1024 * 1024,
      RestartPolicy: { Name: "unless-stopped" },
      NetworkMode: cfg.network,
      Mounts: [{ Type: "volume", Source: volumeName(id), Target: "/app/data" }],
      // Không cổng ra máy, không quyền đặc biệt
      PortBindings: {},
      Privileged: false,
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges"],
      LogConfig: { Type: "json-file", Config: { "max-size": "10m", "max-file": "3" } },
    },
  };
}

/**
 * Chỉ đụng container / volume do chính wa-mcp tạo (nhãn wa-mcp.instance = đúng mã). Máy server dùng chung với dịch vụ khác
 * (vd zalo-mcp): tên trùng nhầm của dịch vụ khác thì từ chối 409, không bao giờ dừng hay xóa. Không có thì false.
 */
async function ownsContainer(docker: DockerApi, id: string): Promise<boolean> {
  const r = await docker("GET", `/containers/${containerName(id)}/json`);
  if (r.status === 404) return false;
  if (r.status !== 200) throw new ProvisionError(502, `Docker trả ${r.status}`);
  if ((r.json as { Config?: { Labels?: Record<string, string> } } | null)?.Config?.Labels?.[INSTANCE_LABEL] !== id) {
    throw new ProvisionError(409, "Container không phải của WhatsApp MCP");
  }
  return true;
}
async function ownsVolume(docker: DockerApi, id: string): Promise<boolean> {
  const r = await docker("GET", `/volumes/${volumeName(id)}`);
  if (r.status === 404) return false;
  if (r.status !== 200) throw new ProvisionError(502, `Docker trả ${r.status}`);
  if ((r.json as { Labels?: Record<string, string> } | null)?.Labels?.[INSTANCE_LABEL] !== id) {
    throw new ProvisionError(409, "Volume không phải của WhatsApp MCP");
  }
  return true;
}

/** 1. Tạo: sinh khóa ký riêng, tạo volume + container, chạy. Trả khóa ký MỘT lần để gateway cất (mã hóa) */
export async function createInstance(docker: DockerApi, cfg: ProvisionerConfig, id: string, email: string): Promise<{ secretHex: string }> {
  checkId(id);
  const e = email.toLowerCase();
  if (!EMAIL.test(e)) throw new ProvisionError(400, "Email sai dạng");
  const secretHex = randomBytes(32).toString("hex");
  const env = [
    "DEPLOY_MODE=gateway",
    `GATEWAY_OWNER_EMAIL=${e}`,
    `GATEWAY_SHARED_SECRET=${secretHex}`,
    `MCP_INSTANCE_ID=${id}`,
    `DASHBOARD_ALLOWED_HOSTS=${containerName(id)}:3210`,
    `PUBLIC_URL=${cfg.publicUrl}`,
    "DASHBOARD_HOST=0.0.0.0",
  ];
  await call(docker, "POST", "/volumes/create", { Name: volumeName(id), Labels: { [INSTANCE_LABEL]: id } });
  await call(docker, "POST", `/containers/create?name=${containerName(id)}`, containerSpec(cfg, id, env));
  await call(docker, "POST", `/containers/${containerName(id)}/start`);
  return { secretHex };
}

/** 2. Chạy (sau tạm dừng) · 3. Tạm dừng: dữ liệu giữ nguyên */
export async function startInstance(docker: DockerApi, id: string): Promise<void> {
  checkId(id);
  if (!(await ownsContainer(docker, id))) throw new ProvisionError(404, "Không có container này");
  await call(docker, "POST", `/containers/${containerName(id)}/start`);
}
export async function stopInstance(docker: DockerApi, id: string): Promise<void> {
  checkId(id);
  if (!(await ownsContainer(docker, id))) throw new ProvisionError(404, "Không có container này");
  await call(docker, "POST", `/containers/${containerName(id)}/stop?t=15`);
}

/** 4. Khởi động lại = tạo lại container từ image hiện tại (lên phiên bản mới), giữ nguyên biến môi trường + volume dữ liệu */
export async function recreateInstance(docker: DockerApi, cfg: ProvisionerConfig, id: string): Promise<void> {
  checkId(id);
  const info = (await call(docker, "GET", `/containers/${containerName(id)}/json`)) as { Config?: { Env?: string[]; Labels?: Record<string, string> } };
  if (info.Config?.Labels?.[INSTANCE_LABEL] !== id) throw new ProvisionError(409, "Container không phải của WhatsApp MCP");
  // Dừng êm trước (daemon dọn khóa, đóng phiên WhatsApp gọn) rồi mới xóa
  await call(docker, "POST", `/containers/${containerName(id)}/stop?t=15`, undefined, [204, 304]);
  const keep = (info.Config.Env ?? []).filter((v) => /^(DEPLOY_MODE|GATEWAY_OWNER_EMAIL|GATEWAY_SHARED_SECRET|MCP_INSTANCE_ID|DASHBOARD_ALLOWED_HOSTS|DASHBOARD_HOST)=/.test(v));
  await call(docker, "DELETE", `/containers/${containerName(id)}?force=true`);
  await call(docker, "POST", `/containers/create?name=${containerName(id)}`, containerSpec(cfg, id, [...keep, `PUBLIC_URL=${cfg.publicUrl}`]));
  await call(docker, "POST", `/containers/${containerName(id)}/start`);
}

/** 5. Xóa container; xóa luôn dữ liệu chỉ khi admin chọn (không khôi phục được) */
export async function deleteInstance(docker: DockerApi, id: string, deleteData: boolean): Promise<void> {
  checkId(id);
  if (await ownsContainer(docker, id)) {
    await call(docker, "POST", `/containers/${containerName(id)}/stop?t=15`, undefined, [204, 304, 404]);
    await call(docker, "DELETE", `/containers/${containerName(id)}?force=true`, undefined, [204, 404]);
  }
  if (deleteData && (await ownsVolume(docker, id))) await call(docker, "DELETE", `/volumes/${volumeName(id)}?force=true`, undefined, [204, 404]);
}

/** Dấu phiên bản đóng vào image lúc build (Dockerfile: nhãn wa-mcp.revision / wa-mcp.built-at) */
export const REVISION_LABEL = "wa-mcp.revision";
export const BUILT_AT_LABEL = "wa-mcp.built-at";
export type BuildInfo = { revision: string | null; builtAt: string | null };
/** `build`: bản container đang chạy (lúc tạo); `current`: cùng image với bản mới nhất (`cfg.image`) - false = cần Khởi động lại */
export type InstanceStats = {
  id: string;
  state: string;
  health: string | null;
  memoryBytes: number;
  memoryLimitBytes: number;
  cpuPercent: number;
  diskBytes: number;
  build: BuildInfo;
  current: boolean | null;
};
export type HostStats = { memTotalBytes: number; cpus: number; instances: InstanceStats[]; image: BuildInfo | null };

const buildOf = (labels: Record<string, string> | null | undefined): BuildInfo => ({
  revision: labels?.[REVISION_LABEL] || null,
  builtAt: labels?.[BUILT_AT_LABEL] || null,
});

/** 6. Đọc tài nguyên: RAM, CPU của từng container wamcp-*, dung lượng volume dữ liệu, RAM + CPU của máy */
export async function readStats(docker: DockerApi, image?: string): Promise<HostStats> {
  const filters = encodeURIComponent(JSON.stringify({ label: [INSTANCE_LABEL] }));
  const list = (await call(docker, "GET", `/containers/json?all=true&filters=${filters}`)) as Array<{ Labels: Record<string, string>; State: string; Status: string; ImageID?: string }>;
  // Image mới nhất (bản deploy gần nhất): container khác Id là đang chạy bản cũ
  const img = image ? await docker("GET", `/images/${encodeURIComponent(image)}/json`) : null;
  const latest = img && img.status === 200 ? (img.json as { Id?: string; Config?: { Labels?: Record<string, string> } }) : null;
  const df = (await call(docker, "GET", "/system/df?type=volume")) as { Volumes?: Array<{ Name: string; UsageData?: { Size?: number } }> };
  const info = (await call(docker, "GET", "/info")) as { MemTotal?: number; NCPU?: number };
  const sizes = new Map((df.Volumes ?? []).map((v) => [v.Name, Math.max(0, v.UsageData?.Size ?? 0)]));
  const instances = await Promise.all(
    list.map(async (c) => {
      const id = c.Labels[INSTANCE_LABEL] ?? "?";
      let memoryBytes = 0;
      let memoryLimitBytes = 0;
      let cpuPercent = 0;
      if (c.State === "running" && ID.test(id)) {
        const s = (await call(docker, "GET", `/containers/${containerName(id)}/stats?stream=false`)) as {
          memory_stats?: { usage?: number; limit?: number; stats?: { inactive_file?: number } };
          cpu_stats?: { cpu_usage?: { total_usage?: number }; system_cpu_usage?: number; online_cpus?: number };
          precpu_stats?: { cpu_usage?: { total_usage?: number }; system_cpu_usage?: number };
        };
        memoryBytes = Math.max(0, (s.memory_stats?.usage ?? 0) - (s.memory_stats?.stats?.inactive_file ?? 0));
        memoryLimitBytes = s.memory_stats?.limit ?? 0;
        const cpuDelta = (s.cpu_stats?.cpu_usage?.total_usage ?? 0) - (s.precpu_stats?.cpu_usage?.total_usage ?? 0);
        const sysDelta = (s.cpu_stats?.system_cpu_usage ?? 0) - (s.precpu_stats?.system_cpu_usage ?? 0);
        cpuPercent = cpuDelta > 0 && sysDelta > 0 ? Math.round((cpuDelta / sysDelta) * (s.cpu_stats?.online_cpus ?? 1) * 1000) / 10 : 0;
      }
      const health = /\((healthy|unhealthy|health: starting)\)/.exec(c.Status)?.[1] ?? null;
      const current = latest?.Id && c.ImageID ? c.ImageID === latest.Id : null;
      return { id, state: c.State, health, memoryBytes, memoryLimitBytes, cpuPercent, diskBytes: sizes.get(volumeName(id)) ?? 0, build: buildOf(c.Labels), current };
    }),
  );
  return { memTotalBytes: info.MemTotal ?? 0, cpus: info.NCPU ?? 0, instances, image: latest ? buildOf(latest.Config?.Labels) : null };
}
