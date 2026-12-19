# RUBASHKA
## STAGE 01 — FOUNDATION & MARKETPLACE CORE

### 1. INITIAL AUDIT
Baseline dist HTML/JS/CSS, Node Fetch worker va lokal serverdan iborat. Git repository mavjud emas. docs/audit dagi to‘rtta hujjatda dastlabki holat qayd etilgan.

### 2. ARCHITECTURE DECISIONS
Node modular monolith, strict TypeScript API, PostgreSQL va SQL migrationlar tanlandi. UI brauzer DOM/CSS asosida. React/Vite, NestJS va Prisma qo‘llanmagan. Eski offline demo alohida launcher bilan saqlangan. Qarorlar docs/architecture da. AI worker hozir typed interface va diagramma darajasida. Foydalanuvchi taklifiga ko‘ra GPT/Claude matnli yordamchi uchun server adapterlari qo‘shildi, jonli chaqiriq o‘chiq.

### 3. IMPLEMENTED MODULES
OTP development adapter, JWT access, rotating refresh, refresh replay revocation, live sessions, profile, blocking, role/resource guards, admin MFA, seller applications, store creation, product/variant operations, stock ledger, moderation, catalog, search, favorites, multi-store cart va media adapters mavjud.

### 4. DATABASE SCHEMA
001 foundation 35 jadval yaratadi. 002 search/membership indekslari va MFA maydonlarini qo‘shadi. 003 refresh history jadvalini qo‘shadi. schema_migrations checksum va transaction lock yordamida qayta ishga tushishni boshqaradi. UUID, FK, SKU uniqueness, UZS integer prices, stock checks va generated available_qty qo‘llanadi. Future order/payment/reservation/AI konseptual ERDda.

### 5. MIGRATION RESULTS
Toza vaqtinchalik PostgreSQL test clusterida migration qo‘llash va qayta qo‘llash tekshirildi. Production bazasi ishlatilmadi. PostgreSQL test binary paketi 19 beta, Docker Compose PostgreSQL 18 image bilan yozilgan. Docker runtime tekshiruvi daemon ruxsati sabab ochiq.

### 6. API ENDPOINTS
/api/v1/ ostida auth, profile, sessions, applications, seller, admin, catalog, stores, products, favorites, cart va media yo‘llari mavjud. docs/api/openapi.json va /api/v1/openapi.json operation ro‘yxatini beradi. To‘liq request/response schemas va interaktiv Swagger UI yakunlanishi kerak. Legacy demo /api/tryon/ yo‘llarini saqlaydi.

### 7. CUSTOMER WEB STATUS
Katalog, filtr, server pagination, product detail, mavjud variantlar, store catalog, sevimlilar, savat, profil va AI holati mavjud. Mobil pastki navigation bor. Tarjima lookup boshlang‘ich asos sifatida mavjud, barcha matnlar tarjima katalogiga ko‘chirilmagan.

### 8. SELLER DASHBOARD STATUS
DB statistikasi, mahsulot/variant, surat, size chart, ombor, movement history, kam qoldiq, profil va store sozlamalari mavjud. Logotip/banner, manzil, koordinatalar va ish vaqti qo‘shilgan. Ish vaqti hozir JSON kiritish orqali tahrirlanadi. Buyurtma va hisobot tugmalari Stage 2 holatida o‘chirilgan. Variant suratini API qabul qiladi, kabinetda alohida variant galereyasi boshqaruvi ochiq.

### 9. ADMIN PANEL STATUS
Haqiqiy statistikalar, foydalanuvchi blocking, ariza approval/rejection, store suspension, moderation, kategoriya/brend yaratish, audit, flags va settings mavjud. Admin MFA tekshirildi. Katta ro‘yxatlar uchun kabinet pagination va barcha CRUD tahrirlari ochiq.

### 10. AUTHENTICATION & RBAC
CUSTOMER, SELLER, MODERATOR, SUPER_ADMIN rollari bazada. permissions va role_permissions foundation jadvallari mavjud, amaldagi guard rollar va store membershipga tayanadi. Development OTP productionda yoqilmaydi. SMS production adapteri sozlanmagan. TOTP secretlari muhitdan olinadi. Telegram linking contract tayyor, jonli integratsiya Stage 4 ga tegishli.

### 11. INVENTORY STATUS
Qoldiq SQL update bilan atomik o‘zgaradi, trigger movement yaratadi. CHECK reserved <= on_hand va manfiy qoldiqni bloklaydi. Savat rezerv yaratmaydi. Parallel kamaytirish va reserved invariantlari testga qo‘shilgan.

