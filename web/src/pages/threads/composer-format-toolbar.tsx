import { useRef, type ReactNode } from "react";
import {
  IconBold,
  IconBulletList,
  IconEraser,
  IconExpand,
  IconIndent,
  IconItalic,
  IconNumberList,
  IconOutdent,
  IconRedo,
  IconStrike,
  IconUndoArrow,
} from "../../shared/composer-icons";
import type { EditorCommand, FormatState } from "./composer-editor-commands";
import { useComposerT } from "../../i18n/composer.catalog";

/**
 * Thanh "Định dạng tin nhắn" dưới ô soạn - chỉ những gì WhatsApp hiện được: đậm, nghiêng, gạch ngang, gạch đầu dòng,
 * đánh số, thụt lề (gửi đi thành *chữ*, _chữ_, ~chữ~, "- ", "1. "). WhatsApp không có màu, cỡ chữ, gạch chân. Mọi nút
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
  const { t } = useComposerT();

  const run = (cmd: EditorCommand) => onCommand(cmd);

  return (
    <div ref={box} className="flex items-center gap-1" role="toolbar" aria-label={t("formatToolbar")}>
      <FmtButton title={t("fmtBold")} active={state.bold} onClick={() => run({ kind: "bold" })}>
        <IconBold size={20} />
      </FmtButton>
      <FmtButton title={t("fmtItalic")} active={state.italic} onClick={() => run({ kind: "italic" })}>
        <IconItalic size={20} />
      </FmtButton>
      <FmtButton title={t("fmtStrike")} active={state.strike} onClick={() => run({ kind: "strike" })}>
        <IconStrike size={20} />
      </FmtButton>
      <FmtButton title={t("fmtClear")} onClick={() => run({ kind: "clear" })}>
        <IconEraser size={20} />
      </FmtButton>
      <FmtButton title={t("fmtBullet")} active={state.bullet} onClick={() => run({ kind: "bullet" })}>
        <IconBulletList size={20} />
      </FmtButton>
      <FmtButton title={t("fmtNumber")} active={state.number} onClick={() => run({ kind: "number" })}>
        <IconNumberList size={20} />
      </FmtButton>
      <FmtButton title={t("fmtIndent")} onClick={() => run({ kind: "indent" })}>
        <IconIndent size={20} />
      </FmtButton>
      <FmtButton title={t("fmtOutdent")} onClick={() => run({ kind: "outdent" })}>
        <IconOutdent size={20} />
      </FmtButton>
      <FmtButton title={t("fmtUndo")} onClick={() => run({ kind: "undo" })}>
        <IconUndoArrow size={20} />
      </FmtButton>
      <FmtButton title={t("fmtRedo")} onClick={() => run({ kind: "redo" })}>
        <IconRedo size={20} />
      </FmtButton>
      <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
      <FmtButton title={t("fmtExpand")} active={expanded} onClick={onToggleExpand}>
        <IconExpand size={20} />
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
        active ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-500" : "text-ink hover:bg-tile"
      }`}
    >
      {children}
    </button>
  );
}
