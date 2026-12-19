# RUBASHKA · Interfeys auditi va qayta tekshiruv

17-dekabr 2026 · Lokal demo · Edge · 1280 × 800 va 390 × 844

## Tekshiruv yo‘li

1. Vitrinadan profilga o‘tib, beshta demo hisob bilan alohida kirildi.
2. Administratorning umumiy ko‘rsatkichlari, foydalanuvchilar ro‘yxati, moderator navbati va sotuvchi mahsulotlari ko‘rildi.
3. Xaridor profili va kuryer topshiriqlari tekshirildi.
4. Desktop menyusi yig‘ildi va kengaytirildi. Mobil menyu ochildi va Escape bilan yopildi.
5. UZ, RU va EN tillari, yorug‘ va qorong‘i mavzular almashtirildi. Sahifa yangilanganda tanlov saqlanishi tekshirildi.

## Topilmalar va kiritilgan o‘zgarishlar

| Bosqich | Kuzatuv | O‘zgarish va dalil |
|---|---|---|
| 2 · Admin | Bitta raqam katta kartani egallagan. Savdo vitrinasining menyusi ham ko‘ringan. | Ko‘rsatkichlar, mahsulot holati va tezkor amallar bir ekranda. [Oldin](evidence/roles/before-admin.jpg) · [Keyin](evidence/roles/after-admin.jpg) |
| 2 · Foydalanuvchilar | Bloklash tugmasi takrorlangan asosiy amal ko‘rinishida edi. | Ro‘yxat satrlarga ajratildi. Bloklash rang va matn bilan belgilandi. [Oldin](evidence/roles/before-admin-list.jpg) · [Keyin](evidence/roles/after-admin-list.jpg) |
| 2 · Moderator | Rad etish sababi tasdiqlash bilan birga doim ochiq edi. | Sabab maydoni tanlanganda ochiladi. [Oldin](evidence/roles/before-moderator.jpg) · [Keyin](evidence/roles/after-moderator.jpg) |
| 2 · Sotuvchi | Har bir kartada ko‘p sonli formalar bir vaqtda ochilgan. | Mahsulot nomi va holati oldinda. Tahrir, o‘lcham, variant va rasmlar Boshqarish ichida. [Oldin](evidence/roles/before-seller-list.jpg) · [Keyin](evidence/roles/after-seller-list.jpg) |
| 3 · Xaridor | Profil, sotuvchilik arizasi va sessiyalar aralashgan. | Ariza va faol sessiyalar alohida ochiladi. [Oldin](evidence/roles/before-customer.jpg) · [Keyin](evidence/roles/after-customer.jpg) |
| 3 · Kuryer | Topshiriq yo‘qligida keyingi amal ko‘rsatilmagan. | Bo‘sh holat, yangilash va qaytish tugmalari qo‘shildi. [Oldin](evidence/roles/before-courier.jpg) · [Keyin](evidence/roles/after-courier.jpg) |
| 4 · Mobil | Uzun menyu ish maydonini ekrandan chiqarib yuborgan. | Menyu alohida yon oynada ochiladi. [Oldin](evidence/roles/before-admin-mobile.jpg) · [Keyin](evidence/roles/after-admin-mobile.jpg) · [Menyu](evidence/roles/admin-drawer.jpg) |

## Ko‘rinish va foydalanish qulayligi

[Qishki vitrina](evidence/roles/winter.jpg) · [Tungi vitrina](evidence/roles/winter-ru.jpg) · [Tungi admin paneli](evidence/roles/admin-en-night.jpg) · [Mobil profil](evidence/roles/customer-mobile-ru.jpg)

Yig‘ilgan menyuda tugmalar nomi yordamchi texnologiyalar uchun saqlanadi. Mobil menyu ochilganda fon boshqaruvlari vaqtincha faolsizlanadi. Tungi rejimda sarlavha va ikkilamchi matn kontrasti tuzatildi.

## Chegaralar va keyingi ishlar

- Tekshiruv brauzerning mobil o‘lchamida bajarildi. Haqiqiy telefon, Telegram WebView, ekran o‘quvchi va to‘liq WCAG tekshiruvi alohida qoladi.
- Interfeys tarjima qilinadi. Sotuvchi kiritgan ma’lumotlar, mahsulot nomlari va tavsiflari asl tilda qolishi mumkin. Barcha dinamik xabarlar uchala tilda to‘liq qo‘lda tekshirilmagan.
- Katalogda ayrim demo rasmlar qayta ishlatiladi. Virtual kiyib ko‘rish 2D. Sinov to‘lovlari va yetkazish haqiqiy xizmatlarga ulanmagan.
- Keyingi ustuvor ishlar bloklash va arxivlashga tasdiq oynasi, barcha formalarni klaviatura va ekran o‘quvchida sinash, mahsulotlar uchun ko‘p tilli ma’lumot maydonlari.

## Takroriy sinov

Lokal server ishga tushgach, loyiha ildizida `node tests/roles-local.mjs` va `node tests/storefront-local.mjs` bajariladi. Integratsiya tekshiruvi `npm run verify` orqali alohida sinov bazasida ishlaydi.