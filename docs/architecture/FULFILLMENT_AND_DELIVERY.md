# RUBASHKA: markaziy ombor va yetkazish

2026-12-11. Foydalanuvchi belgilagan model: mahsulotlar jismonan RUBASHKA omboriga keladi, RUBASHKA yetkazadi, xaridor qabul qilganda to‘laydi. Yetkazish narxi ombordan xaridorgacha yo‘l masofasiga bog‘liq. Sotuvchi yetkazish narxini belgilamaydi.

## Qoldiq va kirim

`inventory` sotuvchidagi jo‘natishga tayyor qoldiqni, `warehouse_stock` markaziy omborga qabul qilingan qoldiqni bildiradi. Katalogdagi mavjudlik, savat va checkout markaziy ombor qoldig‘iga tayanadi.

Admin/MFA bilan `POST /api/v1/admin/warehouse/receive`: variant, sotuvchi manzili, miqdor va kirim izohi. Bir tranzaksiyada sotuvchi available qoldig‘i kamayadi, markaziy ombor qoldig‘i oshadi, harakatlar va audit yoziladi. `Idempotency-Key` majburiy. Faqat haqiqatan kelgan mahsulot kirim qilinadi; sotuvchi qoldig‘i avtomatik ravishda markaziy omborga ko‘chirilmaydi.

Yangi development/test seed ikkala omborda sintetik qoldiqlar yaratadi. Oldingi development bazasidagi seller qoldiqlari migration orqali qabul qilingan deb belgilanmaydi. Shu sabab eski mahsulotlarni xarid qilish uchun admin kirimi kerak.

## Yo‘l masofasi va tarif

Admin kabinetidagi **Yetkazish tarifi** orqali yagona RUBASHKA ombori manzili va xaritadagi belgisi, `per_km_uzs` va `minimum_uzs` saqlanadi. Foydalanuvchi tasdiqlagan boshlang‘ich tarif **3 500 UZS/km**; alohida minimal haq belgilanmagani uchun minimum **0 UZS**. Migration 006 shu tarifni yozadi va mavjud ombor nuqtasini saqlaydi. Haqiqiy ombor nuqtasi admin xaritada tanlamaguncha bo‘sh qoladi; dastlabki Andijon xarita markazi saqlangan ombor deb hisoblanmaydi.

