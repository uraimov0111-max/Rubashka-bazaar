# Dastlabki audit
Windows, Node 24.19.0, npm 11.17.0. Papkada Git metama’lumotlari yo‘q. Lokal HTML, CSS, JavaScript va uch JPEG dist ichida saqlanadi. server/build.mjs ularni Fetch API worker ichiga joylaydi. localhost.mjs faqat loopback manzilini tinglaydi. Dependency manifest, DB, migration, lint va TypeScript konfiguratsiyasi boshlang‘ich nusxada yo‘q.
GET /api/tryon/health, POST /api/tryon/run va POST /api/tryon/status mavjud. Worker FASHN_API_KEY va TRYON_ACCESS_CODE qabul qiladi. Lokal ishga tushirgich bo‘sh konfiguratsiya beradi. Telegram CLI BOT_TOKEN va MINIAPP_URL talab qiladi. URL HTTPS bo‘lishi kerak. Bot menyusini yozish --apply orqali bajariladi.
Qaror: demoni alohida entry point sifatida saqlash. Umumiy sinov kodi foydalanuvchi identifikatori vazifasini bajarmaydi.
