# RUBASHKA: Telegram Mini App
1. Telegram orqali foydalanuvchi kira oladigan HTTPS sahifani tayyorlang. Egaga yopiq sinov sayti test uchun, ommaviy bot uchun ochiq yoki Telegram foydalanuvchilariga mo‘ljallangan ruxsatli hosting kerak.
2. Telegram’dagi @BotFather → /mybots → bot → Bot Settings → Menu Button orqali «Marketplace» tugmasi va HTTPS manzilni kiriting. BotFather menyusi tilda farq qilishi mumkin. Muqobil usul: o‘zingiz boshqaradigan bot tokenini serverdagi BOT_TOKEN muhit o‘zgaruvchisida, sayt manzilini MINIAPP_URL’da saqlab, avval node configure-telegram.mjs, keyin node configure-telegram.mjs --apply ishlating. Tokenni chatga yoki veb-kodga yozmang.
3. Telegram ilovasida botingizning shaxsiy chatini oching va «Marketplace» menyu tugmasini bosing. Telegram chat ochilishi bilan avtomatik sahifa ochilmaydi. To‘g‘ridan-to‘g‘ri Mini App havolasi kerak bo‘lsa, BotFather orqali Main Mini App’ni ham sozlang.
4. Gavda va kiyim suratini tanlang, AI ulangan bo‘lsa virtual ko‘rinishni yarating. Demo savat va so‘nggi demo buyurtma shu qurilmada qoladi; real xarid yoki umumiy buyurtma bazasi yo‘q. AI ulanishini AI_SETUP.md tushuntiradi.
Hujjat: https://core.telegram.org/bots/webapps
