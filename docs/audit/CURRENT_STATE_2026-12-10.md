# RUBASHKA — amaldagi holat tekshiruvi

Tekshiruv sanasi: 2026-12-10 — 2026-12-11 (Asia/Tashkent). Manba: ushbu lokal loyiha, ishlayotgan HTTP server, alohida test PostgreSQL bazasi va Edge headless brauzeri.

## Xulosa

Loyiha Stage 1 — Foundation & Marketplace Core bosqichida. Marketplace yadrosi lokal muhitda ishlaydi. Stage 1 umumiy acceptance gate hali ochiq; Stage 2 buyurtma, to‘lov va rezervatsiya implementatsiyasi boshlanmagan. Productionga tayyor deb baholanmaydi.

## Ishga tushirish

`npm run dev` bajarildi va server ishlayotgan holatda qoldirildi.

| Manzil | Vazifasi | Tekshiruv |
|---|---|---|
| http://127.0.0.1:4180 | Yangi marketplace | HTTP 200, brauzerda katalog ochildi |
| http://127.0.0.1:4180/seller | Sotuvchi kabineti | HTTP 200; avtorizatsiya talab qilinadi |
| http://127.0.0.1:4180/admin | Administrator kabineti | HTTP 200; rol va MFA talab qilinadi |
| http://127.0.0.1:4180/api/v1/health | PostgreSQL bilan health | HTTP 200, ready=true |
| http://127.0.0.1:4180/api/v1/openapi.json | API tavsifi | HTTP 200 |

`npm start` boshqa launcher: 4173-portdagi legacy demo. Ushbu ish davomida yangi marketplace ishga tushirildi. Development bazasi loopback 15468-portda. Parollar va kalitlar hisobotga kiritilmadi.

## Texnologiyalar va ma’lumotlar

- Node.js v24.19.0, npm 11.17.0.
- Backend: TypeScript modular monolith, Node HTTP, pg va SQL migrationlar.
- Frontend: brauzer JavaScript modullari, DOM va CSS. React/Vite asosidagi loyiha emas.
- Media: lokal adapter va S3-compatible adapter; Sharp orqali rasmni tekshirish va WebPga o‘girish.
- Lokal dev bazasidagi o‘qish natijasi: 10 foydalanuvchi, 3 do‘kon, 100 mahsulot, 39 ta public mahsulot, 300 variant, 3 migration.
- `orders`, `order_items`, `payments`, `reservations`, `inventory_reservations` jadvallari dev bazasida topilmadi.
- `.git` mavjud emas; commit tarixi va diff bilan oldingi ishlarni tasdiqlash imkoni yo‘q.

## Mavjud funksiyalar

| Qism | Amaldagi holat |
|---|---|
| Auth | Development OTP, access token, refresh rotation/replay himoyasi, sessiyalar, logout |
| Rollar | CUSTOMER, SELLER, MODERATOR, SUPER_ADMIN; do‘kon bo‘yicha ownership; admin MFA |
| Marketplace | Katalog, qidiruv, filtr, pagination, mahsulot tafsiloti, do‘kon sahifasi |
| Xaridor | Sevimlilar, ko‘p do‘konli savat, server hisoblaydigan narx va jami |
| Sotuvchi | Ariza, mahsulot/variant, surat, size chart, ombor, qoldiq harakatlari, do‘kon sozlamalari |
| Admin | Arizalarni ko‘rish, tasdiqlash, moderatsiya, bloklash, sozlamalar va audit |
| AI | Matnli provider adapterlari va contract testlari; marketplace UI’da avatar/try-on ulanmagan |
| Commerce | Checkout, buyurtma hayot sikli, payment va rezervatsiya mavjud emas |

## Bugungi tekshiruv natijalari

