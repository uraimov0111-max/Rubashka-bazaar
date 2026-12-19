# Jonli API ulanishi

## Surat orqali rang qidiruvi

**RUBASHKA AI → Kiyim surati** bo‘limida brauzer JPG, PNG yoki WebP faylni 4 × 4 katakka kichraytiradi. `POST /api/v1/catalog/visual` faqat 48 ta RGB qiymatini oladi. Server har bir ochiq mahsulotning eng yaqin suratini tanlab, rang farqlari kvadratlari yig‘indisi bo‘yicha ko‘pi bilan 12 ta mahsulot qaytaradi. Fon va yorug‘lik natijaga ta’sir qiladi. Kiyim turini aniqlash va semantik qidiruv keyingi ishlar.

Migration 012 rang qiymatlari uchun ustun qo‘shadi. Yangi mahsulot surati yuklanganda ranglar hisoblanadi. `npm run dev` oldingi suratlarni ham indekslaydi. AI-T02 mos rangning birinchi kelishini va natijalar noyob, ochiq mahsulotlar ekanini tekshiradi.

## Matnli maslahatchi

2026-12-16 kuni ruxsat berilgan bitta jonli OpenAI sinovi `AI_PROVIDER_QUOTA_EXHAUSTED` bilan yakunlandi. Matnli javob olinmadi. API loyihasi kvotasi tiklangach, jonli javobni qayta tekshirish kerak. Ilovada bu holat HTTP 503 bilan, foydalanuvchining kunlik limiti esa HTTP 429 bilan qaytadi.

Profilga kirgan foydalanuvchi **RUBASHKA AI** sahifasida savol yuboradi. `GET /api/v1/assistant` yoqilgan provayder nomini ko‘rsatadi. `POST /api/v1/assistant` har bir savol uchun ayni provayderga yuborish roziligini tekshiradi. Savol chegarasi 2 000 belgi, javob chegarasi 400 token. Toshkent vaqti bo‘yicha har bir hisobga kuniga 10 urinish ajratilgan. Provayderga chiqishdan oldin urinish qayd qilinadi, provayder xatolari ham limitga kiradi. Foydalanish jadvalida foydalanuvchi identifikatori, sana va urinishlar soni saqlanadi.

OpenAI yoki Anthropic uchun shaxsiy API credential kerak. .local/ai.env lokal fayli Gitdan tashqarida. Kalitni chatga yoki frontend kodiga yozmang.

```dotenv
LIBOS_AI_PROVIDER=openai
LIBOS_AI_MODEL=
LIBOS_AI_LIVE_ENABLED=false
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
```

OpenAI uchun OPENAI_API_KEY, Claude uchun ANTHROPIC_API_KEY va LIBOS_AI_PROVIDER=anthropic tanlanadi. LIBOS_AI_MODEL tanlangan akkauntda foydalanishga ruxsat etilgan model identifikatori bo‘lishi kerak. Har ikki provayderni bir vaqtda yoqish shart emas. Jonli tekshiruv uchun LIBOS_AI_LIVE_ENABLED=true qiymati talab etiladi.

```
npm run ai:check
npm run ai:check -- --send
```

Birinchi buyruq konfiguratsiya mavjudligini tekshiradi va tashqi so‘rov yubormaydi. Ikkinchi buyruq bitta qisqa sintetik matnli so‘rov yuboradi. Chiqish 128 token bilan cheklangan; provider reasoning tokenlari va narxlari modelga bog‘liq. Ba’zi modellar ushbu chegarada tugallangan javob qaytarmasligi mumkin, bu holda AI_RESPONSE_INCOMPLETE chiqadi. Avtomatik qayta urinish mavjud emas. Qisqa maslahat muvaffaqiyatli kelsa LIVE_RESPONSE_RECEIVED chiqadi. Xatolarda upstream response body va credentiallar chiqarilmaydi.

npm run dev boshlanishida .local/ai.env o‘qiladi. Stage 1 UI chat chaqiruvini ochmaydi. Ushbu test provider bilan matnli aloqa o‘rnatilganini tasdiqlaydi. Avatar va virtual kiyib ko‘rish sifati uchun alohida generatsiya sinovi talab qilinadi.

[OpenAI Responses](https://developers.openai.com/api/reference/resources/responses/methods/create) va [Claude Messages](https://platform.claude.com/docs/en/api/messages/create).

## Live verification on 2026-12-06

The editor buffer for .local/ai.env was saved. OpenAI provider, gpt-4.1-mini and live-enabled configuration were set. GET /v1/models returned HTTP 200 and included the configured model. POST /v1/responses returned HTTP 429 with code credit_balance_exhausted and type insufficient_quota. The provider reported no remaining API credits. Text generation remains BLOCKED pending account funding. No successful generation is claimed. Credentials are excluded from this report.
