# Avtomatik virtual kiyib ko‘rish

FASHN Try-On v1.6 uchun gavda va haqiqiy kiyim rasmlari kerak. Yuz surati bilan haqiqiy o‘lcham aniqlanmaydi.

Serverda saqlanadigan qiymatlar: FASHN_API_KEY va TRYON_ACCESS_CODE. Ikkinchisini kamida 12 belgili tasodifiy sinov kodi qilib tanlang. Ularni chat, repozitoriy va ZIP’ga yozmang.
Haqiqiy xizmat kredit talab qilishi mumkin. Jonli sinov oldidan foydalanish limiti va tasvirlarni qayta ishlash shartlarini tekshiring. Ommaviy savdodan oldin akkaunt va serverda har foydalanuvchi uchun kvota qo‘shish kerak; sinov kodini hammaga tarqatmang.

Tugma bosilmaguncha rasm brauzerda ochiladi. Rozilik bilan ishga tushirilganda sayt suratlarni FASHN xizmatiga jo‘natadi, lekin disk yoki bazaga yozmaydi. JPEG qayta kodlanishi odatda EXIF ma’lumotlarini olib tashlaydi. Natija kiyim o‘lchamiga kafolat bermaydi.

Sinov: node server/build.mjs va node integration/smoke.cjs. Provayder sinovda imitatsiya qilinadi; haqiqiy AI rasmi yaratilmaydi.

Sotuvchi katalogi uchun narx, o‘lchamlar, tovar nomi va foydalanishga ruxsatli old tomondan surat kerak. Demo rasmlarning litsenziyasi sayt pastida.

Manba: https://docs.fashn.ai/api-reference/tryon-v1-6
Maxfiylik: https://docs.fashn.ai/api-overview/data-retention-privacy
