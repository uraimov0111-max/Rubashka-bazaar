# Stage 2 tayyorgarlik holati

**Lokal qamrov.** Stage 2A uchun checkout, rezerv, xaridor va admin buyurtma sahifalari ishlaydi. Stage 2B’da markaziy ombordan yetkazish, qabulda to‘lovni qayd etish va yetkazilmagan jo‘natmani omborga qayta qabul qilish bor. [Fulfillment qoidalari](../architecture/FULFILLMENT_AND_DELIVERY.md).

## COD buyurtmasini omborga qayta qabul qilish

- `008_cod_return.sql` buyurtma holatlariga `RETURNED`ni qo‘shadi. `SUPER_ADMIN` MFA bilan faqat `DELIVERING` holatidagi buyurtmani qaytarishi mumkin.
- Admin buyurtma tafsilotida mahsulotlar omborga jismonan qaytganini tasdiqlaydi va sababni kiritadi. Rezerv bo‘shaydi, tovar qayta sotuvga chiqadi va to‘lov `UNPAID` qoladi. Sabab buyurtma tarixiga yoziladi.
- Bir vaqtdagi takroriy tasdiqlar rezervni ikki marta bo‘shatmaydi. Xaridor tafsilotida tovar omborga qaytgani va to‘lov olinmagani ko‘rinadi.

## Kuryerlar

Migration 009 kuryerlar, joriy tayinlov va tayinlov tarixini saqlaydi. Administrator kuryerni ism yoki telefon orqali topadi va yig‘ilayotgan buyurtmaga biriktiradi. Jo‘natishgacha tayinlovni almashtirish mumkin. Avvalgi qo‘lda topshirish oqimi ham ishlaydi.

## Lokal regressiya natijalari

- **S2-T11** kuryer yaratish, telefon takrori, qidirish, rol cheklovlari, parallel takroriy tayinlash, almashtirish tarixi va jo‘natilgandan keyingi cheklovni tekshirdi. Xaridor buyurtmasida kuryer kontakti berilmadi.
- **S2-T12** admin brauzerida kuryer qo‘shish, tayinlash va almashtirishdan keyin COD oqimi davom etishini tekshirdi.

- **S2-T09** izolyatsiyalangan PostgreSQL bazasida parallel qaytarishni, rezervning bir marta bo‘shatilishini, sabab va outbox yozuvini, to‘lov holatini hamda ruxsat etilmagan o‘tishlarni tekshirdi.
- **S2-T10** Edge brauzerida jismoniy qabul tasdig‘i va izoh majburiyligini, shuningdek admin va xaridor sahifalaridagi yakuniy holatni tekshirdi. **S2-T06** odatiy COD yetkazish va to‘lovni yakunlash oqimini ham tekshirdi.

## Release uchun ochiq ishlar

Haqiqiy ombor manzili bilan fizik kirim, yetkazish va qayta qabul sinovi qolgan. GPS kuzatuvi, to‘langan buyurtmalarni qaytarish va onlayn to‘lov integratsiyasi alohida ishlar. Stage 1 umumiy acceptance, jonli SMS, S3 va AI tekshiruvlari ochiq. [Keyingi ishlar rejasi](../../NEXT_STEPS.md).

## 2026-12-16 — kuryer kabineti va sotuvchi hisoboti

Admin **Kuryerlar → Hisobni bog‘lash** orqali telefon raqami mos keladigan faol hisobni bog‘laydi. **Profil → Kuryer kabineti** faqat shu kuryerga topshirilgan faol buyurtmalarni ko‘rsatadi. Kuryer yo‘lga chiqqanini, yetkazish muvaffaqiyatsiz bo‘lganini yoki xaridorga topshirganini qayd qiladi. Xaridor buyurtmani ochganda vaqt belgili tarixni ko‘radi. Muvaffaqiyatsiz urinish sababi admin uchun saqlanadi. COD va omborga qaytishni admin alohida tasdiqlaydi.

Sotuvchi **Hisob-kitob** bo‘limida o‘z do‘konining yakunlangan va puli olingan buyurtmalaridagi mahsulot summasini ko‘radi. Yetkazish narxi kiritilmaydi. **Hisobotlar** bo‘limi Toshkent vaqti bo‘yicha savdo bo‘lgan oxirgi 12 oy va jami sotilgan dona soni bo‘yicha eng yuqori 10 SKU’ni ko‘rsatadi. Komissiya va bank o‘tkazmasi alohida kelishiladi.

- S2-T13 kuryer hisobi, ruxsat doirasi, takroriy holat, maxfiy izoh va yakunlangan jo‘natmani tekshiradi.
- S3-T01 do‘konlar ajratilishi, mahsulot summasi, oylar va SKU bo‘yicha natijalarni tekshiradi.
- S3-T02 mobil kuryer, xaridor, sotuvchi hisoboti va sun’iy AI javobini brauzerda tekshiradi.
- AI-T01 foydalanuvchi roziligi, provayder tanlovi, chiqish chegarasi va kunlik limitni tekshiradi.
- `node scripts/verify-backup.mjs` vaqtinchalik PostgreSQL klasterini to‘xtatadi, fayllarni nusxalaydi va tiklangan nusxada migratsiyalar hamda sintetik buyurtmani tekshiradi. Lokal sinov 11 migratsiya bilan o‘tdi.
