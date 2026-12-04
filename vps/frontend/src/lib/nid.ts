/** Egyptian national ID (14 digits) parser: C YYMMDD GG SSSS(gender) K */
const GOVS: Record<string, [string, string]> = {
  "01": ["القاهرة", "Cairo"], "02": ["الإسكندرية", "Alexandria"], "03": ["بورسعيد", "Port Said"],
  "04": ["السويس", "Suez"], "11": ["دمياط", "Damietta"], "12": ["الدقهلية", "Dakahlia"],
  "13": ["الشرقية", "Sharqia"], "14": ["القليوبية", "Qalyubia"], "15": ["كفر الشيخ", "Kafr El Sheikh"],
  "16": ["الغربية", "Gharbia"], "17": ["المنوفية", "Monufia"], "18": ["البحيرة", "Beheira"],
  "19": ["الإسماعيلية", "Ismailia"], "21": ["الجيزة", "Giza"], "22": ["بني سويف", "Beni Suef"],
  "23": ["الفيوم", "Fayoum"], "24": ["المنيا", "Minya"], "25": ["أسيوط", "Assiut"],
  "26": ["سوهاج", "Sohag"], "27": ["قنا", "Qena"], "28": ["أسوان", "Aswan"], "29": ["الأقصر", "Luxor"],
  "31": ["البحر الأحمر", "Red Sea"], "32": ["الوادي الجديد", "New Valley"], "33": ["مطروح", "Matrouh"],
  "34": ["شمال سيناء", "North Sinai"], "35": ["جنوب سيناء", "South Sinai"], "88": ["خارج الجمهورية", "Abroad"],
};

export type NidInfo = { birthDate: string; gender: "male" | "female"; governorateAr: string; governorateEn: string };

export function parseNationalId(raw: string): NidInfo | null {
  const id = (raw || "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  if (id.length !== 14) return null;
  const century = id[0] === "2" ? 1900 : id[0] === "3" ? 2000 : 0;
  if (!century) return null;
  const y = century + Number(id.slice(1, 3));
  const m = Number(id.slice(3, 5));
  const d = Number(id.slice(5, 7));
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || date > new Date()) return null;
  const gov = GOVS[id.slice(7, 9)];
  if (!gov) return null;
  return {
    birthDate: date.toISOString().slice(0, 10),
    gender: Number(id[12]) % 2 === 1 ? "male" : "female",
    governorateAr: gov[0],
    governorateEn: gov[1],
  };
}

export function normalizeNid(raw: string) {
  return (raw || "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
}
