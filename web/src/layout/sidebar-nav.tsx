import { NavLink } from "react-router-dom";
import type { SessionStatus } from "../archive-api-types";
import { ContactAvatar } from "../shared/contact-avatar";
import { IconChat, IconGear, IconGrid, IconInbox, IconPresentation, IconWarning, type IconFn } from "../shared/dashboard-icons";
import { sessionShortText, sessionTone, TONE_DOT_CLASS } from "../shared/session-state-labels";
import { useDashboardShell, type KillSwitchState } from "./dashboard-shell-context";
import { usePresentationMode } from "./presentation-mode-context";
import { SidebarSettingsMenu } from "./sidebar-settings-menu";
import { useLayoutT } from "../i18n/layout.catalog";
import type { en as layoutEn } from "../i18n/layout.en";
import { IconChatSolid } from "../shared/solid-style-icons";

/**
 * Thanh icon: cột xanh hẹp sát mép trái (từ lg). Trên cùng avatar số đang dùng (bấm mở Cài đặt > Tài khoản
 * WhatsApp, chấm màu = trạng thái nghe tin), rồi Hội thoại, Hàng đợi gửi. Dưới cùng: Tổng quan ngay trên nút bánh răng (menu
 * Thông tin tài khoản, Cài đặt, Dữ liệu, Giao diện, Đăng xuất). Dưới lg: thanh icon ở đáy màn hình, kèm nhãn nhỏ.
 *
 * Nút Trình chiếu (dưới Hàng đợi): mở hộp chọn hội thoại; đang trình chiếu thì nút đen, bấm là hỏi lại rồi mới thoát. Lúc trình chiếu ẩn Hàng
 * đợi và Tổng quan (lộ tin gửi tới người khác, hội thoại nhiều tin nhất) để lỡ tay bấm cũng không lộ lên màn hình chia sẻ.
 */

type LayoutKey = keyof typeof layoutEn;
/** `label` / `short` là khóa trong i18n/layout.*.ts (tên đầy đủ cho title + aria-label, tên ngắn dưới icon ở thanh đáy) */
type NavItem = { to: string; label: LayoutKey; short: LayoutKey; icon: IconFn };
const TOP_ITEMS: NavItem[] = [
  { to: "/threads", label: "navConversations", short: "navConversationsShort", icon: IconChat },
  { to: "/outbox", label: "navOutbox", short: "navOutboxShort", icon: IconInbox },
];
const OVERVIEW: NavItem = { to: "/overview", label: "navOverview", short: "navOverviewShort", icon: IconGrid };

/** Bấm icon Hội thoại (kể cả khi đang ở đó): đóng hội thoại đang mở, về danh sách đầu trang, thoát chế độ tìm */
const navState = (to: string) => (to === "/threads" ? { resetThreadList: true } : undefined);

// Ô 48px bo góc, biểu tượng trắng trên nền Pebsteel Blue; rê chuột sáng nhẹ, đang chọn nền trắng + biểu tượng xanh
// Màu chữ đặt riêng cho từng trạng thái (không chồng text-white với text-[#0031A7]: Tailwind tự xếp thứ tự, lớp nào thắng không chắc)
const RAIL_BTN = "relative flex h-12 w-12 items-center justify-center rounded-lg transition-colors";
const RAIL_IDLE = "text-white hover:bg-white/15";
const RAIL_ACTIVE = "bg-white text-[#0031A7]";

function RailLink({ item }: { item: NavItem }) {
  const { td } = useLayoutT();
  return (
    <NavLink
      to={item.to}
      state={navState(item.to)}
      title={td(item.label)}
      aria-label={td(item.label)}
      className={({ isActive }) => `${RAIL_BTN} ${isActive ? RAIL_ACTIVE : RAIL_IDLE}`}
    >
      {({ isActive }) =>
        item.to === "/threads" ? <IconChatSolid size={28} strokeWidth={1.9} active={isActive} /> : <item.icon size={26} strokeWidth={1.9} />
      }
    </NavLink>
  );
}