Admin va xaridor xaritalari lokal Leaflet 1.9.4 kutubxonasi hamda OpenStreetMap tilelari bilan ishlaydi. Xarita bosilishi yoki marker surilishi koordinatani forma bilan sinxronlaydi. Admin saqlagan nuqta qayta ochilganda marker bilan tiklanadi. Xaridorda yetkazish nuqtasini o‘zgartirish avvalgi quote tasdig‘ini bekor qilib, qayta hisoblashni talab qiladi. Tile yuklanmasa koordinatani qo‘lda kiritish saqlanadi. OpenStreetMap attributioni xaritada ko‘rinadi; [tile xizmati qoidalari](https://operations.osmfoundation.org/policies/tiles/).

Formula: `max(minimum_uzs, ceil(ceil(distance_meters) × per_km_uzs / 1000))`. Barcha pul hisoblari `BigInt` bilan butun UZSda; API pulni satr ko‘rinishida beradi. Masofa eng yaqin butun metrga yuqoriga, haq butun so‘mga yuqoriga yaxlitlanadi. Bitta markaziy jo‘natmada bir nechta sotuvchi mahsulotlari bo‘lsa ham yetkazish haqi bir marta qo‘shiladi.

Masofa OSRM-compatible routing adapteridan olinadi: `DELIVERY_ROUTING_URL` server sozlamasi. Endpoint `route/v1/driving/{longitude},{latitude};{longitude},{latitude}`; `overview=false`, `radiuses=1000;1000`. Bu tavsiya qilingan avtomobil yo‘lining masofasi, havo masofasi emas. [OSRM route service contracti](https://project-osrm.org/docs/v5.22.0/api/#route-service).

Routing URL faqat serverda belgilanadi; HTTPS talab qilinadi, development/testda loopback HTTPga ruxsat beriladi. Timeout 5 soniya, redirect rad etiladi. Xizmat sozlanmagan, ishlamagan yoki yo‘l topilmagan paytda buyurtmaga taxminiy/bepul yetkazish qo‘shilmaydi. Mijozga xavfsiz xato qaytadi. API uchun muhit o‘zgaruvchisini bering; `npm run dev` `.local/dev.env` faylini ham o‘qiydi.

Ombor/xaridor koordinatalari routing xizmatiga yuboriladi. Local development uchun `.local/dev.env`da `https://router.project-osrm.org` ulandi. Sintetik Andijon nuqtalarida live routing tekshiruvi 2 710 metr va 3 500 UZS/km bilan 9 485 UZS qaytardi; haqiqiy ombor manzili bu tekshiruvda ishlatilmadi. Leaflet admin xaritasida real 256×256 tilelar ochilishi ham alohida tekshirildi, serverdagi ombor nuqtasi o‘zgartirilmadi. Ishlab chiqarishda tanlangan routing/tile xizmatini o‘z infratuzilmasida yoki kelishilgan xizmatda ishga tushirish kerak. Asosiy regressiya testlari lokal routing va tile fixturelari bilan bajariladi.

## Quote va checkout

1. Savat → **Buyurtma berish** → ism/telefon/manzil va xaritada yetkazish nuqtasi. Brauzer joylashuvini olish foydalanuvchi tugmasi orqali so‘raladi; koordinatani qo‘lda kiritish ham mavjud.
2. `POST /checkout/quote` narx, public mahsulot holati va markaziy qoldiqni tekshiradi, ombordan manzilgacha yo‘lni hisoblaydi. Besh daqiqalik server quote ichida mahsulotlar, variant/SKU, miqdor, narx, manzil, tarif, masofa va yakuniy summa saqlanadi. Quote rezerv qilmaydi.
3. Xaridor yakuniy mahsulotlar va yetkazish haqini ko‘rib tasdiqlaydi. `POST /checkout {quote_id}` uchun `Idempotency-Key` majburiy.
4. Checkout quote egasi/muddati, joriy savat, narxlar, mahsulot/do‘kon holati va qoldiqni qayta tekshiradi. Narx yoki savat o‘zgarsa, eski quote bilan sotuv qilinmaydi.
5. Cart → product/variant → markaziy stock locklari deterministik tartibda olinadi. Bir tranzaksiyada order, seller guruhlari, narx snapshotlari, rezervlar, tarix va outbox event yaratiladi; savat tozalanadi. Istalgan xato hammasini rollback qiladi.

`orders`, `order_store_groups`, `order_items`, `stock_reservations`, `order_status_history`, `delivery_quotes`, `warehouse_stock`, `warehouse_movements` migration 005 bilan, boshlang‘ich tarif migration 006 bilan qo‘shilgan. Oldingi migrationlar o‘zgartirilmagan.

## Holatlar va COD

### Kuryer tayinlash

Admin **Kuryerlar** bo‘limida ism va yagona +998 telefon raqamini kiritadi. **Buyurtmalar** bo‘limida yig‘ishni boshlagach, kuryerni tanlab tayinlaydi. Jo‘natishgacha kuryerni almashtirish mumkin. Avvalgi qo‘lda topshirish oqimi uchun tayinlash ixtiyoriy.

MFA bilan kirgan SUPER_ADMIN uchun `GET /admin/couriers` ism va telefon qidiruvini hamda sahifalashni qo‘llaydi. `POST /admin/couriers` kuryer yaratadi. `POST /admin/orders/{id}/courier` so‘rovi `courier_id`ni qabul qiladi. Buyurtma qatori tranzaksiyada qulflanadi. Har yangi tayinlov kuryer, admin va vaqt bilan tarixga yoziladi. Ayni kuryerni takror tanlash qo‘shimcha yozuv yaratmaydi. Kuryer kontakti admin tafsilotida ko‘rinadi.

### Buyurtma holatlari

`PENDING → PACKING → DELIVERING → COMPLETED`.

- `PENDING`: 30 daqiqalik rezerv. Xaridor yoki admin bekor qila oladi. Muddati o‘tgach packingga o‘tish rad etiladi.
- `PACKING`: RUBASHKA buyurtmani qabul qilib yig‘adi. Rezerv saqlanadi; admin bekor qilishi mumkin.
- `DELIVERING`: kuryerga topshirilgan. Tovar omborga jismonan qaytib kelguncha rezerv saqlanadi.
- `COMPLETED`: admin **To‘lov olindi — yakunlash** amalini bajaradi. `payment_status=COLLECTED`; physical va reserved qoldiq bir marta kamayadi.
- `RETURNED`: yetkazilmagan va puli olinmagan buyurtmaning barcha mahsulotlari omborga jismonan qaytgach, admin qabulni izoh bilan tasdiqlaydi. Rezerv bir marta bo‘shatiladi, sotiladigan qoldiq tiklanadi va `payment_status=UNPAID` saqlanadi. Ombor hisobidagi jami miqdor o‘zgarmaydi, chunki jo‘natilgan tovar `DELIVERING` holatida rezervda turadi. Qabul izohi tarixga yoziladi.
- `CANCELLED`/`EXPIRED`: rezerv bir marta bo‘shatiladi, physical qoldiq o‘zgarmaydi.

Bir xil holatni qayta yuborish qo‘shimcha stock harakati yoki status eventi yaratmaydi. Noto‘g‘ri holat o‘tishi 409. Packingdan boshlab xaridorning o‘zi cancel qila olmaydi. Bu CODni administrator orqali qayd qilish; onlayn payment integratsiyasi emas.

API server listening bo‘lganda har 5 soniyada overdue pending orderlarni qayta ishlaydi. Har order alohida tranzaksiyada, `FOR UPDATE SKIP LOCKED` bilan olinadi. Bir nechta instance yoki restartda ham bir rezerv ikki marta bo‘shatilmaydi. Server o‘chiq davrda rezervlar saqlanadi, qayta yoqilganda overdue yozuvlar olinadi. Bir sweep ko‘pi bilan 20 orderni qayta ishlaydi; ko‘p backlog uchun alohida worker/monitoring keyingi ish.

## Ruxsatlar

- Xaridor faqat o‘z buyurtmasini ko‘radi/bekor qiladi.
- Sotuvchi faqat o‘z seller guruhlari, o‘z mahsulotlari va markaziy qoldig‘ini ko‘radi; boshqa seller mahsulotlari va xaridor telefoni/manzili berilmaydi.
- Kirim, tarif sozlash, ombor orderlari va yetkazish/COD statuslari SUPER_ADMIN + MFA bilan boshqariladi.
- Outbox eventlari shu tranzaksiyada yoziladi; tashqi SMS/push yuboradigan worker bu milestonega kirmaydi.

## Ochiq konfiguratsiya va keyingi ish

Tarif **3 500 UZS/km**, minimum **0 UZS**, local routing endpoint sozlangan. Keyingi operatsion amal: **Admin → Yetkazish tarifi**da ombor manzilini kiritish, xaritada nuqtani tanlash va **Tarifni saqlash**. Ombor tanlanmaguncha real checkout haqi hisoblanmaydi. API testidagi 2 500 UZS/km va 10 000 UZS minimum qo‘shimcha formula holatlarini tekshiradigan sintetik fixture; brauzer testi 3 500 UZS/km bilan ishlaydi.

Kuryer kabinetida yo‘lga chiqish, muvaffaqiyatsiz urinish va topshirish hodisalari saqlanadi. Sotuvchi yakunlangan savdolarini oy va SKU bo‘yicha ko‘radi. [Kuryer va hisobot sinovlari](../stage-reports/STAGE_02_READINESS.md).

Keyingi mahsulot ishlari: GPS kuzatuvi, qayta yuborish, to‘langan buyurtmalarni qaytarish, sotuvchiga pul o‘tkazish, bir nechta RUBASHKA ombori va operatsion monitoring.
