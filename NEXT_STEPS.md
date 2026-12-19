# RUBASHKA — keyingi qadamlar rejasi

## Lokal foydalanish

Joriy maqsad — beshta hisob bilan internetsiz demo. [Kirish va sinov ketma-ketligi](docs/DEMO_ACCESS.md). Lokal rejimda yetkazish narxi taxminiy, to‘lov qaydlari sinov uchun, kiyim maslahati qoidalar asosida, kiyib ko‘rish esa 2D ko‘rinishda ishlaydi. Quyidagi tashqi integratsiyalar kelgusidagi jonli xizmatlar uchun rejalashtirilgan.

## 2026-12-16 — joriy holat va navbatdagi ishlar

| Bosqich | Lokal natija | Yakunlash uchun |
|---|---|---|
| Stage 1 | Marketplace va demo kirish ishlaydi | Jonli SMS, S3 va S1-T30 vizual sinovi |
| Stage 2A–2B | Checkout, COD, jismoniy qayta qabul, kuryer kabineti va vaqt belgili yetkazish tarixi | Ombor joyini saqlash va haqiqiy jo‘natma bilan sinov |
| Stage 3 | Sotuvchi savdo summasi, oylar va SKU kesimidagi hisobot | Komissiya, to‘lov davri va pul o‘tkazish qoidalari |
| RUBASHKA AI | Matnli maslahatchi, rozilik, foydalanuvchi limiti va surat ranglari asosida qidirish | Jonli javob, kiyim turini tanish, avatar va virtual kiyib ko‘rish sifati |
| Release | Izolyatsiyalangan PostgreSQL nusxasidan tiklash sinovi | Staging, TLS, monitoring va haqiqiy infratuzilmada tiklash |

[Kuryer va savdo bo‘yicha tekshiruvlar](docs/stage-reports/STAGE_02_READINESS.md) · [Demo hisoblar](docs/DEMO_ACCESS.md)

## Stage 2B va Stage 3 qabul mezonlari

1. **Kuryerlar va tayinlash.** Admin kuryer qo‘shadi, ism yoki telefon bo‘yicha qidiradi, yig‘ilayotgan buyurtmaga biriktiradi va zarur bo‘lsa almashtiradi. Takroriy tayinlash tarixni ko‘paytirmaydi. Jo‘natilgandan keyin almashtirish yopiladi.
2. **Kuryer kabineti.** Kuryer yozuvini tasdiqlangan hisobga bog‘lash, faqat biriktirilgan faol buyurtmalarni ko‘rsatish va topshirish vaqtini qayd etish. Boshqa kuryer buyurtmasiga kirish va eski tayinlov orqali kirish rad etilishi kerak.
3. **Yetkazish holatlari.** Xaridorga vaqt belgili jarayonni ko‘rsatish, muvaffaqiyatsiz urinish sababini saqlash va omborga qaytguncha rezervni ushlash. Kuryerning xabari o‘z-o‘zidan COD undirilganini tasdiqlamaydi.
4. **Hisob-kitob.** Sotuvchi kesimida yakunlangan buyurtmalar summasini tekshirish, qaytarilganlarni ajratish, komissiya va pul o‘tkazish qoidalarini kelishish. Bir buyurtma ikki marta hisobga olinmasligi kerak.

Haqiqiy ombor manzili bilan kirim, jo‘natish, COD va qayta qabul sinovi operatsion tekshiruv bo‘lib qoladi. [Joriy natijalar](docs/stage-reports/STAGE_02_READINESS.md).

## Oldingi reja va bog‘liqliklar

Tuzilgan sana: 2026-12-11. Eng yangi holat: [markaziy ombor va COD hisoboti](docs/stage-reports/FULFILLMENT_2026-12-11.md). Oldingi [davom ettirish hisoboti](docs/stage-reports/PROGRESS_2026-12-11.md) va [audit](docs/audit/CURRENT_STATE_2026-12-10.md) tarixiy nuqtalarni saqlaydi.

Hozirgi nuqta: marketplace yadrosi, markaziy omborga asoslangan COD checkout va yetkazilmagan buyurtmani omborga jismonan qayta qabul qilish oqimi lokal implementatsiya qilingan. Stage 1 umumiy acceptance hali to‘liq yopilmagan. Foydalanuvchi tanlagan model: mahsulot jismonan RUBASHKA omboriga keladi, RUBASHKA yetkazadi, xaridor qabul qilganda to‘laydi. Yetkazish haqi yagona ombordan manzilgacha avtomobil yo‘li kilometrlariga qarab hisoblanadi. Sotuvchi yetkazish narxini belgilamaydi.

