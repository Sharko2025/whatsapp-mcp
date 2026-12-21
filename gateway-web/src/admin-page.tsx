import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api, fmtBytes, fmtTime, type BuildInfo, type EmailSettingsView, type LogEntry, type Overview, type UserRow } from "./api";
import { LOGO_FULL_COLOR } from "./ui";

const REPO_COMMIT_URL = "https://github.com/Sharko2025/whatsapp-mcp/commit/";
/** "30e6e6a · build 08:30 21-12"; null = không có dấu (chạy ngoài Docker / image cũ chưa đóng dấu) */
const buildLabel = (b: BuildInfo | null | undefined) =>
  b?.revision ? `${b.revision.slice(0, 7)}${b.builtAt ? ` · build ${fmtTime(b.builtAt)}` : ""}` : null;

/** Mã commit có link sang GitHub */
function Revision({ b }: { b: BuildInfo | null | undefined }) {
  if (!b?.revision) return <span className="text-ink-soft">không rõ</span>;
  return (
    <a href={`${REPO_COMMIT_URL}${b.revision}`} target="_blank" rel="noreferrer" className="font-mono text-[12.5px] text-brand-600 hover:underline" title={buildLabel(b) ?? undefined}>
      {b.revision.slice(0, 7)}
    </a>
  );
}

type MenuAt = { email: string; right: number; top?: number; bottom?: number };
const MENU_HEIGHT = 260;

/**
 * Menu ⋯ của một dòng: vẽ nổi trên cả trang (portal, position fixed) - nằm trong bảng có thanh cuộn ngang thì bị cắt mất.
 * Gần đáy màn hình thì mở lên trên. Bấm ra ngoài, Esc, cuộn hay đổi cỡ cửa sổ thì đóng.
 */
function FloatingMenu({ at, onClose, children }: { at: MenuAt; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.("[data-row-menu-button]")) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);
  return createPortal(
    <div ref={ref} role="menu" className="card fixed z-50 flex w-56 flex-col p-1.5 text-left" style={{ right: at.right, top: at.top, bottom: at.bottom }}>
      {children}
    </div>,
    document.body,
  );
}

type Tab = "users" | "access" | "system" | "log";
const TABS: Array<[Tab, string]> = [
  ["users", "Người dùng"],
  ["access", "Truy cập"],
  ["system", "Hệ thống & Email"],
  ["log", "Nhật ký"],
];

