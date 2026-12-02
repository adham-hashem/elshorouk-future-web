import type { PermissionMatrix } from "./permissions";
import { DEFAULT_PERMISSIONS } from "./permissions";

export type SiteSettings = {
  name_ar: string; name_en: string;
  tagline_ar: string; tagline_en: string;
  logo_url: string;
  phone: string; phone2: string; whatsapp: string; email: string;
  address_ar: string; address_en: string;
  hours_ar: string; hours_en: string;
  map_embed: string;
  facebook: string; instagram: string; youtube: string; tiktok: string; linkedin: string;
  footer_about_ar: string; footer_about_en: string;
  currency_ar: string; currency_en: string;
  allow_applications: boolean;
};

export type ThemeSettings = {
  primary: string; secondary: string; accent: string;
  radius: number;
  light_bg: string; light_surface: string; light_fg: string;
  dark_bg: string; dark_surface: string; dark_fg: string;
  default_mode: "light" | "dark" | "system";
};

export type SectionType =
  | "hero" | "stats" | "programs" | "features" | "about" | "cta" | "testimonials" | "faq" | "contact" | "text";

export type HomeSection = { id: string; type: SectionType; enabled: boolean; data: Record<string, any> };
export type NavItem = { label_ar: string; label_en: string; href: string };

export type FinanceSettings = {
  staff_email_notifications: boolean;
  student_email_on_payment: boolean;
  student_email_on_order: boolean;
  receipt_note_ar: string; receipt_note_en: string;
};

export type AllSettings = {
  site: SiteSettings;
  theme: ThemeSettings;
  home: { sections: HomeSection[] };
  nav: { items: NavItem[] };
  translations: { ar: Record<string, string>; en: Record<string, string> };
  permissions: PermissionMatrix;
  finance: FinanceSettings;
};

