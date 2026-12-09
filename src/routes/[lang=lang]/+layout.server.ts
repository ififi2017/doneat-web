import { isLocale } from "$lib/locale";
import { loadStrings } from "$lib/strings.server";
import { error } from "@sveltejs/kit";
import type { LayoutServerLoad } from "./$types";

/** Every string the app's pages use, picked per language at build time. */
const KEYS = [
  // Classic, already translated in 19 languages.
  "landingTagline",
  "shareImageHeadline",
  "shareCardOffAt",
  "shareTileBefore",
  "offWorkToday",
  "moneyEarned",
  "showEarnings",
  "hideEarnings",
  "summaryThisWeek",
  "summaryThisYear",
  "summaryEstimateNote",
  "settings",
  "return",
  "startCountdown",
  "startTime",
  "endTime",
  "workdaysLabel",
  "restDay",
  "reminder",
  "salarySettings",
  "salaryType",
  "monthly",
  "daily",
  "amount",
  "monthlyWorkingDays",
  "dailySalaryBasisScheduledMonth",
  "scheduledMonthWorkdays",
  "dailySalaryBasisScheduledMonthNote",
  "overtimeDefaultRow",
  "overtimeDefaultUsual",
  "overtimePayUnpaid",
  "overtimeMultiplierCustom",
  "overtimeMultiplierRow",
  "overtimeDefaultNote",
  "sameTimeError",
  "offWorkReminder",
  "fifteenMinutesLeft",
  "todaysShift",
  "appearanceSection",
  "theme",
  "light",
  "dark",
  "auto",
  // 4.0 only, in src/locales.
  "setupTitle",
  "setupNote",
  "todayFull",
  "doneHours",
  "doneHoursEarned",
  "reminderAndPay",
  "languageRow",
  "optional",
  "storedLocally",
] as const;

export type StringKey = (typeof KEYS)[number];

export const load: LayoutServerLoad = ({ params }) => {
  if (!isLocale(params.lang)) error(404);
  return {
    lang: params.lang,
    strings: loadStrings(params.lang, KEYS) as Record<StringKey, string>,
  };
};
