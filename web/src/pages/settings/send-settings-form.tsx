import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { SendSettings, SettingsResponse } from "../../archive-api-types";
import { api, errorText } from "../../dashboard-api-client";
import { IconSend } from "../../shared/action-and-media-icons";
import { SelectMenu } from "../../shared/select-menu";
import { BTN_PRIMARY, BTN_SECONDARY, SectionCard } from "../../shared/ui-bits";
import { useSettingsT } from "../../i18n/settings.catalog";
import {
  BATCH_FIELDS,
  changedFields,
  LOOKUP_FIELDS,
  SINGLE_FIELDS,
  toDraft,
  validateDraft,
  type SettingField,
  type SettingsDraft,
} from "./send-settings-fields";

const hourOptions = (min: number, max: number) =>
  Array.from({ length: max - min + 1 }, (_, i) => {
    const h = min + i;
    return { value: String(h), label: `${String(h).padStart(2, "0")}:00` };
  });

function FieldRow({
  field,
  value,
  error,
  onChange,
}: {
  field: SettingField;
  value: string;
  error: string | undefined;
  onChange: (v: string) => void;
}) {
  const { t } = useSettingsT();
  const id = `setting-${field.key}`;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-[13px] font-bold text-ink">
        {t(field.label)}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        {field.hour ? (
          <div className="w-32">
            <SelectMenu id={id} value={value} options={hourOptions(field.min, field.max)} onChange={onChange} size="md" />
          </div>
        ) : (
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={field.min}
            max={field.max}
            step={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={error ? true : undefined}
            className={`gc-input w-32 ${error ? "border-ink" : ""}`}
          />
        )}
        {field.unit && <span className="text-[13px] text-ink-soft">{t(field.unit)}</span>}
      </div>
      {error ? (
        <p className="mt-1 text-[12px] text-ink">✕ {error}</p>
      ) : (
        <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{t(field.help)}</p>
      )}
    </div>
  );
}

export function SendSettingsForm({ saved, onSaved }: { saved: SendSettings; onSaved: (r: SettingsResponse) => void }) {
  const { t, lang } = useSettingsT();
  const [draft, setDraft] = useState<SettingsDraft>(() => toDraft(saved));
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Server trả bản mới (lưu xong, tải lại) thì form theo bản đó
  useEffect(() => setDraft(toDraft(saved)), [saved]);

  const { errors, values } = useMemo(() => validateDraft(draft, lang), [draft, lang]);
  const patch = values ? changedFields(saved, values) : {};
  const dirty = isDraftDirty(draft, saved);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!values || Object.keys(patch).length === 0) return;
    setBusy(true);
    setServerError(null);
    setNotice(null);
    try {
      onSaved(await api.updateSettings(patch));
      setNotice(t("saved"));
    } catch (err) {
      setServerError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const set = (key: SettingField["key"]) => (v: string) => {
    setNotice(null);
    setDraft((d) => ({ ...d, [key]: v }));
  };

  return (
    <form onSubmit={submit}>
      <SectionCard icon={IconSend} title={t("sendFormTitle")} subtitle={t("sendFormSubtitle")}>
        <h3 className="mb-3 text-[12px] font-bold uppercase tracking-wider text-ink-soft/70">{t("groupSingle")}</h3>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {SINGLE_FIELDS.map((f) => (
            <FieldRow key={f.key} field={f} value={draft[f.key]} error={errors[f.key]} onChange={set(f.key)} />
          ))}
        </div>

        <h3 className="mb-3 mt-6 text-[12px] font-bold uppercase tracking-wider text-ink-soft/70">
          {t("groupBatch")}
        </h3>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {BATCH_FIELDS.map((f) => (
            <FieldRow key={f.key} field={f} value={draft[f.key]} error={errors[f.key]} onChange={set(f.key)} />
          ))}
        </div>

        <h3 className="mb-3 mt-6 text-[12px] font-bold uppercase tracking-wider text-ink-soft/70">{t("groupLookup")}</h3>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {LOOKUP_FIELDS.map((f) => (
            <FieldRow key={f.key} field={f} value={draft[f.key]} error={errors[f.key]} onChange={set(f.key)} />
          ))}
        </div>

        {serverError && <p className="mt-4 break-words text-[13px] text-ink">✕ {serverError}</p>}
        {notice && <p className="mt-4 text-[13px] text-ink">✓ {notice}</p>}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN_SECONDARY} disabled={!dirty || busy} onClick={() => setDraft(toDraft(saved))}>
            {t("undo")}
          </button>
          <button type="submit" className={BTN_PRIMARY} disabled={!values || Object.keys(patch).length === 0 || busy}>
            {busy ? t("saving") : t("saveSettings")}
          </button>
        </div>
      </SectionCard>
    </form>
  );
}

/** Form có khác bản đã lưu không - so trên chuỗi để cả ô đang gõ dở (chưa hợp lệ) cũng tính */
function isDraftDirty(draft: SettingsDraft, saved: SendSettings): boolean {
  const base = toDraft(saved);
  return (Object.keys(base) as (keyof SettingsDraft)[]).some((k) => base[k] !== draft[k].trim());
}
