import type { SendSettings } from "../../archive-api-types";
import { settingsCatalog } from "../../i18n/settings.catalog";
import type { en } from "../../i18n/settings.en";
import type { Lang } from "../../../../src/shared/i18n/lang";
import { createTranslator } from "../../../../src/shared/i18n/translator";

export type SettingKey = keyof SendSettings;
type FieldText = Extract<keyof typeof en, `field${string}`>;
type UnitText = Extract<keyof typeof en, `unit${string}`>;

export type SettingField = {
  key: SettingKey;
  /** Khóa từ điển (settings.*) của nhãn, câu giải thích, đơn vị */
  label: FieldText;
  help: FieldText;
  unit: UnitText | null;
  min: number;
  max: number;
  /** Ô giờ trong ngày - hiện bằng ô chọn "07:00" thay cho ô gõ số */
  hour?: boolean;
};

/**
 * Nhãn + giới hạn từng ô. Giới hạn chép theo schema phía server
 * (src/storage/send-settings-store.ts) chỉ để báo lỗi sớm ngay trên form; server
 * vẫn kiểm lại và câu lỗi 400 của nó luôn được hiện ra.
 */
export const SINGLE_FIELDS: SettingField[] = [
  {
    key: "singleMinGapSeconds",
    label: "fieldSingleMinGapLabel",
    help: "fieldSingleMinGapHelp",
    unit: "unitSeconds",
    min: 0,
    max: 3600,
  },
  {
    key: "maxLatenessHours",
    label: "fieldMaxLatenessLabel",
    help: "fieldMaxLatenessHelp",
    unit: "unitHours",
    min: 1,
    max: 720,
  },
];

export const BATCH_FIELDS: SettingField[] = [
  {
    key: "batchMinGapSeconds",
    label: "fieldBatchMinGapLabel",
    help: "fieldBatchMinGapHelp",
    unit: "unitSeconds",
    min: 1,
    max: 7200,
  },
  { key: "batchMaxGapSeconds", label: "fieldBatchMaxGapLabel", help: "fieldBatchMaxGapHelp", unit: "unitSeconds", min: 1, max: 7200 },
  {
    key: "batchWindowStartHour",
    label: "fieldBatchWindowStartLabel",
    help: "fieldBatchWindowStartHelp",
    unit: null,
    min: 0,
    max: 23,
    hour: true,
  },
  { key: "batchWindowEndHour", label: "fieldBatchWindowEndLabel", help: "fieldBatchWindowEndHelp", unit: null, min: 1, max: 24, hour: true },
  {
    key: "batchDailyCap",
    label: "fieldBatchDailyCapLabel",
    help: "fieldBatchDailyCapHelp",
    unit: "unitMessages",
    min: 0,
    max: 5000,
  },
  { key: "batchMaxItems", label: "fieldBatchMaxItemsLabel", help: "fieldBatchMaxItemsHelp", unit: "unitPeople", min: 1, max: 500 },
];

export const LOOKUP_FIELDS: SettingField[] = [
  {
    key: "lookupDailyCap",
    label: "fieldLookupDailyCapLabel",
    help: "fieldLookupDailyCapHelp",
    unit: "unitNumbers",
    min: 0,
    max: 1000,
  },
  {
    key: "lookupMinGapSeconds",
    label: "fieldLookupMinGapLabel",
    help: "fieldLookupMinGapHelp",
    unit: "unitSeconds",
    min: 1,
    max: 3600,
  },
  { key: "lookupMaxGapSeconds", label: "fieldLookupMaxGapLabel", help: "fieldLookupMaxGapHelp", unit: "unitSeconds", min: 1, max: 3600 },
];

export const ALL_FIELDS: SettingField[] = [...SINGLE_FIELDS, ...BATCH_FIELDS, ...LOOKUP_FIELDS];

export type SettingsDraft = Record<SettingKey, string>;

export function toDraft(s: SendSettings): SettingsDraft {
  return Object.fromEntries(ALL_FIELDS.map((f) => [f.key, String(s[f.key])])) as SettingsDraft;
}

/** Kiểm form; trả lỗi theo từng ô (rỗng = hợp lệ) và bản số đã parse khi không có lỗi */
export function validateDraft(draft: SettingsDraft, lang: Lang): { errors: Partial<Record<SettingKey, string>>; values: SendSettings | null } {
  const { t } = createTranslator(settingsCatalog, lang);
  const errors: Partial<Record<SettingKey, string>> = {};
  const values = {} as SendSettings;
  for (const f of ALL_FIELDS) {
    const raw = draft[f.key].trim();
    const n = Number(raw);
    if (raw === "" || !Number.isInteger(n)) errors[f.key] = t("errInteger");
    else if (n < f.min || n > f.max) errors[f.key] = t("errRange", { min: f.min, max: f.max });
    else values[f.key] = n;
  }
  if (!errors.batchMinGapSeconds && !errors.batchMaxGapSeconds && values.batchMinGapSeconds > values.batchMaxGapSeconds) {
    errors.batchMaxGapSeconds = t("errMaxGap");
  }
  if (!errors.lookupMinGapSeconds && !errors.lookupMaxGapSeconds && values.lookupMinGapSeconds > values.lookupMaxGapSeconds) {
    errors.lookupMaxGapSeconds = t("errMaxGap");
  }
  if (!errors.batchWindowStartHour && !errors.batchWindowEndHour && values.batchWindowStartHour >= values.batchWindowEndHour) {
    errors.batchWindowEndHour = t("errWindowEnd");
  }
  return { errors, values: Object.keys(errors).length === 0 ? values : null };
}

/** Chỉ gửi các ô đã đổi: PUT nhận Partial, gửi cả bộ thì ghi đè luôn những ô người dùng không đụng tới */
export function changedFields(saved: SendSettings, next: SendSettings): Partial<SendSettings> {
  const patch: Partial<SendSettings> = {};
  for (const f of ALL_FIELDS) if (saved[f.key] !== next[f.key]) patch[f.key] = next[f.key];
  return patch;
}