function TabLink({ item }: { item: NavItem }) {
  const { td } = useLayoutT();
  return (
    <NavLink
      to={item.to}
      state={navState(item.to)}
      className={({ isActive }) => `relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] ${isActive ? "text-brand-500" : "text-ink-soft"}`}
    >
      <item.icon size={20} />
      <span className="truncate">{td(item.short)}</span>
    </NavLink>
  );
}

function PresentationRailButton() {
  const p = usePresentationMode();
  const { t } = useLayoutT();
  const title = p.active ? t("presentationActive") : t("presentationIdle");
  return (
    <button
      type="button"
      onClick={p.active ? p.requestStop : p.openSetup}
      title={title}
      aria-label={title}
      aria-pressed={p.active}
      className={`${RAIL_BTN} ${p.active ? "bg-[#2D2926] text-white" : RAIL_IDLE}`}
    >
      <IconPresentation size={26} strokeWidth={1.9} />
    </button>
  );
}

export function SidebarNav({
  session,
  killSwitch,
  onLogout,
}: {
  session: SessionStatus | null;
  killSwitch: KillSwitchState | null;
  onLogout: () => void;
}) {
  const { openSettings } = useDashboardShell();
  const { t, lang } = useLayoutT();
  const presenting = usePresentationMode().active;
  const topItems = presenting ? TOP_ITEMS.slice(0, 1) : TOP_ITEMS;
  const tone = sessionTone(session);
  const nickName = session?.account?.displayName ?? session?.displayName ?? session?.account?.id ?? t("noNumber");
  const statusText = `${nickName} - ${sessionShortText(session, lang)} - v${__APP_VERSION__}`;

  return (
    <>
      {/* Từ lg: cột icon Pebsteel Blue (cả chế độ tối: chữ trắng chỉ đặt trên xanh 70-100%) */}
      <aside className="hidden h-screen w-16 shrink-0 flex-col items-center bg-[#0031A7] py-3 lg:flex">
        <button type="button" onClick={() => openSettings("account")} title={statusText} aria-label={t("accountAria", { status: statusText })} className="relative mb-3 rounded-full ring-2 ring-white/60">
          <ContactAvatar name={nickName} seed={session?.account?.id ?? "số"} url={session?.account?.avatarUrl} size="md" />
          <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${TONE_DOT_CLASS[tone]}`} />
        </button>
        <nav className="flex flex-1 flex-col items-center gap-2">
          {topItems.map((item) => (
            <RailLink key={item.to} item={item} />
          ))}
          <PresentationRailButton />
        </nav>
        {/* Khóa khẩn cấp đang bật thì mọi tin đều đứng: phải thấy được ở MỌI trang */}
        {killSwitch?.killed && (
          <button type="button" onClick={() => openSettings("kill-switch")} title={t("killSwitchOn")} aria-label={t("killSwitchOn")} className={`${RAIL_BTN} mb-1 bg-[#2D2926] text-white`}>
            <IconWarning size={20} />
          </button>
        )}
        {!presenting && (
          <div className="mb-1">
            <RailLink item={OVERVIEW} />
          </div>
        )}
        <SidebarSettingsMenu variant="rail" onLogout={onLogout}>
          <IconGear size={26} strokeWidth={1.9} />
        </SidebarSettingsMenu>
      </aside>

      {/* Dưới lg: thanh icon ở đáy màn hình, cùng thứ tự với cột icon */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-stretch border-t border-line bg-surface lg:hidden">
        {(presenting ? topItems : [...TOP_ITEMS, OVERVIEW]).map((item) => (
          <TabLink key={item.to} item={item} />
        ))}
        <SidebarSettingsMenu variant="tab" onLogout={onLogout}>
          <IconGear size={20} />
          <span className="truncate">{t("settings")}</span>
          {/* Màn hẹp không có avatar: chấm trạng thái nghe tin nằm ở đây; khóa khẩn cấp bật thì chấm đen */}
          <span className={`absolute right-[30%] top-2 h-2 w-2 rounded-full ${killSwitch?.killed ? "bg-ink" : TONE_DOT_CLASS[tone]}`} />
        </SidebarSettingsMenu>
      </nav>
    </>
  );
}