/** Trang Quản trị (/admin), theo mockup. Admin quản lý tài khoản + container; không có đường nào xem tin nhắn của ai */
export function AdminPage({ me }: { me: string }) {
  const [tab, setTab] = useState<Tab>("users");
  const [ov, setOv] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const load = useCallback(() => {
    api
      .overview()
      .then((o) => {
        setOv(o);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Lỗi"));
  }, []);
  useEffect(load, [load]);
  /** Chạy một thao tác, báo lỗi / xong, tải lại số liệu */
  const act = useCallback(
    async (label: string, f: () => Promise<unknown>) => {
      setNotice(null);
      try {
        await f();
        setNotice(`${label}: xong`);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Lỗi");
      }
      load();
    },
    [load],
  );

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line bg-surface px-5">
        <div className="flex items-center gap-2">
          {/* Logo gốc cao 64px (nhỏ hơn mức tối thiểu 100px của bộ nhận diện: ngoại lệ cho thanh tiêu đề); lề âm bù khoảng trống trong viewBox */}
          <img src={LOGO_FULL_COLOR} alt="Pebsteel" style={{ height: 64, width: "auto", marginLeft: -13 }} />
          <span className="text-[16px] font-bold text-brand-500">WhatsApp MCP · Quản trị</span>
        </div>
        <nav aria-label="Quản trị" className="flex gap-1 self-stretch">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`flex min-h-12 items-center gap-1.5 border-b-[3px] px-3.5 pt-[3px] text-[14px] ${tab === id ? "border-brand-500 font-bold text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
            >
              {label}
              {id === "users" && (ov?.requests.length ?? 0) > 0 && (
                <span className="rounded-full bg-brand-500 px-1.5 text-[11px] font-bold text-white">{ov!.requests.length}</span>
              )}
            </button>
          ))}
        </nav>
        <span className="ml-auto py-2 text-[13px] text-ink-soft">{me}</span>
        <a href="/" className="text-[13px] text-brand-600 hover:underline">
          Về WhatsApp MCP của tôi
        </a>
        <a href="/auth/logout" className="text-[13px] text-ink-soft hover:underline">
          Đăng xuất
        </a>
      </header>
      <main className="mx-auto flex max-w-[1280px] flex-col gap-4 p-5">
        {error && (
          <p className="m-0 rounded-lg bg-brand-100 px-4 py-2.5 text-[13.5px] text-ink" role="alert">
            <span aria-hidden="true">✕ </span>
            {error}
          </p>
        )}
        {notice && !error && (
          <p className="m-0 rounded-lg bg-brand-50 px-4 py-2.5 text-[13.5px] text-ink">
            <span aria-hidden="true">✓ </span>
            {notice}
          </p>
        )}
        {ov && !ov.provisionerOk && (
          <p className="m-0 rounded-lg bg-brand-100 px-4 py-2.5 text-[13.5px] text-ink">
            <span aria-hidden="true">▲ </span>Không đọc được provisioner: số đo tài nguyên trống, tạo / dừng / xóa container sẽ lỗi.
          </p>
        )}
        {!ov ? (
          <p className="text-[14px] text-ink-soft">Đang tải...</p>
        ) : tab === "users" ? (
          <UsersTab ov={ov} act={act} />
        ) : tab === "access" ? (
          <AccessTab ov={ov} act={act} />
        ) : tab === "system" ? (
          <SystemTab ov={ov} act={act} />
        ) : (
          <LogTab />
        )}
      </main>
    </div>
  );
}

type Act = (label: string, f: () => Promise<unknown>) => Promise<void>;

function Tile({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="m-0 text-[12.5px] text-ink-soft">{k}</p>
      <p className="m-0 mt-1 text-[22px] font-bold">
        {v} {sub && <span className="text-[13px] font-normal text-ink-soft">{sub}</span>}
      </p>
    </div>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mt-1 h-1.5 w-[72px] overflow-hidden rounded bg-tile" aria-hidden="true">
      <div className="h-full bg-brand-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

const DISK_QUOTA = 12.5e9;

function UsersTab({ ov, act }: { ov: Overview; act: Act }) {
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<UserRow | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = (email: string, el: HTMLElement) => {
    if (menu?.email === email) return setMenu(null);
    const r = el.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < MENU_HEIGHT && r.top > MENU_HEIGHT;
    setMenu({ email, right: window.innerWidth - r.right, ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
  };
  const outdated = ov.users.filter((u) => u.stats?.current === false);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [approveAdmin, setApproveAdmin] = useState<Record<number, boolean>>({});
  const running = ov.users.filter((u) => u.stats?.state === "running").length;
  const ram = ov.users.reduce((s, u) => s + (u.stats?.memoryBytes ?? 0), 0);
  const disk = ov.users.reduce((s, u) => s + (u.stats?.diskBytes ?? 0), 0);
  const isAdminEmail = (e: string) => ov.admins.some((a) => a.email === e);

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile k="Người dùng" v={String(ov.users.length)} sub={ov.requests.length ? `· ${ov.requests.length} yêu cầu chờ duyệt` : undefined} />
        <Tile k="Container đang chạy" v={String(running)} sub={`/ ${ov.users.length}`} />
        <Tile k="RAM các WhatsApp MCP" v={fmtBytes(ram)} sub={ov.host ? `/ ${fmtBytes(ov.host.memTotalBytes)} máy` : undefined} />
        <Tile k="Ổ đĩa dữ liệu" v={fmtBytes(disk)} />
      </div>

      {ov.requests.length > 0 && (
        <section className="card px-4 py-3">
          <h2 className="m-0 mb-1 text-[15px] font-bold">Yêu cầu chờ duyệt ({ov.requests.length})</h2>
          {ov.requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 border-t border-tile py-2.5 text-[13.5px]">
              <b className="w-[230px]">{r.email}</b>
              <span className="w-[110px] text-ink-soft">{fmtTime(r.createdAt)}</span>
              <span className="min-w-0 flex-1 text-ink-soft">{r.note ? `“${r.note}”` : "(không ghi chú)"}</span>
              {rejecting === r.id ? (
                <>
                  <input className="input w-56" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do từ chối" aria-label="Lý do từ chối" />
                  <button type="button" className="btn" onClick={() => setRejecting(null)}>
                    Hủy
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void act(`Từ chối ${r.email}`, () => api.reject(r.id, reason)).then(() => setRejecting(null))}
                  >
                    Từ chối
                  </button>
                </>
              ) : (
                <>
                  <label className="flex items-center gap-1.5 text-[13px]">
                    <input type="checkbox" checked={!!approveAdmin[r.id]} onChange={(e) => setApproveAdmin({ ...approveAdmin, [r.id]: e.target.checked })} />
                    Cấp quyền admin
                  </label>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setReason("");
                      setRejecting(r.id);
                    }}
                  >
                    Từ chối
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => void act(`Tạo tài khoản ${r.email}`, () => api.approve(r.id, !!approveAdmin[r.id]))}>
                    Tạo tài khoản
                  </button>
                </>
              )}
            </div>
          ))}
        </section>
      )}

      {outdated.length > 0 && (
        <div className="rounded-lg bg-brand-100 px-4 py-3 text-[13.5px] text-ink">
          <span aria-hidden="true">▲ </span>
          {outdated.length} container còn chạy bản cũ ({outdated.map((u) => u.email).join(", ")}). Bấm ⋯ › <b>Khởi động lại</b> để lên bản{" "}
          {buildLabel(ov.latestImage) ?? "mới"}; dữ liệu giữ nguyên.
        </div>
      )}
      <section className="card px-2 pb-2 pt-1">
        <div className="flex items-center px-2 py-2.5">
          <h2 className="m-0 mr-auto text-[15px] font-bold">Người dùng</h2>
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            + Thêm người dùng
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr>
                {["Email Google", "Số WhatsApp", "Trạng thái", "Gửi tin", "Token", "RAM", "CPU", "Ổ đĩa", "Phiên bản", "Tạo lúc", ""].map((h) => (
                  <th key={h} className="th">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ov.users.length === 0 && (
                <tr>
                  <td className="td text-ink-soft" colSpan={11}>
                    Chưa có người dùng nào.
                  </td>
                </tr>
              )}
              {ov.users.map((u) => (
                <tr key={u.email}>
                  <td className="td">
                    <b>{u.email}</b> {u.isAdmin && <span className="ml-1 rounded-full bg-[#2D2926] px-2 py-0.5 text-[11px] font-bold text-white">admin</span>}
                  </td>
                  <td className="td">{u.nick ?? <span className="text-ink-soft">{u.status === "active" ? "chưa đăng nhập" : "—"}</span>}</td>
                  <td className="td">
                    <StatusTag u={u} />
                  </td>
                  <td className="td">{u.readOnly === null ? "—" : u.readOnly ? "Chỉ đọc" : "Mở gửi"}</td>
                  <td className="td">{u.tokens ?? "—"}</td>
                  <td className="td">
                    {u.stats ? fmtBytes(u.stats.memoryBytes) : "—"}
                    <Bar value={u.stats?.memoryBytes ?? 0} max={u.stats?.memoryLimitBytes ?? 0} />
                  </td>
                  <td className="td">
                    {u.stats ? `${u.stats.cpuPercent}%` : "—"}
                    <Bar value={u.stats?.cpuPercent ?? 0} max={100} />
                  </td>
                  <td className="td">
                    {u.stats ? fmtBytes(u.stats.diskBytes) : "—"}
                    <Bar value={u.stats?.diskBytes ?? 0} max={DISK_QUOTA} />
                  </td>
                  <td className="td">
                    {u.stats ? <Revision b={u.stats.build} /> : "—"}
                    {u.stats?.current === false && (
                      <span className="ml-1.5 whitespace-nowrap rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-ink" title="Container còn chạy bản trước - ⋯ › Khởi động lại để lên bản mới">
                        ▲ bản cũ
                      </span>
                    )}
                  </td>
                  <td className="td text-ink-soft">{fmtTime(u.createdAt)}</td>
                  <td className="td text-right">
                    <button
                      type="button"
                      className="btn"
                      data-row-menu-button
                      aria-haspopup="menu"
                      aria-expanded={menu?.email === u.email}
                      aria-label={`Thao tác với ${u.email}`}
                      onClick={(e) => openMenu(u.email, e.currentTarget)}
                    >
                      ⋯
                    </button>
                    {menu?.email === u.email && (
                      <FloatingMenu at={menu} onClose={closeMenu}>
                        {(
                          [
                            [isAdminEmail(u.email) ? "Bỏ quyền admin" : "Cấp quyền admin", () => (isAdminEmail(u.email) ? api.removeAdmin(u.email) : api.addAdmin(u.email))],
                            u.status === "active" ? ["Tạm dừng", () => api.userAction(u.email, "pause")] : ["Chạy lại", () => api.userAction(u.email, "resume")],
                            ["Khởi động lại", () => api.userAction(u.email, "restart")],
                            ["Thu hồi mọi token MCP", () => api.userAction(u.email, "revoke-tokens")],
                          ] as Array<[string, () => Promise<unknown>]>
                        ).map(([label, f]) => (
                          <button
                            key={label}
                            type="button"
                            role="menuitem"
                            className="h-9 rounded-md px-3 text-left text-[13.5px] hover:bg-tile"
                            onClick={() => {
                              setMenu(null);
                              void act(`${label} ${u.email}`, f);
                            }}
                          >
                            {label}
                          </button>
                        ))}
                        <button
                          type="button"
                          role="menuitem"
                          className="h-9 rounded-md px-3 text-left text-[13.5px] font-bold text-ink hover:bg-tile"
                          onClick={() => {
                            setMenu(null);
                            setDeleting(u);
                          }}
                        >
                          Xóa người dùng…
                        </button>
                      </FloatingMenu>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="m-0 px-2 pb-1 pt-2 text-[12px] text-ink-soft">
          Thanh RAM so với trần mỗi container; thanh ổ đĩa so với hạn mức tạm {fmtBytes(DISK_QUOTA)} mỗi người. Số đo từ Docker. Bản mới
          nhất: {buildLabel(ov.latestImage) ?? "không rõ"}.
        </p>
      </section>

      {adding && <AddUserDialog onClose={() => setAdding(false)} act={act} />}
      {deleting && <DeleteUserDialog u={deleting} onClose={() => setDeleting(null)} act={act} />}
    </>
  );
}


function StatusTag({ u }: { u: UserRow }) {
  const [label, cls] =
    u.status === "paused"
      ? ["‖ Tạm dừng", "bg-tile"]
      : u.stats?.state !== "running"
        ? ["✕ Không chạy", "bg-brand-100"]
        : u.nick
          ? ["✓ Đang chạy", "bg-brand-50"]
          : ["▲ Chờ liên kết", "bg-brand-100"];
  // Bộ màu Pebsteel không có xanh lá / vàng / đỏ: trạng thái = chữ đen trên tông xanh nhạt + ký hiệu, không chỉ dựa vào màu
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-bold text-ink ${cls}`}>{label}</span>;
}

function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="card flex w-full max-w-[440px] flex-col gap-3 p-5">
        <h2 className="m-0 text-[16px] font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function AddUserDialog({ onClose, act }: { onClose: () => void; act: Act }) {
  const [email, setEmail] = useState("");
  const [admin, setAdmin] = useState(false);
  return (
    <Dialog title="Thêm người dùng">
      <label htmlFor="em" className="text-[13px] font-bold">
        Email Google công ty
      </label>
      <input id="em" className="input h-10" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@pebsteel.com.vn" autoFocus />
      <label className="flex items-center gap-2 text-[13.5px]">
        <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} />
        Cấp quyền admin (vào được trang Quản trị)
      </label>
      <p className="m-0 text-[13px] leading-relaxed text-ink-soft">
        Tạo một WhatsApp MCP riêng (container + dữ liệu) cho email này. Người dùng tự quét QR số WhatsApp lần đầu; số mới liên kết luôn bắt đầu ở <b>Chỉ đọc</b>.
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>
          Hủy
        </button>
        <button type="button" className="btn btn-primary" disabled={!email.trim()} onClick={() => void act(`Tạo tài khoản ${email}`, () => api.addUser(email, admin)).then(onClose)}>
          Tạo
        </button>
      </div>
    </Dialog>
  );
}

