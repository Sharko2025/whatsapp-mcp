import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isLogKey } from "../../src/gateway/i18n/log-catalog";
import { api, type BuildInfo, type EmailSettingsView, type LogEntry, type Overview, type UserRow } from "./api";
import { useAdminT, useCommonT, useLogT } from "./i18n";
import { LangSwitch, LOGO_FULL_COLOR } from "./ui";

const REPO_COMMIT_URL = "https://github.com/Sharko2025/whatsapp-mcp/commit/";
type AdminT = ReturnType<typeof useAdminT>;
/** "30e6e6a · build 21/12, 08:30"; null = không có dấu (chạy ngoài Docker / image cũ chưa đóng dấu) */
const buildLabel = (x: AdminT, b: BuildInfo | null | undefined) =>
  b?.revision ? (b.builtAt ? x.t("buildLabel", { rev: b.revision.slice(0, 7), time: x.fmt.dateTime(b.builtAt) }) : b.revision.slice(0, 7)) : null;

/** Mã commit có link sang GitHub */
function Revision({ b }: { b: BuildInfo | null | undefined }) {
  const x = useAdminT();
  if (!b?.revision) return <span className="text-ink-soft">{x.t("unknown")}</span>;
  return (
    <a href={`${REPO_COMMIT_URL}${b.revision}`} target="_blank" rel="noreferrer" className="font-mono text-[12.5px] text-brand-600 hover:underline" title={buildLabel(x, b) ?? undefined}>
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
const TABS: Array<[Tab, "tabUsers" | "tabAccess" | "tabSystem" | "tabLog"]> = [
  ["users", "tabUsers"],
  ["access", "tabAccess"],
  ["system", "tabSystem"],
  ["log", "tabLog"],
];

/** Trang Quản trị (/admin), theo mockup. Admin quản lý tài khoản + container; không có đường nào xem tin nhắn của ai */
export function AdminPage({ me }: { me: string }) {
  const { t } = useAdminT();
  const common = useCommonT();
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
      .catch((e: unknown) => setError(e instanceof Error ? e.message : common.t("error")));
  }, [common]);
  useEffect(load, [load]);
  /** Chạy một thao tác, báo lỗi / xong, tải lại số liệu */
  const act = useCallback(
    async (label: string, f: () => Promise<unknown>) => {
      setNotice(null);
      try {
        await f();
        setNotice(t("done", { action: label }));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : common.t("error"));
      }
      load();
    },
    [load, t, common],
  );

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line bg-surface px-5">
        <div className="flex items-center gap-2">
          {/* Logo gốc cao 64px (nhỏ hơn mức tối thiểu 100px của bộ nhận diện: ngoại lệ cho thanh tiêu đề); lề âm bù khoảng trống trong viewBox */}
          <img src={LOGO_FULL_COLOR} alt="Pebsteel" style={{ height: 64, width: "auto", marginLeft: -13 }} />
          <span className="text-[16px] font-bold text-brand-500">{t("title")}</span>
        </div>
        <nav aria-label={t("navLabel")} className="flex gap-1 self-stretch">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`flex min-h-12 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-3 pt-[3px] text-[14px] ${tab === id ? "border-brand-500 font-bold text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
            >
              {t(label)}
              {id === "users" && (ov?.requests.length ?? 0) > 0 && (
                <span className="rounded-full bg-brand-500 px-1.5 text-[11px] font-bold text-white">{ov!.requests.length}</span>
              )}
            </button>
          ))}
        </nav>
        {/* Góc phải: chọn ngôn ngữ cạnh email; khoảng cách hẹp hơn để chữ tiếng Việt (dài hơn) vẫn vừa một dòng ở 1366px */}
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-[13px]">
          <LangSwitch />
          <span className="text-ink-soft">{me}</span>
          <a href="/" className="whitespace-nowrap text-brand-600 hover:underline">
            {t("myApp")}
          </a>
          <a href="/auth/logout" className="whitespace-nowrap text-ink-soft hover:underline">
            {common.t("signOut")}
          </a>
        </div>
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
            <span aria-hidden="true">▲ </span>
            {t("provisionerDown")}
          </p>
        )}
        {!ov ? (
          <p className="text-[14px] text-ink-soft">{common.t("loading")}</p>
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
  const x = useAdminT();
  const { t, tr, tp, fmt } = x;
  const common = useCommonT();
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
        <Tile k={t("tileUsers")} v={fmt.number(ov.users.length)} sub={ov.requests.length ? tp("tilePending", ov.requests.length) : undefined} />
        <Tile k={t("tileRunning")} v={fmt.number(running)} sub={`/ ${fmt.number(ov.users.length)}`} />
        <Tile k={t("tileRam")} v={fmt.bytes(ram)} sub={ov.host ? t("tileRamOfHost", { total: fmt.bytes(ov.host.memTotalBytes) }) : undefined} />
        <Tile k={t("tileDisk")} v={fmt.bytes(disk)} />
      </div>

      {ov.requests.length > 0 && (
        <section className="card px-4 py-3">
          <h2 className="m-0 mb-1 text-[15px] font-bold">{t("pendingTitle", { count: fmt.number(ov.requests.length) })}</h2>
          {ov.requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 border-t border-tile py-2.5 text-[13.5px]">
              <b className="w-[230px]">{r.email}</b>
              <span className="w-[110px] text-ink-soft">{fmt.dateTime(r.createdAt)}</span>
              <span className="min-w-0 flex-1 text-ink-soft">{r.note ? `“${r.note}”` : t("noNote")}</span>
              {rejecting === r.id ? (
                <>
                  <input className="input w-56" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("rejectReason")} aria-label={t("rejectReason")} />
                  <button type="button" className="btn" onClick={() => setRejecting(null)}>
                    {common.t("cancel")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void act(t("declineAction", { email: r.email }), () => api.reject(r.id, reason)).then(() => setRejecting(null))}
                  >
                    {t("decline")}
                  </button>
                </>
              ) : (
                <>
                  <label className="flex items-center gap-1.5 text-[13px]">
                    <input type="checkbox" checked={!!approveAdmin[r.id]} onChange={(e) => setApproveAdmin({ ...approveAdmin, [r.id]: e.target.checked })} />
                    {t("makeAdmin")}
                  </label>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setReason("");
                      setRejecting(r.id);
                    }}
                  >
                    {t("decline")}
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => void act(t("createAccountAction", { email: r.email }), () => api.approve(r.id, !!approveAdmin[r.id]))}>
                    {t("createAccount")}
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
          {tr(outdated.length === 1 ? "outdated_one" : "outdated_other", {
            count: fmt.number(outdated.length),
            emails: outdated.map((u) => u.email).join(", "),
            restart: <b>{t("restart")}</b>,
            version: buildLabel(x, ov.latestImage) ?? t("latest"),
          })}
        </div>
      )}
      <section className="card px-2 pb-2 pt-1">
        <div className="flex items-center px-2 py-2.5">
          <h2 className="m-0 mr-auto text-[15px] font-bold">{t("usersTitle")}</h2>
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            {t("addUser")}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr>
                {(["colEmail", "colNumber", "colStatus", "colSending", "colTokens", "colRam", "colCpu", "colDisk", "colVersion", "colCreated"] as const).map((h) => (
                  <th key={h} className="th">
                    {t(h)}
                  </th>
                ))}
                <th className="th" />
              </tr>
            </thead>
            <tbody>
              {ov.users.length === 0 && (
                <tr>
                  <td className="td text-ink-soft" colSpan={11}>
                    {t("noUsers")}
                  </td>
                </tr>
              )}
              {ov.users.map((u) => (
                <tr key={u.email}>
                  <td className="td">
                    <b>{u.email}</b> {u.isAdmin && <span className="ml-1 rounded-full bg-[#2D2926] px-2 py-0.5 text-[11px] font-bold text-white">{t("adminTag")}</span>}
                  </td>
                  <td className="td">{u.nick ?? <span className="text-ink-soft">{u.status === "active" ? t("notLinked") : "—"}</span>}</td>
                  <td className="td">
                    <StatusTag u={u} />
                  </td>
                  <td className="td">{u.readOnly === null ? "—" : u.readOnly ? t("readOnly") : t("sendingOn")}</td>
                  <td className="td">{u.tokens === null ? "—" : fmt.number(u.tokens)}</td>
                  <td className="td">
                    {u.stats ? fmt.bytes(u.stats.memoryBytes) : "—"}
                    <Bar value={u.stats?.memoryBytes ?? 0} max={u.stats?.memoryLimitBytes ?? 0} />
                  </td>
                  <td className="td">
                    {u.stats ? `${fmt.number(u.stats.cpuPercent)}%` : "—"}
                    <Bar value={u.stats?.cpuPercent ?? 0} max={100} />
                  </td>
                  <td className="td">
                    {u.stats ? fmt.bytes(u.stats.diskBytes) : "—"}
                    <Bar value={u.stats?.diskBytes ?? 0} max={DISK_QUOTA} />
                  </td>
                  <td className="td">
                    {u.stats ? <Revision b={u.stats.build} /> : "—"}
                    {u.stats?.current === false && (
                      <span className="ml-1.5 whitespace-nowrap rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-ink" title={t("outdatedTitle")}>
                        {t("outdatedTag")}
                      </span>
                    )}
                  </td>
                  <td className="td text-ink-soft">{fmt.dateTime(u.createdAt)}</td>
                  <td className="td text-right">
                    <button
                      type="button"
                      className="btn"
                      data-row-menu-button
                      aria-haspopup="menu"
                      aria-expanded={menu?.email === u.email}
                      aria-label={t("rowActions", { email: u.email })}
                      onClick={(e) => openMenu(u.email, e.currentTarget)}
                    >
                      ⋯
                    </button>
                    {menu?.email === u.email && (
                      <FloatingMenu at={menu} onClose={closeMenu}>
                        {(
                          [
                            [isAdminEmail(u.email) ? t("removeAdmin") : t("makeAdmin"), () => (isAdminEmail(u.email) ? api.removeAdmin(u.email) : api.addAdmin(u.email))],
                            u.status === "active" ? [t("pause"), () => api.userAction(u.email, "pause")] : [t("resume"), () => api.userAction(u.email, "resume")],
                            [t("restart"), () => api.userAction(u.email, "restart")],
                            [t("revokeTokens"), () => api.userAction(u.email, "revoke-tokens")],
                          ] as Array<[string, () => Promise<unknown>]>
                        ).map(([label, f]) => (
                          <button
                            key={label}
                            type="button"
                            role="menuitem"
                            className="h-9 rounded-md px-3 text-left text-[13.5px] hover:bg-tile"
                            onClick={() => {
                              setMenu(null);
                              void act(t("menuAction", { action: label, email: u.email }), f);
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
                          {t("deleteUserMenu")}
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
          {t("usersFooter", { quota: fmt.bytes(DISK_QUOTA), latest: buildLabel(x, ov.latestImage) ?? t("unknown") })}
        </p>
      </section>

      {adding && <AddUserDialog onClose={() => setAdding(false)} act={act} />}
      {deleting && <DeleteUserDialog u={deleting} onClose={() => setDeleting(null)} act={act} />}
    </>
  );
}


function StatusTag({ u }: { u: UserRow }) {
  const { t } = useAdminT();
  const [label, cls] =
    u.status === "paused"
      ? [t("statusPaused"), "bg-tile"]
      : u.stats?.state !== "running"
        ? [t("statusNotRunning"), "bg-brand-100"]
        : u.nick
          ? [t("statusRunning"), "bg-brand-50"]
          : [t("statusWaitingLink"), "bg-brand-100"];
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
  const { t, tr } = useAdminT();
  const common = useCommonT();
  const [email, setEmail] = useState("");
  const [admin, setAdmin] = useState(false);
  return (
    <Dialog title={t("addUserTitle")}>
      <label htmlFor="em" className="text-[13px] font-bold">
        {t("companyEmail")}
      </label>
      <input id="em" className="input h-10" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("emailPlaceholder")} autoFocus />
      <label className="flex items-center gap-2 text-[13.5px]">
        <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} />
        {t("makeAdminLong")}
      </label>
      <p className="m-0 text-[13px] leading-relaxed text-ink-soft">{tr("addUserHelp", { readOnly: <b>{t("readOnly")}</b> })}</p>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>
          {common.t("cancel")}
        </button>
        <button type="button" className="btn btn-primary" disabled={!email.trim()} onClick={() => void act(t("createAccountAction", { email }), () => api.addUser(email, admin)).then(onClose)}>
          {t("create")}
        </button>
      </div>
    </Dialog>
  );
}

function DeleteUserDialog({ u, onClose, act }: { u: UserRow; onClose: () => void; act: Act }) {
  const { t, fmt } = useAdminT();
  const common = useCommonT();
  const [confirm, setConfirm] = useState("");
  const [deleteData, setDeleteData] = useState(false);
  return (
    <Dialog title={t("deleteUserTitle", { email: u.email })}>
      <p className="m-0 text-[13px] leading-relaxed text-ink-soft">{t("deleteUserHelp")}</p>
      <label className="flex items-start gap-2 text-[13.5px]">
        <input type="checkbox" className="mt-1" checked={deleteData} onChange={(e) => setDeleteData(e.target.checked)} />
        <span>
          {t("deleteData", { size: u.stats ? `: ${fmt.bytes(u.stats.diskBytes)}` : "" })} <b className="text-ink">{t("deleteDataWarning")}</b> {t("deleteDataKeep")}
        </span>
      </label>
      <label htmlFor="cf" className="text-[13px] font-bold">
        {t("confirmEmail")}
      </label>
      <input id="cf" className="input h-10" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>
          {common.t("cancel")}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={confirm.trim().toLowerCase() !== u.email}
          onClick={() => void act(t("deleteAction", { email: u.email }), () => api.deleteUser(u.email, confirm, deleteData)).then(onClose)}
        >
          {t("deleteUser")}
        </button>
      </div>
    </Dialog>
  );
}

/** Nhãn IP seed từ biến môi trường: dữ liệu cũ lưu "từ OFFICE_IPS" */
const SEEDED_IP_LABELS = new Set(["từ OFFICE_IPS", "OFFICE_IPS"]);

function AccessTab({ ov, act }: { ov: Overview; act: Act }) {
  const { t, tr } = useAdminT();
  const [adminEmail, setAdminEmail] = useState("");
  const [ip, setIp] = useState("");
  const [label, setLabel] = useState("");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card flex flex-col gap-3 p-5">
        <h2 className="m-0 text-[16px] font-bold">{t("adminsTitle")}</h2>
        {ov.admins.map((a) => (
          <div key={a.email} className="flex items-center gap-3 border-b border-tile py-2 text-[13.5px]">
            <span className="flex-1">
              {a.email} {a.email === ov.me && <span className="text-ink-soft">{t("you")}</span>} {a.bootstrap && <span className="text-ink-soft">{t("initialAdmin")}</span>}
            </span>
            <button
              type="button"
              className="btn"
              disabled={a.bootstrap || a.email === ov.me}
              onClick={() => void act(t("removeAdminAction", { email: a.email }), () => api.removeAdmin(a.email))}
            >
              {t("remove")}
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <input className="input min-w-0 flex-1" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="email@pebsteel.com.vn" aria-label={t("newAdminEmail")} />
          <button type="button" className="btn btn-primary" disabled={!adminEmail.trim()} onClick={() => void act(t("addAdminAction", { email: adminEmail }), () => api.addAdmin(adminEmail)).then(() => setAdminEmail(""))}>
            {t("addAdmin")}
          </button>
        </div>
        <p className="m-0 text-[13px] text-ink-soft">{t("adminsHelp")}</p>
        <p className="m-0 mt-2 text-[12.5px] font-bold text-ink-soft">{t("allowedDomains")}</p>
        <div className="flex flex-wrap gap-2">
          {ov.domains.map((d) => (
            <span key={d} className="rounded-full bg-tile px-3 py-1 text-[13px]">
              {d}
            </span>
          ))}
        </div>
      </section>
      <section className="card flex flex-col gap-3 p-5">
        <h2 className="m-0 text-[16px] font-bold">{t("officeIpsTitle")}</h2>
        <p className="m-0 text-[13px] text-ink-soft">{t("officeIpsHelp")}</p>
        {ov.officeIps.map((x) => (
          <div key={x.text} className="flex items-center gap-3 border-b border-tile py-2 text-[13.5px]">
            <code className="flex-1">{x.text}</code>
            <span className="text-ink-soft">{SEEDED_IP_LABELS.has(x.label) ? t("fromEnv") : x.label}</span>
            <button type="button" className="btn" onClick={() => void act(t("removeIpAction", { ip: x.text }), () => api.removeIp(x.text))}>
              {t("remove")}
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <input className="input min-w-0 flex-1" value={ip} onChange={(e) => setIp(e.target.value)} placeholder={t("ipPlaceholder")} aria-label={t("ipLabel")} />
          <input className="input w-28" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("note")} aria-label={t("note")} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!ip.trim()}
            onClick={() =>
              void act(t("addIpAction", { ip }), () => api.addIp(ip, label)).then(() => {
                setIp("");
                setLabel("");
              })
            }
          >
            {t("add")}
          </button>
        </div>
        <p className="m-0 text-[13px] text-ink-soft">{tr("yourIp", { ip: <code>{ov.myIp ?? "?"}</code> })}</p>
      </section>
    </div>
  );
}

function SystemTab({ ov, act }: { ov: Overview; act: Act }) {
  const x = useAdminT();
  const { t, fmt } = x;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <OAuthBox ov={ov} act={act} />
      <section className="card flex flex-col gap-2 p-5 text-[13.5px]">
        <h2 className="m-0 mb-1 text-[16px] font-bold">{t("systemTitle")}</h2>
        <Row k={t("version")} v={`${ov.version} · ${buildLabel(x, ov.build) ?? t("noBuildStamp")}`} />
        <Row k={t("host")} v={ov.host ? t("hostValue", { cpus: fmt.number(ov.host.cpus), ram: fmt.bytes(ov.host.memTotalBytes) }) : t("unavailable")} />
        <Row k={t("backup")} v={t("backupValue")} />
        <h3 className="m-0 mt-3 text-[13px] font-bold text-ink-soft">{t("perUser")}</h3>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {(["colUser", "colRam", "colCpu", "colDisk"] as const).map((h) => (
                <th key={h} className="th">
                  {t(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ov.users.map((u) => (
              <tr key={u.email}>
                <td className="td">{u.email.split("@")[0]}</td>
                <td className="td">{u.stats ? fmt.bytes(u.stats.memoryBytes) : t("stopped")}</td>
                <td className="td">{u.stats ? `${fmt.number(u.stats.cpuPercent)}%` : "—"}</td>
                <td className="td">{u.stats ? fmt.bytes(u.stats.diskBytes) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m-0 mt-2 text-[12.5px] text-ink-soft">{t("systemFooter")}</p>
      </section>
      <EmailBox />
    </div>
  );
}

/** Kết nối OAuth (ChatGPT web): bật / tắt nhanh khi có sự cố; /mcp (token) không bị ảnh hưởng */
function OAuthBox({ ov, act }: { ov: Overview; act: Act }) {
  const { t, fmt } = useAdminT();
  const on = ov.oauth.enabled;
  const counted = ov.users.filter((u) => u.oauthTokens !== null);
  const total = counted.reduce((n, u) => n + (u.oauthTokens ?? 0), 0);
  const people = counted.filter((u) => (u.oauthTokens ?? 0) > 0).length;
  return (
    <section className="card flex flex-col gap-2 p-5 text-[13.5px] lg:col-span-2">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="m-0 mr-auto text-[16px] font-bold">{t("oauthTitle")}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-bold text-ink ${on ? "bg-brand-100" : "bg-tile"}`}>
          {on ? t("oauthOn") : t("oauthOff")}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          className={on ? "btn" : "btn btn-primary"}
          onClick={() => void act(on ? t("turnOffOauth") : t("turnOnOauth"), () => api.setOauth(!on))}
        >
          {on ? t("turnOff") : t("turnOn")}
        </button>
      </div>
      <p className="m-0 text-[13px] text-ink-soft">{t("oauthHelp")}</p>
      <Row k={t("oauthAddress")} v={ov.oauth.url} />
      <Row k={t("oauthAllowedApps")} v={`${ov.oauth.allowedHosts.join(", ")} (OAUTH_ALLOWED_HOSTS)`} />
      <Row k={t("oauthConsentPage")} v={t("oauthConsentValue")} />
      <Row
        k={t("oauthActive")}
        v={`${t("oauthActiveValue", { total: fmt.number(total), people: fmt.number(people) })}${counted.length < ov.users.length ? t("oauthPausedNotCounted") : ""}`}
      />
      <p className="m-0 text-[12.5px] text-ink-soft">{t("oauthFooter")}</p>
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

