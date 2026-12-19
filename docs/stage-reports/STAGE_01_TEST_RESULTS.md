# Testlar

| ID | Tekshiruv | Natija |
|---|---|---|
| S1-T01 | Ro‘yxatdan o‘tish | PASS |
| S1-T02 | OTP autentifikatsiyasi | PASS |
| S1-T03 | Refresh rotation | PASS |
| S1-T04 | RBAC | PASS |
| S1-T05 | Cross-store himoyasi | PASS |
| S1-T06 | Seller arizasi | PASS |
| S1-T07 | Admin tasdig‘i | PASS |
| S1-T08 | Do‘kon yaratish | PASS |
| S1-T09 | Mahsulot yaratish | PASS |
| S1-T10 | Variant yaratish | PASS |
| S1-T11 | SKU yagonaligi | PASS |
| S1-T12 | Ombor tuzatish | PASS |
| S1-T13 | Manfiy qoldiqni rad etish | PASS |
| S1-T14 | Moderatsiya | PASS |
| S1-T15 | Public filter | PASS |
| S1-T16 | Qidiruv | PASS |
| S1-T17 | Sevimlilar | PASS |
| S1-T18 | Savat | PASS |
| S1-T19 | Ko‘p do‘konli savat | PASS |
| S1-T20 | Savat summasi | PASS |
| S1-T21 | Ruxsatsiz API | PASS |
| S1-T22 | Fayl yuklash | PASS |
| S1-T23 | Mobil interfeys | PASS |
| S1-T24 | Toza migration | PASS |
| S1-T25 | Production build | PASS |
| S1-T26 | Admin MFA | PASS |
| S1-T27 | Do‘konni to‘xtatish | PASS |
| S1-T28 | Arxivlash | PASS |
| S1-T29 | Legacy regressiyasi | PASS |
| S1-T30 | AI feasibility | BLOCKED |

S1-T25 — npm run build; S1-T29 — node integration/smoke.cjs. Boshqa 27 ssenariy — TEST_BUILD=1 va TEST_BROWSER=1 bilan npm test. 7 ta unit va provider transport contract testi qo‘shimcha. Har bir run alohida PostgreSQL cluster va libos_test bazasida bajariladi. Browser: Edge headless, viewport 390×844. Performance o‘lchovi 101 mahsulot, 301 variant, 32 so‘rov, parallelizm 4 uchun. Store profil va refresh replay qo‘shilgan to‘liq browser run: health P95 121.95 ms, catalog?q=andijon P95 67.77 ms. Internet va production yuklamasi o‘lchanmagan.

Dastlabki xatolar: PostgreSQL paketi to‘liq o‘rnatilmasidan ishga tushirilganda initdb sample fayli topilmadi; o‘rnatish tugagach migration o‘tdi. Savat yozuvida parametr turini aniqlash 500 berdi, ::integer bilan tuzatildi. TypeScript strict buildda request URL ixtiyoriy edi; tip tekshiruvi tuzatildi. Docker Compose manifest tekshiruvi mavjud bo‘lmagan .env bilan yiqildi; env_file parametrlandi. Docker engine ruxsati sabab container runtime testi ochiq.

Yangi tekshiruvlar store artwork, hours JSON validation, koordinatalar va begona locationga yozishni rad etadi. Ikki parallel stock kamaytirishdan bittasi 200, ikkinchisi 409 qaytardi. reserved > on_hand PostgreSQL CHECK bilan rad etildi. Cart narx o‘zgarishini ko‘rsatdi va reserved_qty o‘zgarmadi. Refresh replay keyingi access va refreshni bekor qildi.

GPT va Claude adapterlarining HTTP contract testlari simulyatsiyalangan response bilan bajariladi. Tashqi pullik so‘rov bajarilmadi. Jonli yordamchi va tasvir generatsiyasi S1-T30 PASS mezonini bajarmaydi.