### 12. SECURITY AUDIT
Parametrli SQL, tenant ownership, content security policy, origin checks, body limits, random media keys, Sharp decoding/re-encoding, per-IP rate limit va mutation audit mavjud. Production secret lifecycle, shared rate limiter, haqiqiy S3 va mustaqil xavfsizlik tekshiruvi ochiq. Batafsil STAGE_01_SECURITY_REPORT.md da.

### 13. AI FEASIBILITY
BLOCKED. Pullik jonli generatsiya amalga oshirilmagan. FASHN rasmiy Face to Model, Model Create, Try-On va privacy hujjatlari o‘rganilgan. docs/ai da manbalar va tekshiruv mezonlari mavjud. Yuzdan tana o‘lchami olinmaydi. FACE_ONLY standart contract sifatida belgilangan.

### 14. UNIT TEST RESULTS
7 unit/adapter contract test development OTP environment gate, delivery va FACE_ONLY defaultni tekshiradi.

### 15. INTEGRATION TEST RESULTS
27 Stage ID uchun haqiqiy HTTP va alohida PostgreSQL bazasi ishlatiladi. Testlar seedda 100 mahsulot va 300 variant yaratadi, ssenariy davomida yana bittadan qo‘shiladi. Yakuniy natijalar STAGE_01_TEST_RESULTS.md da.

### 16. E2E TEST RESULTS
Playwright Edge headless 390×844 viewportda customer detail, AI holati, profil, seller inventory va admin dashboard oqimlarini tekshiradi. Barcha kabinet formalarini to‘ldirish qamrovi hali to‘liq emas.

### 17. PERFORMANCE RESULTS
32 so‘rov, parallelizm 4, 101 product/301 variant bilan localhost o‘lchovi. Oxirgi tekshiruv raqamlari STAGE_01_TEST_RESULTS.md da. Production yoki internet kechikishi haqida natija chiqarilmagan.

### 18. BUILD / LINT / TYPECHECK
npm run build API va provider contractlarni JSga kompilyatsiya qiladi, UI va eski worker assetsni yig‘adi. npm run lint va npm run typecheck amalda bajariladi. Testlar yig‘ilgan API bilan ham bajariladi.

### 19. CHANGED FILES
Yangi apps/api, apps/web, packages/shared-types, database, scripts, tests va docs modullari. package.json, package-lock.json, tsconfig*, eslint.config.mjs, .env.example, .gitignore, .dockerignore, Dockerfile, docker-compose.yml va README qo‘shilgan. dist/server/index.js builddan qayta yaratilgan. Aniq fayllar ro‘yxati CHANGED_FILES.md da.

### 20. KNOWN ISSUES
Production SMS va S3 real sinovi, interaktiv Swagger UI, to‘liq OpenAPI schemas, kabinet ro‘yxatlarini pagination qilish, variant image UI, barcha i18n matnlarini ko‘chirish, ombor mutatsiyalari uchun idempotency API va to‘liq E2E/security audit ochiq. outbox/idempotency jadvali foundation sifatida mavjud. Production readiness tasdiqlanmagan.

### 21. BLOCKERS
AI uchun tasdiqlangan provider credential, xarajat limiti, processing ruxsati va litsenziyali/sintetik test tasvirlari zarur. Docker daemoniga ruxsat yo‘q. S3 uchun test bucket konfiguratsiyasi mavjud emas.

### 22. GIT COMMIT
Boshlang‘ich papkada .git mavjud emas. Commit va HEAD identifikatori mavjud emas.

### 23. LOCAL STARTUP INSTRUCTIONS
npm ci va npm run dev. Launcher dedicated libos_dev bazasini yaratadi, migration va dev seedni qo‘llaydi. Maxfiy qiymatlar .local/dev.json ichida tasodifiy yaratiladi. Tashqi PostgreSQL uchun README va .env.example bo‘yicha migrate va seed buyruqlari mavjud.

### 24. APPLICATION URLS
http://127.0.0.1:4180 — marketplace, /seller — sotuvchi, /admin — administrator. /api/v1/health — DB health. Legacy demo npm start orqali http://127.0.0.1:4173.

### 25. STAGE 02 READINESS
HOLD. Stage 1 acceptance gate ochiq. Order, payment va haqiqiy reservation engine implementatsiyasi boshlanmagan.

FINAL STATUS — BLOCKED