| Tekshiruv | Natija |
|---|---|
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS; API va web assets yig‘ildi |
| `TEST_BUILD=1 TEST_BROWSER=1 npm test` | PASS; Windowsda env qiymatlari PowerShell orqali berildi |
| Unit/provider contract | 9 ta test, 0 xato |
| Legacy smoke | PASS; provider qismi mock bilan |
| Stage 1 | 27 ssenariy PASS, alohida yangi PostgreSQL clusterida |
| Mobil E2E | 390×844; customer detail, AI holati, profil, seller ombor, admin dashboard |
| Qo‘shimcha desktop/mobil | 1440×1000 va 390×844; gorizontal overflow yo‘q, pageerror yo‘q |
| `npm run ai:check` | Provider/key/model/live flag mavjud; tashqi so‘rov yuborilmadi |

27 ssenariy barcha 30 Stage ID bajarildi degani emas. Build va legacy smoke alohida tekshirildi. S1-T30 jonli avatar/try-on sifat talabi ushbu auditda bajarilmadi.

Mahalliy test o‘lchovi: 101 mahsulot va 301 variant, har endpoint uchun 32 so‘rov, parallelizm 4. Health P95: 185.70 ms. `catalog?q=andijon` P95: 296.38 ms. Bu production benchmark emas; parallel ishlayotgan lokal jarayonlar natijaga ta’sir qilishi mumkin.

Vizual dalillar: [desktop](../stage-reports/evidence/current-desktop.png), [mobil](../stage-reports/evidence/current-mobile.png). Qo‘shimcha auditning mashina o‘qiydigan natijasi lokal `.local/current-audit.json` faylida; u versiyalashdan tashqarida.

## Aniqlangan muammolar

### Tasdiqlangan: saralash tanlovi URL bilan to‘qnashadi

`apps/web/app.js` ichidagi `products()` avval select qiymatidan `sort` oladi, keyin hash parametrlarini ustidan yozadi.

Qaytarish: `/#catalog?sort=cheap` manzilini ochib, selectdan `expensive` tanlash. Brauzerda select `expensive`, ammo oxirgi API so‘rovi `/api/v1/catalog?q=&sort=cheap` bo‘ldi. Xuddi shu parametr bir nechta holat manbasida saqlanishi qidiruv va sahifalashni ham regressiya tekshiruvidan o‘tkazishni talab qiladi.

### Koddan tasdiqlangan ochiq ishlar

- Seller/admin ro‘yxatlarida to‘liq pagination yo‘q; admin querylar `LIMIT 100` bilan cheklanadi.
- Frontend API yordamchisi `meta`ni qaytarmaydi; katalogning keyingi sahifa tugmasi `items.length === 24` bilan aniqlanadi.
- Ish vaqti JSON shaklida tahrirlanadi; variantlar galereyasini boshqarish interfeysi to‘liq emas.
- OpenAPI yo‘llari bor, lekin to‘liq request/response schema va interaktiv hujjat ochiq.
- Rate limiter bitta jarayon xotirasida. Outbox va idempotency jadvallari mavjud, ishlaydigan worker va mutatsiya protokoli hali kerak.
- Frontend token yangilashida parallel refreshni bitta so‘rovga birlashtiradigan mexanizm ko‘rinmadi. Bu potensial sessiya regressiyasi; ushbu auditda muddati tugagan token bilan alohida qaytarilmadi.
- Rasm saqlash DB tranzaksiyasidan tashqarida; muvaffaqiyatsiz DB yozuvidan keyingi orphan media cleanup rejalashtirilishi kerak.

### Tashqi bog‘liqliklar va chegaralar

- Production OTP adapteri ulanmagan; mavjud adapter productionda ishlashni rad etadi.
- S3 haqiqiy bucket testi, Docker runtime, backup/restore, internet yuklamasi va mustaqil xavfsizlik auditi bu tekshiruvda bajarilmadi.
- AI konfiguratsiyasi mavjudligi javob generatsiyasini tasdiqlamaydi. `docs/ai/LIVE_CONNECTION.md`dagi 2026-12-06 tekshiruvda `insufficient_quota` qayd etilgan. Bugungi balans holati tekshirilmadi.
- Mavjud E2E barcha seller/admin formalarini to‘ldirishni qamramaydi.

Keyingi ishlar: [ustuvor reja](../../NEXT_STEPS.md). Oldingi stage hisobotlari tarixiy dalil sifatida saqlandi.
