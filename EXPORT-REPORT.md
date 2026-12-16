# Mutolaa · 18-versiya eksport hisoboti

**2026-yil 14-dekabr.** [Asl sayt](https://mutolaa-reading-studio.craftyloom37.chatgpt.site/) ishlashda davom etadi. Kod nusxasini olish uchun saytda yangi versiya chiqarilmadi, ruxsatlar almashtirilmadi va server ma’lumotlariga o‘zgartirish kiritilmadi.

| Manba | Tekshiruv |
|---|---|
| Loyiha | `appgprj_6afedaffc17481919322f337b11b78db` |
| Sites | 18-versiya, `appgver_3f63b6d125bc819188bc3ab1f19a70c7` |
| Git | `b52bf8e58881d5723b2459588a8519fa2841ff24` |
| Asl nusxa | `original/` ichida 416 fayl, jami 104 967 772 bayt |
| Tekshirish | Git daraxtidagi nom, hajm va har bir faylning Git obyekt xeshi solishtirildi. `ORIGINAL-SHA256.csv` fayllar ro‘yxati, SHA-256 va Git qiymatlarini beradi. |
| Mustaqil ishga tushirish | `self-host/`, uchta Windows ishga tushirish fayli, `.env.example` va hujjatlar eksport uchun alohida qo‘shildi. |

`DIRECTORY-TREE.txt` barcha papka va fayllarni ko‘rsatadi. `SHA256SUMS.txt` o‘zidan tashqari paketdagi barcha fayllarni tekshirishga xizmat qiladi. `CONTENT.csv` darslar va savollarni, `AUDIO.csv` audiolarning formati, hajmi va davomiyligini ko‘rsatadi.

## Nimalar kiritilgan?

| Qism | Tekshirilgan tarkib |
|---|---|
| Frontend | `app/studio.html`, sahifa yo‘llari, `public` ichidagi 345 fayl. 42 ta JS, 8 ta CSS, 110 ta JSON, 118 ta WebP, muqova, belgi, PDF.js va boshqa resurslar |
| Backend | `app/api` ichida 6 ta API, `lib` dagi tekshiruvlar va amallar, `worker/index.ts`, profil va administrator uchun ruxsat mantig‘i |
| Baza | `db/schema.ts`, `drizzle.config.ts`, `drizzle/0000…0003` SQL migratsiyalari va metadata. Mahalliy server birinchi ishga tushganda sxemani yaratadi. |
| Sozlamalar | `.openai/hosting.json`, `package.json`, `package-lock.json`, `.npmrc`, TypeScript, Vite, Next, Cloudflare uchun manba sozlamalari, testlar va build skriptlari |
| Reading | 28 mustaqil matn va 5 ta mock ichida 15 ta matn. 43 faylda 572 javob kalitli savol. Ayrim matnlar to‘plamlar orasida takrorlanishi mumkin. |
| Listening | 15 test, 60 qism, jami 600 javob kalitli savol, 60 ta M4A audio, taxminan 7 soat 20 daqiqa. 36 qismda transkript bor. 3, 11, 12, 13, 14 va 15-testlarning jami 24 qismida asl transkript maydoni bo‘sh. |
| Writing | Task 1, Task 2, 50 kunlik Task 2 mashqlari, versiyalar, xatolar, belgilar, rasm, lug‘at va chunklar hamda tahrir interfeysi |
| Speaking | 50 kunlik mashqlardagi 535 savol. SpeakUp kitobida 89 mavzu, 503 savol va mashq, 1 229 izohli ibora yozuvi, asl 274 sahifalik PDF. Matn, ovoz, qayta yozish va versiyalar mantig‘i. |
| Cambridge | 18-versiyadagidek bosh menyudan olib tashlangan. Avvalgi natijalarni ochish kodi va sarlavhalar saqlangan. Yetti kitobning to‘liq materiallari bu Git nusxasida mavjud emas. |
| Vocabulary va natijalar | So‘z, kontekst, tahrir, ro‘yxatni o‘chirish, JSON orqali nusxa olish va tiklash, natijalarni hisoblash kodi |

## Alohida saqlanadigan ma’lumotlar

**Bu manba kodi eksporti.** Joriy foydalanuvchi bazasi, qurilma kalitlari, D1 jadval qatorlari, shaxsiy insholar, profillarga tegishli so‘zlar, chunklar, statistika, R2 dagi rasmlar va ovozli yozuvlar paketga kiritilmadi. Brauzerdagi Local Storage, Session Storage va IndexedDB ham ko‘chirilmagan. Birinchi ishga tushishda yangi baza ochiladi. `README.md` lug‘atni ko‘chirish, oldingi alohida v15 nusxasi bilan ishlash va yangi mahalliy nusxani tiklashni tushuntiradi.

Git tarixi, generatsiya qilingan `dist`, `node_modules`, keshlar, preview bazalari, amaldagi maxfiy sozlamalar, obyekt saqlash tizimining o‘zi va platformaning ichki kodi kiritilmagan. Asl fayllarda Git LFS ko‘rsatkichlari, keng tarqalgan shaxsiy kalit va token shakllari bo‘yicha tekshiruv bajarildi. Hech qanday haqiqiy admin kodi paket ichiga yozilmaydi.

## Xizmatlar mahalliy rejimda qanday ishlaydi?

| Saytdagi xizmat | Noutbukdagi moslama |
|---|---|
| ChatGPT Sites, domen, statik fayllar | `self-host/server.mjs` faqat `127.0.0.1` da HTTP server ochadi, asosiy HTML va `original/public` fayllarini uzatadi. |
| Cloudflare Worker, Vinext, Vite, `cloudflare:workers` | Mahalliy Node.js serveri asl `lib` funksiyalariga standart Request va Response obyektlarini ulaydi. Windows ishga tushiruvchisi cloud build va Wrangler talab qilmaydi. |
| D1 `DB` | `self-host/storage.mjs` Node.js ichidagi `node:sqlite` orqali dastur ishlatadigan SQL va tranzaksiyalarni `data/mutolaa.sqlite` ga yo‘naltiradi. |
| R2 `BUCKET` | Yangi rasm va audio fayllari `data/media.sqlite` ga yoziladi. Fayllarni ko‘rish va o‘chirish asl profil ruxsatiga bog‘langan. |
| ChatGPT orqali administratorni aniqlash | Kriptografik tasodifiy kod va 8 soatlik mahalliy sessiya. Server tashqaridan yuborilgan platforma identifikatsiyasi sarlavhalarini qabul qilmaydi. `/js/admin.js` xizmatida uchta tushuntiruvchi matn mahalliy kirishga moslanadi. Asl Git faylida o‘zgarish yo‘q. |
| Sites connector, preview va build yordamchilari | Asl implementatsiya saqlandi. Mahalliy API ishlashi uchun ular ishga tushirilmaydi. |
| Writing AI | Qurilmadagi Rewriter brauzerga bog‘liq. `grammar-engine.html` jsDelivr, Transformers.js va Hugging Face modelidan foydalanishi mumkin. Model fayllari paketda yo‘q. ChatGPT orqali tashqi yordam va model yuklash uchun internet kerak bo‘lishi mumkin. |
| Tashqi manba havolalari | Ular manba kodida havola sifatida qoladi. Havola ortidagi tashqi sahifa yoki xizmat nusxalanmagan. |

### API ro‘yxati

| Manzil | Usul | Asl modul |
|---|---|---|
| `/api/profile` | GET, PUT | `lib/profile-api.mjs` |
| `/api/admin/learners` | GET, PATCH | `lib/profile-api.mjs` |
| `/api/study` | GET, PUT | `lib/study-api.mjs` |
| `/api/writing` | GET, PUT, POST | `lib/writing-api.mjs` |
| `/api/files` | GET, PUT | `lib/profile-assets.mjs` |
| `/api/speaking` | GET, PUT, DELETE | `lib/speaking-api.mjs` |

## Sinovlar

Node.js 24.24.0 va Linux muhitida 36 ta asl test hamda 5 ta mahalliy test o‘tdi. Sinovlarda vaqtinchalik profillar ishlatildi. Asosiy sahifa, 345 ta ochiq fayl, PDF va audio qismlarini uzatish, administrator kirishi, profil ajratilishi, insho versiyalari, rasm, ovoz, Text sample, lug‘at, qayta ishga tushirish va ikki bazadan zaxira olish tekshirildi. Barcha 60 ta audio faylning kodeki hamda davomiyligi o‘qildi.

Windows ish stoli, CMD oynasining brauzerni ochishi, haqiqiy mikrofon, SSH ulanishi va AI modelini yuklash shaxsan sinovdan o‘tkazilmadi. Fayllar Windows uchun tayyorlandi. Sizning noutbukingizda hozircha hech narsa o‘rnatilmadi.