Tarif foydalanuvchi tomonidan **3 500 so‘m/km** qilib belgilandi, boshlang‘ich minimum **0**. Admin ombor nuqtasini xaritada tanlashi, xaridor yetkazish nuqtasini xaritada belgilashi qo‘shildi. Local routing xizmati ulandi va sintetik koordinatalarda tekshirildi. Keyingi amaliy nuqta — adminning haqiqiy ombor manzilini/nuqtasini saqlashi hamda fizik kirim/yetkazish sinovi. Qoldiq admin kirimidan yoki yetkazilmagan mahsulotni qayta qabul qilish tasdiqlangandan keyin sotuvga ochiladi. Kuryer assignment/tracking, to‘langan buyurtmalarni qaytarish, seller settlement va bir nechta markaziy ombor keyingi bosqichda.

Demo uchun profil kirishi login/parolga o‘tkazildi: administrator, moderator, sotuvchi va xaridor uchun alohida hisoblar va rolga mos kabinet ochilishi mavjud. [Login-parollar va demo contracti](docs/DEMO_ACCESS.md). Productionda demo autentifikatsiya ishlamaydi.

2026-12-11 yangilanishi: katalog URL/sort holati, parallel refresh, ombor idempotency, kabinet pagination, variant galereyasi, ish vaqti formasi va to‘liq seller brauzer oqimi kodda mavjud va lokal tekshirildi. `npm run verify` typecheck, lint, build, 15 unit/contract testi, legacy smoke, 27 Stage 1 ssenariysi va S1-C01–C07 qo‘shimcha tekshiruvlaridan o‘tdi. `npm run dev`dagi TypeScript sintaksis xatosi va brauzer testining saqlash tugashini kutish xatosi tuzatildi. Ushbu natijalar jonli SMS, S3 yoki AI acceptance o‘rnini bosmaydi.

## 1. P0 — mavjud yadroni barqarorlashtirish

| Ish | Qamrov | Tugallanish mezoni |
|---|---|---|
| Versiyalash | Git repository, maxfiy fayllarni istisno qilish, dastlabki baseline commit | Kod va reja tarixda; `.local`, `.env` va credentiallar commitda yo‘q |
| Katalog holati | `apps/web/app.js`: URL, qidiruv, filtr, sort va page uchun yagona holat | `sort=cheap`dan expensivega o‘tish serverda ham ishlaydi; filtr o‘zgarsa page=1; back/forward holatni tiklaydi |
| Sessiya | Parallel refreshni bir so‘rovga birlashtirish; xato tugasa aniq login holati | Bir nechta 401 bitta rotation qiladi; tokenlar chalkashmaydi; haqiqiy replay himoyasi saqlanadi |
| Mutatsiya takrorlari | Ombor va keyin checkout uchun idempotency contract, request digest, saqlangan natija | Bir kalitli qayta so‘rov qoldiqni ikkinchi marta o‘zgartirmaydi; boshqa payloadga 409 |
| Takrorlanuvchi tekshiruv | typecheck/lint/build/test buyruqlarini CI uchun tayyorlash | Toza checkoutdan build va ajratilgan DB testlari qaytariladi; PostgreSQL 18 muhiti ham tekshiriladi |

Birinchi katalog regressiyasi yopildi. P0dan qolgan ish: dastlabki Git commit (repository ochilgan, commit yo‘q, muallif sozlanmagan) va CI/toza checkout/PostgreSQL 18 tekshiruvi. Yuqoridagi jadval dastlabki qamrovni saqlaydi; joriy bajarilish dalillari davom ettirish hisobotida.

## 2. P1 — Stage 1 kabinetlari va integratsiyalarni yakunlash

Quyidagi 1–4-bandlarning asosiy lokal implementatsiyasi va seller E2E bajarilgan. OpenAPI schemas va `/docs` ko‘rish sahifasi, SMS webhook adapteri, media rollback/orphan cleanup va DB orqali umumiy rate limiter ham mavjud. To‘liq schema aniqligi, chekka UX holatlari va haqiqiy SMS/S3 staging tekshiruvi alohida ochiq qoladi.

