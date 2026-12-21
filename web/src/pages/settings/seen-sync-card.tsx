import { useEffect, useState } from "react";
import type { SeenSyncResponse } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { IconWarning } from "../../shared/dashboard-icons";
import { ErrorNote, SectionCard, ToggleKnob } from "../../shared/ui-bits";
import { useSettingsT } from "../../i18n/settings.catalog";

const POLL_MS = 1_000;
const MAX_POLLS = 12;

/**
 * Cài đặt > Đồng bộ: bật thì đọc trên web sẽ báo WhatsApp để điện thoại hết số chưa đọc (bật mặc định); thẻ nói rõ
 * tắt thì số trên điện thoại vẫn còn. Mở thẻ là nhờ daemon hỏi
 * WhatsApp xem số đang bật hay tắt "Thông báo đã xem", để cảnh báo người gửi có thể thấy dấu tích xanh.
 */
export function SeenSyncCard({ readOnly }: { readOnly: boolean }) {
  const { t } = useSettingsT();
  const [state, setState] = useState<SeenSyncResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const poll = (left: number) => (r: SeenSyncResponse) => {
      if (stopped) return;
      // Chỉ lấy phần cài đặt WhatsApp (`accountShowsSeen`): câu trả lời tới muộn không đè nút vừa bấm
      setState((cur) => (cur ? { ...cur, accountShowsSeen: r.accountShowsSeen } : r));
      if (r.checking && left > 0) timer = setTimeout(() => void api.seenSync().then(poll(left - 1), fail), POLL_MS);
      else setChecking(false);
    };
    const fail = (err: unknown) => {
      if (stopped) return;
      setChecking(false);
      setError(errorText(err));
    };
    api.checkSeenSync().then(poll(MAX_POLLS), fail);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  async function toggle() {
    if (!state) return;
    setBusy(true);
    setError(null);
    try {
      const { enabled } = await api.setSeenSync(!state.enabled);
      setState((cur) => cur && { ...cur, enabled });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard title={t("seenTitle")} subtitle={t("seenSubtitle")}>
      {error && <ErrorNote message={error} />}
      <button
        type="button"
        role="switch"
        aria-checked={state?.enabled ?? false}
        disabled={!state || busy || readOnly}
        onClick={() => void toggle()}
        className="flex w-full items-center gap-3 py-1 text-left text-[15px] text-ink disabled:opacity-60"
      >
        <ToggleKnob on={state?.enabled ?? false} />
        {state?.enabled ? t("on") : t("off")}
      </button>
      {readOnly ? (
        <p className="mt-2 text-[13px] text-ink-soft">{t("seenReadOnly")}</p>
      ) : (
        state && (
          <>
            <p className="mt-2 text-[13.5px] text-ink">
              {state.enabled ? t("seenOnBody") : t("seenOffBody")}
            </p>
            <SeenStatusNote shown={state.accountShowsSeen} checking={checking} enabled={state.enabled} />
          </>
        )
      )}
    </SectionCard>
  );
}

function SeenStatusNote({ shown, checking, enabled }: { shown: boolean | null; checking: boolean; enabled: boolean }) {
  const { t } = useSettingsT();
  if (checking) return <p className="mt-2 text-[13px] text-ink-soft">{t("seenChecking")}</p>;
  if (shown === false) {
    return <p className="mt-2 text-[13px] text-ink-soft">{t("seenReceiptsOff")}</p>;
  }
  // Đã tắt đồng bộ thì không báo gì về WhatsApp, không có gì để cảnh báo
  if (!enabled) return null;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-[13px] font-bold text-ink">
      <IconWarning size={15} className="mt-0.5 shrink-0" />
      <span>{t("seenBlueTicks", { status: shown ? t("seenReceiptsOn") : t("seenReceiptsUnknown") })}</span>
    </p>
  );
}