export const DEFAULT_SETTINGS: AllSettings = {
  site: {
    name_ar: "مركز تدريب الشروق فيوتشر",
    name_en: "El Shorouk Future Training Center",
    tagline_ar: "نصنع مستقبلك المهني بخطوات واثقة",
    tagline_en: "Building your professional future with confident steps",
    logo_url: "/logo.svg",
    phone: "", phone2: "", whatsapp: "", email: "",
    address_ar: "", address_en: "",
    hours_ar: "السبت – الخميس: ٩ صباحًا – ٩ مساءً",
    hours_en: "Sat – Thu: 9 AM – 9 PM",
    map_embed: "",
    facebook: "", instagram: "", youtube: "", tiktok: "", linkedin: "",
    footer_about_ar: "مركز تدريب معتمد يقدم برامج تدريبية متخصصة في الخدمات الصحية وتكنولوجيا المعلومات وغيرها لتأهيل الشباب لسوق العمل.",
    footer_about_en: "An accredited training center offering specialized programs in health services, IT and more, preparing youth for the job market.",
    currency_ar: "ج.م", currency_en: "EGP",
    allow_applications: true,
  },
  theme: {
    primary: "#1d4ed8",
    secondary: "#f59e0b",
    accent: "#10b981",
    radius: 14,
    light_bg: "#f6f8fc", light_surface: "#ffffff", light_fg: "#0f172a",
    dark_bg: "#0b1020", dark_surface: "#131a2e", dark_fg: "#e5e9f5",
    default_mode: "system",
  },
  home: {
    sections: [
      {
        id: "hero", type: "hero", enabled: true,
        data: {
          badge_ar: "التسجيل مفتوح الآن", badge_en: "Enrollment is open",
          title_ar: "ابدأ مستقبلك مع الشروق فيوتشر", title_en: "Start your future with El Shorouk Future",
          subtitle_ar: "برامج تدريبية عملية ومعتمدة في الخدمات الصحية وتكنولوجيا المعلومات، بإشراف نخبة من المدربين المتخصصين.",
          subtitle_en: "Practical, accredited training programs in health services and IT, led by expert instructors.",
          cta1_label_ar: "سجّل الآن", cta1_label_en: "Apply now", cta1_link: "/apply",
          cta2_label_ar: "تعرّف على البرامج", cta2_label_en: "Explore programs", cta2_link: "/programs",
          image: "",
        },
      },
      {
        id: "stats", type: "stats", enabled: true,
        data: {
          items: [
            { value: "+1500", label_ar: "متدرب", label_en: "Trainees" },
            { value: "+20", label_ar: "برنامج تدريبي", label_en: "Programs" },
            { value: "+30", label_ar: "مدرب معتمد", label_en: "Certified trainers" },
            { value: "95%", label_ar: "نسبة الرضا", label_en: "Satisfaction" },
          ],
        },
      },
      {
        id: "programs", type: "programs", enabled: true,
        data: {
          title_ar: "برامجنا التدريبية", title_en: "Our programs",
          subtitle_ar: "اختر المسار المناسب لك وابدأ رحلتك المهنية", subtitle_en: "Choose your path and start your career journey",
        },
      },
      {
        id: "features", type: "features", enabled: true,
        data: {
          title_ar: "لماذا الشروق فيوتشر؟", title_en: "Why El Shorouk Future?",
          subtitle_ar: "نهتم بكل تفاصيل رحلتك التدريبية", subtitle_en: "We care about every detail of your journey",
          items: [
            { icon: "Award", title_ar: "شهادات معتمدة", title_en: "Accredited certificates", text_ar: "شهادات موثقة تساعدك في سوق العمل.", text_en: "Recognized certificates that boost your career." },
            { icon: "Users", title_ar: "مدربون خبراء", title_en: "Expert trainers", text_ar: "نخبة من المدربين ذوي الخبرة العملية.", text_en: "Experienced, hands-on instructors." },
            { icon: "Wallet", title_ar: "تقسيط مريح", title_en: "Flexible installments", text_ar: "ادفع المصروفات على أقساط تناسبك.", text_en: "Pay your fees in convenient installments." },
            { icon: "Briefcase", title_ar: "تأهيل لسوق العمل", title_en: "Career ready", text_ar: "تدريب عملي يؤهلك للوظيفة مباشرة.", text_en: "Practical training that gets you job-ready." },
          ],
        },
      },
      {
        id: "about", type: "about", enabled: true,
        data: {
          title_ar: "من نحن", title_en: "About us",
          text_ar: "مركز الشروق فيوتشر للتدريب مؤسسة تعليمية تهدف إلى تأهيل الشباب علميًا وعمليًا من خلال برامج تدريبية حديثة تواكب احتياجات سوق العمل.",
          text_en: "El Shorouk Future is an educational institution that prepares young people academically and practically through modern programs aligned with job-market needs.",
          image: "",
          items: [
            { text_ar: "قاعات مجهزة بأحدث الوسائل", text_en: "Fully equipped classrooms" },
            { text_ar: "متابعة مستمرة لكل متدرب", text_en: "Continuous follow-up for every trainee" },
            { text_ar: "مواعيد مرنة", text_en: "Flexible schedules" },
          ],
        },
      },
      {
        id: "faq", type: "faq", enabled: true,
        data: {
          title_ar: "أسئلة شائعة", title_en: "FAQ",
          items: [
            { q_ar: "كيف أسجل في برنامج؟", q_en: "How do I enroll?", a_ar: "املأ نموذج التسجيل أو زر المركز وسيتواصل معك فريق شؤون الطلاب.", a_en: "Fill in the application form or visit us and student affairs will contact you." },
            { q_ar: "هل يمكن الدفع بالتقسيط؟", q_en: "Can I pay in installments?", a_ar: "نعم، يمكن سداد مصروفات كل برنامج على أقساط أو دفعة واحدة.", a_en: "Yes, each program can be paid in installments or all at once." },
          ],
        },
      },
      {
        id: "cta", type: "cta", enabled: true,
        data: {
          title_ar: "جاهز تبدأ؟", title_en: "Ready to start?",
          subtitle_ar: "سجّل الآن واحجز مكانك في الدفعة القادمة", subtitle_en: "Apply now and reserve your seat in the next intake",
          button_label_ar: "سجّل الآن", button_label_en: "Apply now", button_link: "/apply",
        },
      },
      { id: "contact", type: "contact", enabled: true, data: { title_ar: "تواصل معنا", title_en: "Contact us", subtitle_ar: "", subtitle_en: "" } },
    ],
  },
  nav: {
    items: [
      { label_ar: "الرئيسية", label_en: "Home", href: "/" },
      { label_ar: "البرامج", label_en: "Programs", href: "/programs" },
      { label_ar: "التسجيل", label_en: "Apply", href: "/apply" },
      { label_ar: "تواصل معنا", label_en: "Contact", href: "/#contact" },
    ],
  },
  translations: { ar: {}, en: {} },
  permissions: DEFAULT_PERMISSIONS,
  finance: {
    staff_email_notifications: false,
    student_email_on_payment: true,
    student_email_on_order: true,
    receipt_note_ar: "يرجى الاحتفاظ بهذا الإيصال.",
    receipt_note_en: "Please keep this receipt.",
  },
};