/** Kết quả gửi thử lưu trên server dạng "✓ <ISO> tới <email>" / "✕ <ISO> lỗi": hiện lại theo ngôn ngữ người xem */
function lastTestText(x: AdminT, raw: string): string {
  const m = /^(✓|✕) (\S+)(?: tới (.+)| lỗi)?$/.exec(raw);
  if (!m) return raw;
  const time = x.fmt.dateTime(m[2]!);
  return m[1] === "✓" && m[3] ? x.t("lastTestOk", { time, to: m[3] }) : x.t("lastTestFailed", { time });
}

function EmailBox() {
  const x = useAdminT();
  const { t, fmt } = x;
  const common = useCommonT();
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
      setMsg(e instanceof Error ? e.message : common.t("error"));
    }
  };
  return (
    <section className="card flex flex-col gap-3 p-5 text-[13.5px]">
      <h2 className="m-0 text-[16px] font-bold">{t("emailTitle")}</h2>
      <p className="m-0 text-[13px] text-ink-soft">{t("emailHelp")}</p>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        {t("emailFrom")}
        <input className="input font-normal text-ink" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} placeholder="helpdesk@pebsteel.com.vn" />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        {t("emailDisplayName")}
        <input className="input font-normal text-ink" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        {t("appPassword")}
        <input
          className="input font-normal text-ink"
          type="password"
          autoComplete="new-password"
          value={form.appPassword}
          onChange={(e) => setForm({ ...form, appPassword: e.target.value })}
          placeholder={s?.hasPassword ? t("passwordSaved", { time: s.savedAt ? fmt.dateTime(s.savedAt) : "" }) : t("passwordNotSet")}
        />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-bold text-ink-soft">
        {t("emailRecipients")}
        <input className="input font-normal text-ink" value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })} placeholder="it@pebsteel.com.vn" />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={form.notifyRequests} onChange={(e) => setForm({ ...form, notifyRequests: e.target.checked })} />
        {t("emailNotifyRequests")}
      </label>
      {s?.lastTest && <p className="m-0 text-[12.5px] text-ink-soft">{t("lastTest", { result: lastTestText(x, s.lastTest) })}</p>}
      {msg && <p className="m-0 text-[13px]">{msg}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-danger" onClick={() => void run(api.clearEmail, t("emailCleared"))}>
          {t("clearSettings")}
        </button>
        <button type="button" className="btn" disabled={!s?.hasPassword} onClick={() => void run(api.testEmail, t("testSent"))}>
          {t("sendTest")}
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
              t("saved"),
            )
          }
        >
          {t("save")}
        </button>
      </div>
    </section>
  );
}

