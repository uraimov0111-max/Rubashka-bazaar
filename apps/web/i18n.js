const translations = {
  uz: {
    home: "Asosiy",
    catalog: "Katalog",
    ai: "RUBASHKA AI",
    cart: "Savat",
    profile: "Profil",
    PENDING: "Tasdiq kutilmoqda", PACKING: "Omborda yig‘ilmoqda", DELIVERING: "Kuryer yetkazmoqda",
    COMPLETED: "Yetkazildi", RETURNED: "Omborga qaytarildi", CANCELLED: "Bekor qilingan", EXPIRED: "Rezerv muddati tugagan",
    EN_ROUTE: "Yo‘lda", FAILED: "Yetkazib berilmadi", HANDED_OVER: "Xaridorga topshirildi",
    UNPAID: "To‘lov qabul qilganda olinadi", COLLECTED: "To‘lov qabul qilindi",
    DELIVERY_NOT_CONFIGURED: "RUBASHKA yetkazish tarifi va ombor manzili hali sozlanmagan.",
    INVALID_DELIVERY_CONFIG: "1 km narxi, minimal haq va ombor manzilini tekshiring.",
    ROUTING_NOT_CONFIGURED: "Yo‘l masofasini hisoblash xizmati hali ulanmagan.",
    ROUTING_UNAVAILABLE: "Yo‘l masofasini hisoblab bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.",
    DELIVERY_NO_ROUTE: "Bu nuqtagacha avtomobil yo‘li topilmadi. Yetkazish nuqtasini tekshiring.",
    LOCATION_UNAVAILABLE: "Joylashuv olinmadi. Brauzer ruxsatini tekshiring yoki koordinatalarni kiriting.",
    WAREHOUSE_UNAVAILABLE: "RUBASHKA omborida bu miqdor mavjud emas. Savatni yangilang.",
    QUOTE_EXPIRED: "Yetkazish hisobi eskirdi. Qayta hisoblang.",
    QUOTE_CHANGED: "Savat yoki narx o‘zgargan. Yakuniy summani qayta hisoblang.",
    ORDER_STATE: "Buyurtmaning joriy holatida bu amal bajarilmaydi.",
    INVALID_COURIER: "Kuryer ismini (100 belgigacha) va +998 bilan boshlanadigan 9 xonali telefon raqamini tekshiring.",
    ORDER_EXPIRED: "Buyurtmani tasdiqlash muddati tugagan.",
    CART_EMPTY: "Savat bo‘sh.", CART_TOO_LARGE: "Bitta buyurtmada 100 tagacha variant bo‘lishi mumkin.",
    AUTH_REQUIRED: "Davom etish uchun profilga kiring.",
    LOGIN_INVALID: "Login yoki parol noto‘g‘ri.",
    ORIGIN: "Bu manzildan so‘rov qabul qilinmadi. Saytni ruxsat etilgan manzilda oching.",
    INVALID_LOGIN: "Loginni tekshiring.",
    INVALID_PASSWORD: "Parolni kiriting.",
    MFA_REQUIRED: "Autentifikator kodini kiriting.",
    UNAVAILABLE: "Bu miqdorda mahsulot mavjud emas.",
    STORE_FORBIDDEN: "Ushbu do‘konga kirish huquqi yo‘q.",
    OTP_INVALID: "Kod noto‘g‘ri yoki muddati tugagan.",
    TOKEN_EXPIRED: "Sessiya muddati tugadi. Qayta kiring.",
    SESSION_EXPIRED: "Sessiya yakunlangan. Qayta kiring.",
    MFA_INVALID: "Autentifikator kodi noto‘g‘ri.",
    MFA_REUSED: "Yangi autentifikator kodini kuting.",
    MFA_UNCONFIGURED: "Administrator autentifikatori hali sozlanmagan.",
    OTP_COOLDOWN: "Yangi kod olishdan oldin bir daqiqa kuting.",
    SMS_PROVIDER_UNAVAILABLE: "SMS xizmati hozircha mavjud emas.",
    OTP_DELIVERY_FAILED: "SMS yuborilmadi. Birozdan keyin qayta urinib ko‘ring.",
    ACCOUNT_BLOCKED: "Hisob bloklangan.",
    SELLER_REQUIRED: "Sotuvchi hisobi talab qilinadi.",
    FORBIDDEN: "Ushbu amal uchun ruxsat yo‘q.",
    CONSTRAINT: "Ma’lumot takrorlangan yoki boshqa yozuv bilan bog‘langan. Qiymatlarni tekshiring.",
    INVALID_PHONE: "Telefon raqamini xalqaro formatda kiriting: +998…",
    PHONE_EXISTS: "Bu raqam bilan kuryer allaqachon ro‘yxatga olingan.",
    INVALID_HOURS: "Ish vaqti noto‘g‘ri. Ochilish va yopilish vaqtini tekshiring.",
    INVALID_COORDINATES: "Koordinatalar noto‘g‘ri.",
    INVALID_NUMBER: "Miqdor yoki narx noto‘g‘ri.",
    PRODUCT_STATE: "Mahsulot holati bu amalni bajarishga ruxsat bermaydi.",
    IMAGE_SIZE: "5 MB gacha surat tanlang.",
    INVALID_IMAGE: "Rasmni o‘qib bo‘lmadi. JPEG, PNG yoki WebP fayl tanlang.",
    IDEMPOTENCY_CONFLICT: "Bu so‘rov oldin boshqa qiymatlar bilan yuborilgan. Sahifani yangilang.",
    RATE_LIMIT: "Juda ko‘p so‘rov yuborildi. Biroz kuting.",
    NETWORK_ERROR: "Aloqa uzildi. Qayta urinib ko‘ring.",
    INTERNAL: "Xizmatda xatolik yuz berdi. Qayta urinib ko‘ring.",
    DRAFT: "Qoralama", SUBMITTED: "Yuborilgan", UNDER_REVIEW: "Ko‘rib chiqilmoqda",
    APPROVED: "Tasdiqlangan", REJECTED: "Rad etilgan", PENDING_REVIEW: "Moderatsiyada",
    PUBLISHED: "Nashr etilgan", ARCHIVED: "Arxivlangan", ACTIVE: "Faol", SUSPENDED: "To‘xtatilgan",
  },
};
export function message(key) {
  if (!key) return "";
  const language = document.documentElement.lang.split("-")[0];
  return translations[language]?.[key] ?? translations.uz[key] ?? key;
}
export function translateNavigation() {
  for (const a of document.querySelectorAll("nav a"))
    a.textContent = message(a.hash.slice(1));
}

export const money=value=>BigInt(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g," ")+" so‘m";
const localTime=new Intl.DateTimeFormat("en-GB",{
  timeZone:"Asia/Tashkent",day:"2-digit",month:"2-digit",year:"numeric",
  hour:"2-digit",minute:"2-digit",hourCycle:"h23"
});
export function date(value,withTime=true){
  const t=Object.fromEntries(localTime.formatToParts(new Date(value)).map(p=>[p.type,p.value]));
  return [t.day,t.month,t.year].join(".")+(withTime?", "+t.hour+":"+t.minute:"");
}
export function orderBadge(el,status){
  const badge=el("span",message(status));
  badge.dataset.orderStatus=status;
  return badge;
}
