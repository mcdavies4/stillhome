import { notPower } from "@/lib/not-power";

// The five bill tabs (Electricity, Cable TV, Airtime, Internet, Data). The pay page and the web bot both use this list,
// so a provider is filed under the same tab everywhere.
export type TabBiller = {
  biller_code: string; item_code: string; name: string; biller_name: string; short_name: string;
  amount: number; is_airtime: boolean; label_name: string;
};

export const TABS = [
  { key: "electricity", label: "Electricity", match: (b: TabBiller) => !notPower(b.biller_name + " " + b.name) && /ELECTRIC|DISCO|PREPAID METER|EKEDC|IKEDC|EEDC|AEDC|IBEDC|PHED|KEDCO|BEDC|JED|YEDC|ABUJA|ENUGU DISCO|KANO DISCO|KADUNA|ECG|ELECTRICITY COMPANY/i.test(b.biller_name + " " + b.name) },
  { key: "cable", label: "Cable TV", match: (b: TabBiller) => /DSTV|GOTV|STARTIMES|SHOWMAX/i.test(b.biller_name + " " + b.name) && !/ELECTRIC/i.test(b.biller_name + " " + b.name) },
  { key: "airtime", label: "Airtime", match: (b: TabBiller) => b.is_airtime || /VTU|AIRTIME/i.test(b.biller_name + " " + b.name + " " + (b.short_name ?? "")) },
  { key: "internet", label: "Internet", match: (b: TabBiller) => /SPECTRANET|SMILE/i.test(b.biller_name + " " + b.name + " " + (b.short_name ?? "")) && !b.is_airtime },
  { key: "data", label: "Data", match: (b: TabBiller) => /DATA|BROADBAND|SURFLINE|BUNDLE|POSTPAID PAYMENT/i.test(b.biller_name + " " + b.name) && !b.is_airtime && !/DSTV|GOTV|STARTIMES|SHOWMAX/i.test(b.biller_name + " " + b.name) && !/SPECTRANET|SMILE/i.test(b.biller_name + " " + b.name + " " + (b.short_name ?? "")) },
];