function DeleteUserDialog({ u, onClose, act }: { u: UserRow; onClose: () => void; act: Act }) {
  const [confirm, setConfirm] = useState("");
  const [deleteData, setDeleteData] = useState(false);
  return (
    <Dialog title={`Xóa người dùng ${u.email}?`}>
      <p className="m-0 text-[13px] leading-relaxed text-ink-soft">Dừng và xóa container, người này không vào được WhatsApp MCP và token MCP không dùng được nữa.</p>
      <label className="flex items-start gap-2 text-[13.5px]">
        <input type="checkbox" className="mt-1" checked={deleteData} onChange={(e) => setDeleteData(e.target.checked)} />
        <span>
          Xóa luôn dữ liệu (tin nhắn, file, khóa WhatsApp{u.stats ? `: ${fmtBytes(u.stats.diskBytes)}` : ""}). <b className="text-ink">▲ Không khôi phục được.</b> Không chọn thì giữ
          dữ liệu, thêm lại email là dùng tiếp.
        </span>
      </label>
      <label htmlFor="cf" className="text-[13px] font-bold">
        Gõ lại email để xác nhận
      </label>
      <input id="cf" className="input h-10" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>
          Hủy
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={confirm.trim().toLowerCase() !== u.email}
          onClick={() => void act(`Xóa ${u.email}`, () => api.deleteUser(u.email, confirm, deleteData)).then(onClose)}
        >
          Xóa người dùng
        </button>
      </div>
    </Dialog>
  );
}

