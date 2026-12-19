# Markaziy ombor, buyurtma va COD — 2026-12-11

## Natija

Foydalanuvchi tanlagan model asosida dastlabki fulfillment oqimi qo‘shildi: seller mahsuloti jismonan RUBASHKA omboriga keladi → admin kirim qiladi → xaridor manzil uchun hisob oladi → buyurtma va rezerv yaratiladi → RUBASHKA yig‘adi/kuryerga topshiradi → qabul qilganda to‘lov qayd etiladi.

Yetkazish narxi sotuvchi tomonidan belgilanmaydi. Foydalanuvchi tarifi **3 500 UZS/km**, boshlang‘ich minimum **0 UZS** qilib saqlandi. Admin yagona ombor nuqtasini interaktiv xaritada tanlaydi. Xaridor ham yetkazish nuqtasini xaritada belgilaydi. OSRM-compatible adapter avtomobil yo‘li masofasini beradi; markaziy jo‘natmaga bitta yetkazish haqi qo‘shiladi. Bir nechta seller mahsulotlari bitta order ichida seller guruhlariga ajratiladi. [Amaldagi contract](../architecture/FULFILLMENT_AND_DELIVERY.md).

## O‘zgarishlar

- Migration 005: markaziy stock/harakatlar, delivery quote, orders, seller order guruhlari, item snapshotlari, rezerv va holat tarixi. Mavjud seller inventorydan avtomatik ko‘chirish qilinmadi.
- Migration 006: 3 500 UZS/km boshlang‘ich tarif; ombor nuqtasi admin tanlashi uchun bo‘sh qoldirilgan. Leaflet lokal dependency sifatida qo‘shildi, xarita markerlari va tile attributioni mavjud.
- `commerce.ts`: MFA bilan kirim/tarif/fulfillment, customer checkout/detail/history/cancel, sellerga faqat o‘z buyurtma qismi, expiry sweeper.
- `delivery.ts`: koordinata va tarif validation, yo‘l masofasi adapteri, integer UZS hisob, timeout/xatoda checkoutni to‘xtatish.
- Katalog/product/cart mavjudligi markaziy qoldiqqa o‘tkazildi; sotuvchi qoldig‘i alohida qoldi.
- Customer: manzil/joylashuv, delivery quote, yakuniy summa, tasdiq, buyurtmalar tarixi va bekor qilish.
- Admin: fizik kirim formasi, markaziy stock, yetkazish tarifi/ombor nuqtasi, order yig‘ish/kuryer/COD statuslari. Seller: markazdagi o‘z qoldig‘i va o‘z order guruhlari.
- OpenAPI va `/docs` yangi contractlar bilan yangilandi. Development launcher `.local/dev.env`ni ham o‘qiydi.
- Paginationdagi `items` nomli JSON ustuni row alias bilan to‘qnashishi tuzatildi; order narxlari nested JSONda ham satr sifatida beriladi. Katalog narxi ham integer aniqligini yo‘qotmasdan qaytadi.

## Tekshiruv

Manba TypeScript bilan ajratilgan test PostgreSQL clusterida 27 Stage 1 ssenariysi, qo‘shimcha S1-C01–C07 va commerce oqimlari bajarildi. Testlar mavjud dev bazasini tozalamaydi. Delivery contract testlari sintetik routing serverini ishlatadi.

| ID | Tekshiruv |
|---|---|
| S2-T01 | Multi-store orderga bitta delivery fee, server totals, COD, parallel same-key replay va ownership |
| S2-T02 | Narx snapshoti o‘zgarmaydi, takroriy cancel rezervni bir marta bo‘shatadi |
| S2-T03 | Eskirgan quote va o‘zgargan narx order yaratmaydi |
| S2-T04 | Oxirgi bitta mahsulot uchun ikki checkoutdan faqat bittasi o‘tadi; timeout/worker rezervni bir marta bo‘shatadi |
| S2-T05 | Yig‘ish → kuryer → yetkazildi/COD; physical stock bir marta kamayadi, terminal orderni cancel qilish rad etiladi |
| S2-T06 | Edge mobil/desktop: seller → markaziy kirim → admin ombor xaritasi/marker persistence → xaridor xaritasi → 3 500 UZS/km quote → checkout → admin fulfillment → COD; `pageerror` yo‘q |
| S2-T07 | Rezervdan keyin majburiy test xatosi order/stock/cart/idempotency keyni rollback qiladi; ayni key bilan retry ishlaydi |
| S2-T08 | Fizik kirimning parallel replayi bir marta transfer qiladi; tarifsiz yoki routersiz bepul quote yaratilmaydi |

Brauzer dalillari: [ombordan buyurtma](evidence/warehouse-order-mobile.png), [admin ombor xaritasi](evidence/hub-map-admin.png). `.local/commerce-*.log`, `.local/fulfillment-*.log` va real tile tekshiruvi `.local/hub-map-live.png` versiyalashdan tashqarida. `npm run verify` typecheck, lint, build, 19 unit/provider/delivery contract testi, legacy smoke, 27 Stage 1, S1-C01–C07 va S2-T01–T08 DB/browser ssenariylarini ishga tushiradi.

Yakuniy `npm run verify`: **PASS**, exit code 0; log `.local/fulfillment-map-final.log`. Admin xarita tanlovi qayta ochilganda saqlangan, mobil order amallari ortiqcha cho‘zilmagan va sahifada gorizontal overflow yo‘q. Lokal `npm install` auditi: 0 vulnerability.

## Qolgan sozlamalar va chegaralar

3 500 UZS/km tarif migration orqali saqlangan. Local routing endpoint `.local/dev.env`da ulangan, sintetik Andijon nuqtalari bo‘yicha 2 710 metr / 9 485 UZS live natija tekshirildi. Real OSM tilelari lokal admin xaritasida ochildi. Haqiqiy ombor nuqtasi admin tomonidan belgilanadi; assistent uni taxminan tanlamadi. Local dev bazasida seller stockini markazga admin kirimi orqali qabul qilish kerak. Ombor manzili/nuqtasi tanlanmaguncha real checkout quote muvaffaqiyatli hisoblanadi deb aytilmaydi.

Kuryer uchun alohida login/assignment/tracking, yetkazishda rad etish/qaytish, seller settlement va bir nechta markaziy ombor hali yo‘q. COD administrator tomonidan qayd qilinadi; payment provider/webhook/bank reconciliation ulanmagan. Outbox eventlari yoziladi, SMS/push worker hali yo‘q. Production SMS/S3/AI gate, toza checkout/CI/PostgreSQL 18, backup/restore va production monitoring ham oldingi ochiq ishlar sifatida saqlanadi.
