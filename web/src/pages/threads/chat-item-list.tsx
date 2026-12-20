import { ChatItemRow, itemHasMessage, rowSelection } from "./chat-item-row";
import type { MessageLayout } from "./message-grouping";
import type { ChatItem } from "./photo-album-grouping";
import type { MessageActions } from "./message-action-rules";

/** Danh sách tin của khung chat */
export function ChatItemList(p: {
  items: ChatItem[];
  layouts: MessageLayout[];
  highlightId: number | null;
  isGroup: boolean;
  timeZone: string;
  onMediaLoad: () => void;
  onMediaRetried: () => void;
  onJumpToMessage: (id: number) => void;
  actions?: MessageActions;
  selected: ReadonlySet<number> | null;
  toggle: (ids: number[]) => void;
}) {
  return p.items.map((item, i) => (
    <ChatItemRow
      key={item.msg.id}
      item={item}
      layout={p.layouts[i]!}
      highlighted={itemHasMessage(item, p.highlightId)}
      isGroup={p.isGroup}
      timeZone={p.timeZone}
      onMediaLoad={p.onMediaLoad}
      onMediaRetried={p.onMediaRetried}
      onJumpToMessage={p.onJumpToMessage}
      actions={p.actions}
      selection={p.selected ? rowSelection(p.selected, item, p.toggle) : undefined}
    />
  ));
}
