import i18n from "../i18n/config";

export function formatMMK(value, language = i18n.language) {
  const amount = Number(value ?? 0);
  const formatted = Number.isFinite(amount)
    ? Math.round(amount).toLocaleString(language?.startsWith("mm") ? "my-MM" : "en-US", { maximumFractionDigits: 0 })
    : "0";
  return language?.startsWith("mm") ? `${formatted} ကျပ်` : `${formatted} MMK`;
}

export function tenderLabel(type, language = i18n.language) {
  const labels = {
    cash: ["Cash", "ငွေသား"], card: ["Card", "ကတ်"], bank_transfer: ["Bank transfer", "ဘဏ်ငွေလွှဲ"],
    kbzpay: ["KBZPay", "KBZPay"], wavepay: ["WavePay", "WavePay"], aya_pay: ["AYA Pay", "AYA Pay"],
    cb_pay: ["CB Pay", "CB Pay"], uab_pay: ["uabpay", "uabpay"], ok_dollar: ["OK Dollar", "OK Dollar"],
    other_wallet: ["Other mobile wallet", "အခြားမိုဘိုင်းငွေပေးချေမှု"], mobile_wallet: ["Mobile wallet", "မိုဘိုင်းငွေပေးချေမှု"],
  };
  const fallback = String(type ?? "cash").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const [english, burmese] = labels[type] ?? [fallback, fallback];
  return language?.startsWith("mm") ? burmese : english;
}

export function tenderTypeFromName(name) {
  const provider = String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_");
  if (provider.includes("kbz")) return "kbzpay";
  if (provider.includes("wave")) return "wavepay";
  if (provider.includes("aya")) return "aya_pay";
  if (provider.includes("cb")) return "cb_pay";
  if (provider.includes("uab")) return "uab_pay";
  if (provider.includes("ok_dollar") || provider.includes("okdollar")) return "ok_dollar";
  return provider && !["wallet", "mobile_wallet", "other", "other_wallet"].includes(provider) ? provider : "other_wallet";
}
