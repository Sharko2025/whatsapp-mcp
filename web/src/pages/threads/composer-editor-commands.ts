/**
 * Lệnh của thanh Định dạng tin nhắn trên ô soạn (contenteditable): dùng `document.execCommand` của trình duyệt (đậm, danh
 * sách, thụt lề, hoàn tác... đều có sẵn, và Ctrl+Z hoàn tác được).
 */
export type FormatState = {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  bullet: boolean;
  number: boolean;
};
export const EMPTY_FORMAT: FormatState = { bold: false, italic: false, strike: false, bullet: false, number: false };

export type EditorCommand = { kind: "bold" | "italic" | "strike" | "clear" | "bullet" | "number" | "indent" | "outdent" | "undo" | "redo" };

const SIMPLE: Record<EditorCommand["kind"], string> = {
  bold: "bold",
  italic: "italic",
  strike: "strikeThrough",
  clear: "removeFormat",
  bullet: "insertUnorderedList",
  number: "insertOrderedList",
  indent: "indent",
  outdent: "outdent",
  undo: "undo",
  redo: "redo",
};

export function runEditorCommand(root: HTMLElement, cmd: EditorCommand): void {
  document.execCommand("styleWithCSS", false, "false");
  document.execCommand(SIMPLE[cmd.kind], false);
  normalizeEditorDom(root);
}

/** Dọn ô soạn sau mỗi lệnh và mỗi lần gõ: style="" rỗng trình duyệt để lại, thẻ `<font>` (WhatsApp không có màu / cỡ chữ) */
export function normalizeEditorDom(root: HTMLElement): void {
  for (const el of [...root.querySelectorAll('[style=""]')]) el.removeAttribute("style");
  for (const font of [...root.querySelectorAll("font")]) font.replaceWith(...font.childNodes);
}

/** Trạng thái các nút cho chỗ con trỏ đang đứng (nút nào sáng) */
export function readFormatState(root: HTMLElement): FormatState {
  const sel = window.getSelection();
  const anchor = sel?.anchorNode ?? null;
  if (!anchor || !root.contains(anchor)) return EMPTY_FORMAT;
  const q = (c: string) => {
    try {
      return document.queryCommandState(c);
    } catch {
      return false;
    }
  };
  return {
    bold: q("bold"),
    italic: q("italic"),
    strike: q("strikeThrough"),
    bullet: q("insertUnorderedList"),
    number: q("insertOrderedList"),
  };
}

/** Con trỏ đang ở trong một mục danh sách (Shift+Enter tạo mục mới thay vì xuống dòng trong mục) */
export function caretInListItem(root: HTMLElement): boolean {
  const anchor = window.getSelection()?.anchorNode ?? null;
  const el = anchor instanceof Element ? anchor : anchor?.parentElement;
  const li = el?.closest("li");
  return !!li && root.contains(li);
}
