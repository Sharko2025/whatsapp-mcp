import { useRef, type ReactNode } from "react";
import {
  IconZaloBold,
  IconZaloBulletList,
  IconZaloEraser,
  IconZaloExpand,
  IconZaloIndent,
  IconZaloItalic,
  IconZaloNumberList,
  IconZaloOutdent,
  IconZaloRedo,
  IconZaloStrike,
  IconZaloUndo,
} from "../../shared/composer-zalo-style-icons";
import type { EditorCommand, FormatState } from "./composer-editor-commands";

/**
 * Thanh "Định dạng tin nhắn" dưới ô soạn - chỉ những gì WhatsApp hiện được: đậm, nghiêng, gạch ngang, gạch đầu dòng,
 * đánh số, thụt lề (gửi đi thành *chữ*, _chữ_, ~chữ~, "- ", "1. "). Không có màu, cỡ chữ, gạch chân như Zalo. Mọi nút
 * chặn mousedown để vùng chữ đang chọn không mất. `trailing`: nút bên phải cùng hàng (nút gửi).
 */
export function ComposerFormatToolbar({
  state,
  expanded,
  onCommand,
  onToggleExpand,
  trailing,
}: {
  state: FormatState;
  expanded: boolean;
  onCommand: (cmd: EditorCommand) => void;
  onToggleExpand: () => void;
  trailing?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);

  const run = (cmd: EditorCommand) => onCommand(cmd);

  return (
    <div ref={box} className="flex items-center gap-1" role="toolbar" aria-label="Định dạng tin nhắn">
      <FmtButton title="In đậm" active={state.bold} onClick={() => run({ kind: "bold" })}>
        <IconZaloBold size={20} />
      </FmtButton>
      <FmtButton title="In nghiêng" active={state.italic} onClick={() => run({ kind: "italic" })}>
        <IconZaloItalic size={20} />
      </FmtButton>
      <FmtButton title="Gạch ngang chữ" active={state.strike} onClick={() => run({ kind: "strike" })}>
        <IconZaloStrike size={20} />
      </FmtButton>
      <FmtButton title="Bỏ tất cả định dạng" onClick={() => run({ kind: "clear" })}>
        <IconZaloEraser size={20} />
      </FmtButton>
      <FmtButton title="Gạch đầu dòng" active={state.bullet} onClick={() => run({ kind: "bullet" })}>
        <IconZaloBulletList size={20} />
      </FmtButton>
      <FmtButton title="Đánh số" active={state.number} onClick={() => run({ kind: "number" })}>
        <IconZaloNumberList size={20} />
      </FmtButton>
      <FmtButton title="Thụt lề" onClick={() => run({ kind: "indent" })}>
        <IconZaloIndent size={20} />
      </FmtButton>
      <FmtButton title="Bỏ thụt lề" onClick={() => run({ kind: "outdent" })}>
        <IconZaloOutdent size={20} />
      </FmtButton>
      <FmtButton title="Hoàn tác" onClick={() => run({ kind: "undo" })}>
        <IconZaloUndo size={20} />
      </FmtButton>
      <FmtButton title="Khôi phục hoàn tác" onClick={() => run({ kind: "redo" })}>
        <IconZaloRedo size={20} />
      </FmtButton>
      <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
      <FmtButton title="Mở rộng" active={expanded} onClick={onToggleExpand}>
        <IconZaloExpand size={20} />
      </FmtButton>
      {trailing && <div className="ml-auto flex items-center">{trailing}</div>}
    </div>
  );
}

/** Nút 30x30 bo 3px; đang bật: nền xanh nhạt, icon xanh; rê chuột: nền xám nhạt */
function FmtButton({ title, active = false, onClick, children }: { title: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[3px] ${
        active ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-500" : "text-ink hover:bg-[#e5e7eb] dark:hover:bg-tile"
      }`}
    >
      {children}
    </button>
  );
}
