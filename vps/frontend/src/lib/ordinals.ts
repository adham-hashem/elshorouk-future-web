const AR = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر"];
const EN = ["1st", "2nd", "3rd"];

export function installmentName(n: number) {
  return {
    name_ar: `القسط ${AR[n - 1] ?? n}`,
    name_en: `${EN[n - 1] ?? `${n}th`} installment`,
  };
}

export function intakeName(n: number) {
  return { name_ar: `الدفعة ${AR[n - 1] ?? n}`, name_en: `Intake ${n}` };
}