function AccessTab({ ov, act }: { ov: Overview; act: Act }) {
  const [adminEmail, setAdminEmail] = useState("");
  const [ip, setIp] = useState("");
  const [label, setLabel] = useState("");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card flex flex-col gap-3 p-5">
        <h2 className="m-0 text-[16px] font-bold">Admin</h2>
        {ov.admins.map((a) => (
          <div key={a.email} className="flex items-center gap-3 border-b border-tile py-2 text-[13.5px]">
            <span className="flex-1">
              {a.email} {a.email === ov.me && <span className="text-ink-soft">(bạn)</span>} {a.bootstrap && <span className="text-ink-soft">· admin ban đầu</span>}
            </span>
            <button
              type="button"
              className="btn"
              disabled={a.bootstrap || a.email === ov.me}
              onClick={() => void act(`Bỏ quyền admin ${a.email}`, () => api.removeAdmin(a.email))}
            >
              Bỏ quyền
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <input className="input min-w-0 flex-1" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="email@pebsteel.com.vn" aria-label="Email admin mới" />
          <button type="button" className="btn btn-primary" disabled={!adminEmail.trim()} onClick={() => void act(`Thêm admin ${adminEmail}`, () => api.addAdmin(adminEmail)).then(() => setAdminEmail(""))}>
            Thêm admin
          </button>
        </div>
        <p className="m-0 text-[13px] text-ink-soft">Admin không cần có WhatsApp MCP riêng. Không tự bỏ quyền của mình; admin ban đầu chỉ đổi được trong cấu hình server.</p>
        <p className="m-0 mt-2 text-[12.5px] font-bold text-ink-soft">Tên miền email được đăng nhập</p>
        <div className="flex flex-wrap gap-2">
          {ov.domains.map((d) => (
            <span key={d} className="rounded-full bg-tile px-3 py-1 text-[13px]">
              {d}
            </span>
          ))}
        </div>
      </section>
      <section className="card flex flex-col gap-3 p-5">
        <h2 className="m-0 text-[16px] font-bold">IP văn phòng</h2>
        <p className="m-0 text-[13px] text-ink-soft">Áp dụng cho trang web, đăng nhập Google và liên kết WhatsApp. /mcp không giới hạn IP (bảo vệ bằng token).</p>
        {ov.officeIps.map((x) => (
          <div key={x.text} className="flex items-center gap-3 border-b border-tile py-2 text-[13.5px]">
            <code className="flex-1">{x.text}</code>
            <span className="text-ink-soft">{x.label}</span>
            <button type="button" className="btn" onClick={() => void act(`Xóa IP ${x.text}`, () => api.removeIp(x.text))}>
              Xóa
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <input className="input min-w-0 flex-1" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="IP hoặc dải, vd 198.51.100.0/24" aria-label="IP hoặc dải IP" />
          <input className="input w-28" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ghi chú" aria-label="Ghi chú" />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!ip.trim()}
            onClick={() =>
              void act(`Thêm IP ${ip}`, () => api.addIp(ip, label)).then(() => {
                setIp("");
                setLabel("");
              })
            }
          >
            Thêm
          </button>
        </div>
        <p className="m-0 text-[13px] text-ink-soft">
          IP của bạn: <code>{ov.myIp ?? "?"}</code>. Không xóa được IP cuối cùng hay dải chứa IP bạn đang dùng.
        </p>
      </section>
    </div>
  );
}

function SystemTab({ ov, act }: { ov: Overview; act: Act }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <OAuthBox ov={ov} act={act} />
      <section className="card flex flex-col gap-2 p-5 text-[13.5px]">
        <h2 className="m-0 mb-1 text-[16px] font-bold">Hệ thống</h2>
        <Row k="Phiên bản" v={`${ov.version} · ${buildLabel(ov.build) ?? "không có dấu build"}`} />
        <Row k="Máy" v={ov.host ? `${ov.host.cpus} CPU · ${fmtBytes(ov.host.memTotalBytes)} RAM` : "không đọc được"} />
        <Row k="Sao lưu" v="chưa cài (backlog: AWS S3)" />
        <h3 className="m-0 mt-3 text-[13px] font-bold text-ink-soft">Theo người dùng</h3>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {["Người dùng", "RAM", "CPU", "Ổ đĩa"].map((h) => (
                <th key={h} className="th">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ov.users.map((u) => (
              <tr key={u.email}>
                <td className="td">{u.email.split("@")[0]}</td>
                <td className="td">{u.stats ? fmtBytes(u.stats.memoryBytes) : "dừng"}</td>
                <td className="td">{u.stats ? `${u.stats.cpuPercent}%` : "—"}</td>
                <td className="td">{u.stats ? fmtBytes(u.stats.diskBytes) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 mt-2 text-[12.5px] text-ink-soft">Cập nhật phiên bản chạy theo runbook trên server (build image mới, rồi Khởi động lại từng người).</p>
      </section>
      <EmailBox />
    </div>
  );
}

/** Kết nối OAuth (ChatGPT web): bật / tắt nhanh khi có sự cố; /mcp (token) không bị ảnh hưởng */
function OAuthBox({ ov, act }: { ov: Overview; act: Act }) {
  const on = ov.oauth.enabled;
  const counted = ov.users.filter((u) => u.oauthTokens !== null);
  const total = counted.reduce((n, u) => n + (u.oauthTokens ?? 0), 0);
  const people = counted.filter((u) => (u.oauthTokens ?? 0) > 0).length;
  return (
    <section className="card flex flex-col gap-2 p-5 text-[13.5px] lg:col-span-2">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="m-0 mr-auto text-[16px] font-bold">Kết nối OAuth (ChatGPT web)</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-bold text-ink ${on ? "bg-brand-100" : "bg-tile"}`}>
          {on ? "✓ Đang bật" : "‖ Đang tắt"}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          className={on ? "btn" : "btn btn-primary"}
          onClick={() => void act(on ? "Tắt kết nối OAuth" : "Bật kết nối OAuth", () => api.setOauth(!on))}
        >
          {on ? "Tắt" : "Bật"}
        </button>
      </div>
      <p className="m-0 text-[13px] text-ink-soft">
        Tắt thì địa chỉ /mcp-oauth ngừng nhận kết nối mới và mọi token OAuth đang có bị từ chối. Địa chỉ /mcp (token) không bị ảnh hưởng.
      </p>
      <Row k="Địa chỉ" v={ov.oauth.url} />
      <Row k="Ứng dụng được phép" v={`${ov.oauth.allowedHosts.join(", ")} (OAUTH_ALLOWED_HOSTS)`} />
      <Row k="Trang đồng ý" v="Chỉ từ mạng văn phòng, đăng nhập Google" />
      <Row k="Kết nối đang có" v={`${total} (${people} người dùng)${counted.length < ov.users.length ? " · không đếm được người đang dừng" : ""}`} />
      <p className="m-0 text-[12.5px] text-ink-soft">Liên kết, từ chối, thu hồi và chặn ứng dụng lạ: tab Nhật ký, lọc "OAuth".</p>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex border-b border-tile py-2">
      <span className="flex-1 text-ink-soft">{k}</span>
      <span>{v}</span>
    </div>
  );
}

function EmailBox() {
  const [s, setS] = useState<EmailSettingsView | null>(null);
  const [form, setForm] = useState({ from: "", displayName: "WhatsApp MCP", appPassword: "", recipients: "", notifyRequests: true });
  const [msg, setMsg] = useState<string | null>(null);
  const apply = (v: EmailSettingsView) => {
    setS(v);
    setForm({ from: v.from, displayName: v.displayName, appPassword: "", recipients: v.recipients.join(", "), notifyRequests: v.notifyRequests });
  };
  useEffect(() => {
    api
      .email()
      .then(apply)
      .catch(() => undefined);
  }, []);
  const run = async (f: () => Promise<EmailSettingsView>, ok: string) => {
    setMsg(null);
    try {
      apply(await f());
      setMsg(ok);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Lỗi");
    }
  };
  return (
    <section className="card flex flex-col gap-3 p-5 text-[13.5px]">
      <h2 className="m-0 text-[16px] font-bold">Email thông báo</h2>
      <p className="m-0 text-[13px] text-ink-soft">Gửi qua Gmail bằng app password. App password được mã hóa trên server, chỉ nhập được, không xem lại được.</p>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        Gửi từ (tài khoản Gmail)
        <input className="input font-normal text-ink" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} placeholder="helpdesk@pebsteel.com.vn" />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        Tên người gửi hiển thị
        <input className="input font-normal text-ink" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        App password
        <input
          className="input font-normal text-ink"
          type="password"
          autoComplete="new-password"
          value={form.appPassword}
          onChange={(e) => setForm({ ...form, appPassword: e.target.value })}
          placeholder={s?.hasPassword ? `Đã lưu ${s.savedAt ? fmtTime(s.savedAt) : ""} · nhập để đổi` : "Chưa cài"}
        />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        Gửi thêm tới (ngoài mọi admin, cách nhau dấu phẩy)
        <input className="input font-normal text-ink" value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })} placeholder="it@pebsteel.com.vn" />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={form.notifyRequests} onChange={(e) => setForm({ ...form, notifyRequests: e.target.checked })} />
        Gửi khi có yêu cầu tạo tài khoản mới
      </label>
      {s?.lastTest && <p className="m-0 text-[12.5px] text-ink-soft">Lần gửi thử cuối: {s.lastTest}</p>}
      {msg && <p className="m-0 text-[13px]">{msg}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-danger" onClick={() => void run(api.clearEmail, "Đã xóa cấu hình email")}>
          Xóa cấu hình
        </button>
        <button type="button" className="btn" disabled={!s?.hasPassword} onClick={() => void run(api.testEmail, "Đã gửi thử tới email của bạn")}>
          Gửi thử
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            void run(
              () =>
                api.saveEmail({
                  from: form.from,
                  displayName: form.displayName,
                  appPassword: form.appPassword || undefined,
                  recipients: form.recipients.split(",").map((x) => x.trim()).filter(Boolean),
                  notifyRequests: form.notifyRequests,
                }),
              "Đã lưu",
            )
          }
        >
          Lưu
        </button>
      </div>
    </section>
  );
}

function LogTab() {
  const [kind, setKind] = useState<string | null>(null);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  useEffect(() => {
    api
      .log(kind)
      .then((r) => setEntries(r.entries))
      .catch(() => undefined);
  }, [kind]);
  const chips: Array<[string | null, string]> = [
    [null, "Tất cả"],
    ["admin", "Quản trị"],
    ["signin", "Đăng nhập"],
    ["request", "Yêu cầu"],
    ["blocked", "Bị chặn"],
    ["oauth", "OAuth"],
  ];
  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex flex-wrap gap-1.5">
        {chips.map(([k, label]) => (
          <button
            key={label}
            type="button"
            onClick={() => setKind(k)}
            className={`rounded-full px-3 py-1 text-[13px] ${kind === k ? "bg-brand-500 text-white" : "bg-tile"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {["Lúc", "Ai", "Sự kiện"].map((h) => (
              <th key={h} className="th">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e, i) => (
            <tr key={`${e.at}-${i}`}>
              <td className="td whitespace-nowrap text-ink-soft">{fmtTime(e.at)}</td>
              <td className="td">{e.actor ?? "—"}</td>
              <td className="td">{e.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 text-[12.5px] text-ink-soft">Không ghi nội dung tin nhắn. Nhật ký gọi MCP của từng người nằm trong WhatsApp MCP của chính người đó.</p>
    </section>
  );
}