1. Seller/admin ro‘yxatlariga deterministik saralash, pagination va kerakli filtrlarni qo‘shish. API `meta`si frontendga yetib borishi kerak. 100 dan ortiq yozuv bilan oxirgi sahifagacha foydalanish tekshiriladi.
2. Variantga mos suratlarni tanlash va boshqarish, ish vaqtini oddiy forma bilan kiritish, profil tahriri, empty/loading/error holatlari va zarur tarjimalarni yakunlash.
3. Seller oqimini brauzer orqali to‘liq tekshirish: kirish → ariza → admin tasdig‘i → mahsulot → variant → surat → qoldiq → moderatsiya → public katalog.
4. OpenAPI request/response, validation va xato formatlarini amaldagi kodga moslashtirish.
5. Production SMS adapterini ulash; cooldown, noto‘g‘ri kod, provayder xatosi va limitlarni tekshirish. Yetkazish uchun retry/outbox mexanizmini DB tranzaksiyasi bilan muvofiqlashtirish.
6. S3-compatible staging storage bilan upload/read/private access tekshiruvi; media volume yoki bucket persistence, orphan cleanup va lifecycle qoidalarini yakunlash.

Gate: asosiy kabinet ssenariylari brauzerdan bajariladi, production OTP va storage ishlashi dalil bilan ko‘rsatiladi. Stage 1 umumiy AI talabi hali bajarilmagan bo‘lsa, tarixiy acceptance statusini PASSga o‘zgartirmaslik kerak.

## 3. P1 — Stage 2A: buyurtma va qoldiqni rezerv qilish

2026-12-11 holati: ushbu bo‘limdagi order/rezerv/checkout asosi va customer/admin UI bajarildi. Amaldagi contract [FULFILLMENT_AND_DELIVERY.md](docs/architecture/FULFILLMENT_AND_DELIVERY.md)da. Multi-store buyurtma yagona markaziy jo‘natma sifatida yuritiladi; sotuvchi faqat o‘z order qismini ko‘radi, yig‘ish/yetkazish/CODni RUBASHKA admini boshqaradi. Quyidagi matn dastlabki reja; joriy contract bilan farq bo‘lsa amaldagi fulfillment hujjati ustun.

Bu bosqichga kirish: P0 yopilgan; order contract va holatlar kelishilgan. Agar Stage 1ning AIga bog‘liq umumiy gate’i ochiq qolsa, commerce qismini alohida milestone sifatida yuritish taklif etiladi; bu hozirgi acceptance talabini avtomatik o‘zgartirmaydi.

### Ma’lumotlar bazasi va backend

- Yangi migration: `orders`, do‘kon bo‘yicha order guruhlari, `order_items`, rezervatsiyalar, status tarixi va yetkazish manzili snapshoti. Aniq jadval nomlari schema loyihalashda belgilanadi.
- Xarid vaqtida narx, mahsulot nomi, SKU va variantni snapshot qilish. Pul qiymatlarini UZS butun sonlarda saqlash.
- Checkoutda savatni serverdan qayta hisoblash; mahsulot/do‘kon holati va mavjud qoldiqni qayta tekshirish.
- Inventarni deterministik tartibda lock qilish yoki atomik conditional update bilan band qilish; ko‘p ombor uchun allocation qoidasini belgilash.
- Bitta tranzaksiyada order + rezerv + event yaratish. Savatga qo‘shishning o‘zi rezerv yaratmaydi.
- Rezerv muddati, bekor qilish, tasdiqlash va yakuniy sotuvda qoldiqni kamaytirish qoidalarini aniqlash. Worker qayta ishga tushsa ham bir amal ikki marta bajarilmasligi kerak.
- Xaridor faqat o‘z orderini, sotuvchi faqat o‘z do‘kon qismidagi buyurtmani ko‘radi.

Taklif etiladigan API: `POST /checkout`, `GET /orders`, `GET /orders/:id`, orderni bekor qilish va seller order holatini o‘zgartirish endpointlari. Yakuniy yo‘llar OpenAPI bilan birga belgilanadi.

### Frontend

Savat → manzil/aloqa → yetkazish va yakuniy summa → tasdiqlash → order natijasi → buyurtmalar tarixi. Seller kabinetida ro‘yxat, detal va ruxsat etilgan status amallari. Narx o‘zgarishi va yetarli bo‘lmagan qoldiq foydalanuvchiga tushunarli ko‘rsatiladi.

Gate:

- Oxirgi bitta mahsulot uchun ikki parallel checkoutdan faqat bittasi muvaffaqiyatli.
- Takror yuborilgan checkout bitta order yaratadi.
- Bekor qilish yoki timeout rezervni bir marta bo‘shatadi.
- Jarayon o‘rtasidagi xato yarim buyurtma qoldirmaydi.
- Begona xaridor/sotuvchi orderiga kirish rad etiladi.
- Xaridor va sotuvchi oqimi haqiqiy brauzerda to‘liq o‘tadi.

## 4. P1 — Stage 2B: to‘lov va yetkazish

