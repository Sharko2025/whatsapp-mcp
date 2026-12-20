import type { ReactNode } from "react";
import type { TextStyleSpan } from "../../archive-api-types";
import { buildRichBlocks, buildRichLines, hasLineStyles, type RichList } from "./rich-text-lines";
import { buildRichSegments, shortenLongUrl, type RichSegment, type SegmentStyle } from "./rich-text-segments";

/** Mỗi bậc thụt lề: danh sách con lùi thêm 30px so với chữ của mục cha */
const INDENT_PX = 30;

function segmentClass(s: SegmentStyle): string {
  return [
    s.bold ? "font-semibold" : "",
    // Nhắc tên (@Tên) tô xanh
    s.mention ? "text-brand-600 dark:text-brand-600" : "",
    s.italic ? "italic" : "",
    s.strike ? "line-through" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function renderSegments(segments: RichSegment[]): ReactNode[] {
  return segments.map((seg, i) => {
    const cls = segmentClass(seg.style);
    return seg.href ? (
      <a key={i} href={seg.href} target="_blank" rel="noopener noreferrer nofollow" title={seg.href} className={`text-brand-600 hover:underline dark:text-brand-600 ${cls}`}>
        {shortenLongUrl(seg.text)}
      </a>
    ) : cls ? (
      <span key={i} className={cls}>
        {seg.text}
      </span>
    ) : (
      seg.text
    );
  });
}

/**
 * Danh sách: thẻ ul / ol thật, cách trên dưới 15px, chữ lùi 40px, dấu tròn đặc / số thứ tự do trình duyệt
 * vẽ (chép tin không dính dấu vào chữ, dán lại vào khung soạn vẫn ra danh sách); danh sách con lùi thêm 30px, không cách dòng.
 */
function RichListView({ list, nested = false }: { list: RichList; nested?: boolean }) {
  const Tag = list.type === "number" ? "ol" : "ul";
  return (
    <Tag className={`${list.type === "number" ? "list-decimal" : "list-disc"} ${nested ? "my-0 pl-[30px]" : "my-[15px] pl-10"}`}>
      {list.items.map((item, i) => (
        <li key={i} className={`whitespace-pre-wrap ${item.line ? "" : "list-none"}`}>
          {item.line && (item.line.segments.length > 0 ? renderSegments(item.line.segments) : <br />)}
          {item.sublists.map((sub, k) => (
            <RichListView key={k} list={sub} nested />
          ))}
        </li>
      ))}
    </Tag>
  );
}

/**
 * Chữ của một tin: giữ xuống dòng, hiện đậm / nghiêng / gạch ngang người gửi đã đặt, danh sách gạch đầu dòng /
 * đánh số và thụt lề, link http(s) bấm được (mở tab mới, không gửi Referer; link rất dài hiện rút gọn ở giữa). Không dùng
 * HTML của tin: mọi thứ dựng từ chữ thuần + danh sách định dạng đã lọc.
 */
export function RichMessageText({ text, styles }: { text: string; styles: TextStyleSpan[] }) {
  if (hasLineStyles(styles)) {
    return (
      // Dòng cao 22px; mỗi dòng thường là một khối, dòng thụt lề mang data-wa-indent để dán lại giữ bậc
      <div className="leading-[22px] [overflow-wrap:anywhere]">
        {buildRichBlocks(buildRichLines(text, styles)).map((b, i) =>
          b.kind === "list" ? (
            <RichListView key={i} list={b.list} />
          ) : (
            <div key={i} className="whitespace-pre-wrap" style={b.line.indent ? { paddingLeft: b.line.indent * INDENT_PX } : undefined} data-wa-indent={b.line.indent || undefined}>
              {b.line.segments.length > 0 ? renderSegments(b.line.segments) : <br />}
            </div>
          ),
        )}
      </div>
    );
  }
  return <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{renderSegments(buildRichSegments(text, styles))}</p>;
}