function LogTab() {
  const { t, fmt } = useAdminT();
  const logT = useLogT();
  /** Dòng mới: khóa + biến, dịch theo người xem; dòng cũ (trước khi có song ngữ) chỉ có chữ tiếng Việt */
  const eventText = (e: LogEntry) => (e.msg && isLogKey(e.msg.key) ? logT.td(e.msg.key, e.msg.vars) : e.text);
  const [kind, setKind] = useState<string | null>(null);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  useEffect(() => {
    api
      .log(kind)
      .then((r) => setEntries(r.entries))
      .catch(() => undefined);
  }, [kind]);
  const chips: Array<[string | null, string]> = [
    [null, t("logAll")],
    ["admin", t("logAdmin")],
    ["signin", t("logSignin")],
    ["request", t("logRequest")],
    ["blocked", t("logBlocked")],
    ["oauth", t("logOauth")],
  ];
  return (
    <section className="card flex flex-col gap-3 p-5">
      <div className="flex flex-wrap gap-1.5">
        {chips.map(([k, label]) => (
          <button
            key={k ?? "all"}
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
            {(["colTime", "colWho", "colEvent"] as const).map((h) => (
              <th key={h} className="th">
                {t(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e, i) => (
            <tr key={`${e.at}-${i}`}>
              <td className="td whitespace-nowrap text-ink-soft">{fmt.dateTime(e.at)}</td>
              <td className="td">{e.actor ?? "—"}</td>
              <td className="td">{eventText(e)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="m-0 text-[12.5px] text-ink-soft">{t("logFooter")}</p>
    </section>
  );
}