Boshlang‘ich to‘lov usuli foydalanuvchi tomonidan tanlandi: COD — mahsulotni qabul qilganda to‘lov. Admin `COMPLETED`ga o‘tkazganda `COLLECTED` qayd qilinadi. Yetkazilmagan jo‘natma omborga jismonan qaytganda admin izoh bilan `RETURNED`ni tasdiqlaydi, rezerv bo‘shatiladi va to‘lov `UNPAID` qoladi. Onlayn provider/webhook/refund hali ulanmagan. Km asosidagi routing adapteri va tarif sozlamalari mavjud, haqiqiy operatsion qiymatlar ochiq. [Stage 2 tayyorgarlik holati](docs/stage-reports/STAGE_02_READINESS.md).

Avval buyurtma hayot siklini test to‘lov adapteri yoki biznes tanlagan boshlang‘ich to‘lov usuli bilan yakunlash. So‘ng tanlangan provayderning sandbox integratsiyasini ulash.

- Payment attempt va provider transaction IDlar; order/payment statuslarini ajratish.
- Webhook autentifikatsiyasi, summa va valyuta tekshiruvi, takroriy/tartibsiz callbacklarni xavfsiz qayta ishlash.
- Faqat server tekshirgan natija orderni paid holatiga o‘tkazadi.
- Muddati o‘tgan rezervdan keyingi muvaffaqiyatli payment uchun aniq reconciliation/refund oqimi.
- Yetkazish hududi, tarif, manzil va tracking/status contractlari.

Gate: sandbox muvaffaqiyat, rad etish, timeout, duplicate webhook, refund va reconciliation testlari o‘tadi. Provayder tanlovi va merchant access ushbu ishning tashqi bog‘liqligidir.

## 5. P2 — AI yo‘nalishini alohida davom ettirish

Matnli yordamchi va virtual try-on ikki alohida imkoniyat sifatida yuritiladi.

- Matnli yordamchi: provayder krediti va kirishini tekshirish, serverdagi foydalanuvchi kvotasi, timeout, xarajat chegarasi va kerakli UI.
- Avatar/try-on: litsenziyali yoki sintetik test rasmlari, rozilik, private storage, o‘chirish muddati va asinxron job holatlari.
- Vizual qabul mezonlari: yuz o‘xshashligi, kiyim detali, sifat, kechikish va bir natija xarajati. Selfiedan tana o‘lchamini taxmin qilishga tayanmaslik.
- Surat orqali qidiruv: alohida embedding/index pipeline va tegishli mahsulot topilish mezoni.

Gate: haqiqiy provider bilan natija olinadi, o‘lchangan sifat va xarajat hujjatlashtiriladi. Mock test yoki kalit mavjudligi jonli funksiyaning PASS natijasi hisoblanmaydi.

## 6. P1 release gate — productionga chiqarish

Real trafikdan oldin bajariladi: Docker staging, TLS va reverse proxy sozlamalari, production secretlar, ishlaydigan SMS/S3, ko‘p instansiyaga mos rate limiter, structured error loglar, monitoring va alertlar. DB backupdan restore amalda tekshiriladi. Deploy/rollback hamda migration runbook yoziladi. Checkout va to‘lov kiritilgach yuklama va xavfsizlik tekshiruvlari shu oqimlarga ham qo‘llanadi.

## Dastlabki ijro tartibi

Keyingi ijro nuqtasi: operatsion tarif/ombor/routing konfiguratsiyasi → real kirim, yetkazish va qayta qabul sinovi → kuryer/settlement. Git baseline/CI va tashqi integratsiya dalillari ham ochiq. Order/rezerv/checkout asosi, CODni qayd qilish va to‘lanmagan buyurtmani omborga qayta qabul qilish bajarilgan; onlayn payment implementatsiya qilinmagan.

1. Git baseline → katalog regressiyasi → refresh va ombor idempotency.
2. Kabinet pagination/UX → to‘liq E2E → SMS/S3 staging tekshiruvi.
3. Order schema va holatlar → rezervatsiya → checkout API → customer/seller UI.
4. To‘lov sandboxi → yetkazish → production release tekshiruvlari.
5. AI bo‘yicha alohida tajribalar va integratsiya; tashqi kredit va test materiallariga bog‘liq ishlarni ochiq belgilash.

Muddatlarni tasklar maydalanib, biznesning to‘lov/yetkazish qoidalari aniqlangandan keyin baholash kerak. Ushbu hujjat reja; sanab o‘tilgan yangi funksiyalar bajarildi deb hisoblanmaydi.
