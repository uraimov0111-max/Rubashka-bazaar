# Demo versiyaga kirish

Windows’da `ISHGA_TUSHIR.cmd` faylini oching. Server manzili [127.0.0.1:4180](http://127.0.0.1:4180). Ilova qayta ishga tushganda buyurtmalar va ombor qoldig‘i saqlanadi.

## Lokal sinov tartibi

1. Xaridor bilan kirib, katalogdan mahsulotni tanlang. **Virtual kiyib ko‘rish** bo‘limida 2D maneken yoki qurilmadan tanlangan surat ustida kiyimni joylashtiring. Bo‘y, gavda, kiyim kengligi va holatini sozlash mumkin.
2. **RUBASHKA AI** bo‘limida kiyim suratini ranglari bo‘yicha qidiring yoki mahalliy qoidalar asosida maslahat oling. Lokal rejimda OpenAI krediti talab qilinmaydi.
3. **Savat → Buyurtma berish → Demo manzilni tanlash (Andijon)** orqali yetkazish narxini hisoblang va tasdiqlang. Demo masofa ikki nuqta orasidagi masofaning 1,35 baravariga teng. Standart tarif 3 500 so‘m/km.
4. Administrator **Buyurtmalar** bo‘limida yig‘ishni boshlaydi, **Demo kuryer**ni tayinlaydi va jo‘natmani kuryerga topshiradi.
5. Kuryer **Profil → Kuryer kabineti** orqali yetkazish holatini yangilaydi. Admin to‘lovni yoki omborga jismonan qaytishni tasdiqlaydi.
6. Admin **Demo hisob-kitob**da yakunlangan savdoni qayd qiladi. Sotuvchi **Hisob-kitob** va **Hisobotlar**da natijalarni ko‘radi. Demo komissiyasi 0%. Barcha hisob-kitoblar lokal bazada taqlid qilinadi.

Bir nechta rolni bir vaqtda sinash uchun har biriga alohida brauzer oynasi yoki profili ishlating.

`npm run dev` demo login/parol rejimini yoqadi va hisoblarni tayyorlaydi. Kirish: [Profil](http://127.0.0.1:4180/#profile). Login-parol yuborilgach tegishli kabinet ochiladi.

| Rol | Login | Parol | Kabinet |
|---|---|---|---|
| Administrator | `admin` | `Admin123!` | `/admin` |
| Moderator | `moderator` | `Moderator123!` | `/admin` — mahsulot moderatsiyasi |
| Sotuvchi | `seller` | `Seller123!` | `/seller` |
| Xaridor | `customer` | `Customer123!` | `/#profile` |
| Kuryer | `courier` | `Courier123!` | `/courier` |

Demo kirish SMS yoki alohida MFA kodi so‘ramaydi. Hisobdan chiqish: boshqaruv kabinetida **Hisobdan chiqish**, profilda **Chiqish**. Boshqa rolga o‘tish uchun chiqib, shu rolning login-paroli bilan kiring. Sahifani yangilash sessiyani saqlaydi.

## Rollar

- Administrator: arizalar, mahsulotlar moderatsiyasi, do‘konlar, markaziy omborga kirim, yetkazish tarifi/xaritasi, buyurtma/yetkazish/COD boshqaruvi.
- Moderator: mahsulotni tekshirish, rad etish, tasdiqlash va nashr qilish. Ombor, tarif va foydalanuvchi boshqaruvi ochilmaydi.
- Sotuvchi: o‘z do‘koni, mahsulot/variant, surat, sotuvchi ombori va markaziy ombordagi o‘z qoldig‘i, o‘z order guruhlari.
- Xaridor: katalog, sevimlilar, savat, checkout va o‘z buyurtmalari.

Mavjud development/test seed hisoblari va seller do‘koni qayta ishlatiladi; yetishmagan rol uchun alohida demo hisob yaratiladi. Server qayta yoqilganda mavjud hisob, do‘kon, buyurtma yoki sozlamalar tozalanmaydi. Parollar bazada individual salt va scrypt hash sifatida saqlanadi. Provisioning faqat `libos_dev*`/`libos_test*` bazalariga ruxsat beradi.

## Implementatsiya va tekshiruv

- `GET /api/v1/auth/config` joriy kirish rejimini (`demo` yoki `otp`) beradi.
- `POST /api/v1/auth/login {login,password}` oddiy access/refresh sessiya yaratadi; rol serverdagi user_rolesdan olinadi.
- Har akkaunt uchun 10 ta login urinish/minut limiti. Noto‘g‘ri login va parol bir xil xabar qaytaradi.
- `DEMO_AUTH_ENABLED=true` faqat development/testda ishlaydi. Productionda demo endpoint va mavjud demo access/refresh sessiyalar rad etiladi. Oddiy OTP sessiyalari uchun oldingi qoidalar saqlanadi.
- D1: to‘rtta login, salted hash, idempotent provisioning va RBAC.
- D2: xato urinishlar, refresh rotation, logout, bloklangan user va rate limit.
- D3: demo rejimi o‘chirilganda va productionda kirish/sessiya rad etilishi.
- D4: mobil brauzerda parol formasi, Enter bilan kirish, rol kabineti, reload va chiqish.

Oldingi marketplace va markaziy ombor/checkout regressiyalari ham `npm run verify` tarkibida bajariladi.

2026-12-11 tekshiruv: **PASS** — typecheck, lint, build, 19 unit/contract testi, 27 Stage 1 ssenariysi, S1-C01–C07, S2-T01–T08 va D1–D4. To‘liq lokal log `.local/demo-final-verify.log`; to‘rtta rol uchun mobil brauzer dalillari `docs/stage-reports/evidence/demo-*-mobile.png`da.
