# Mutolaa · Windows’da o‘zingiz host qilish

**18-versiya · 2026-yil 14-dekabr · O‘zbekcha qo‘llanma**

Bu paketda [Mutolaa](https://mutolaa-reading-studio.craftyloom37.chatgpt.site/) saytining 18-versiyasiga mos asl kod va uni noutbukda ishga tushiradigan alohida mahalliy server bor. Asl fayllar `original` ichida. Windows uchun qo‘shimchalar shu papkadan tashqarida joylashgan. Ishlayotgan saytingiz o‘z holicha qoladi.

**Tez boshlash uchun** `Mutolaa-Windows.html` faylini oching. Quyida to‘liq yo‘riqnoma berilgan.

## 1. Birinchi marta ishga tushirish

1. ZIP ustiga sichqonchaning o‘ng tugmasini bosing. **Extract All…** ni tanlang. Masalan, `C:\Mutolaa` ichiga chiqaring. Ichida `start-windows.cmd` ko‘rinadigan `Mutolaa-v18` papkasiga kiring. ZIP ichidan ishga tushirmang. Papkaga yozish huquqingiz bo‘lsin.
2. [Node.js 24 uchun rasmiy fayllar](https://nodejs.org/dist/latest-v24.x/) sahifasiga kiring. Oddiy Intel yoki AMD Windows x64 tizimida nomi `-x64.msi` bilan tugaydigan faylni tanlang. Windows on ARM uchun `-arm64.msi` kerak. Arxitekturani **Settings → System → About → System type** orqali tekshirishingiz mumkin. Standart o‘rnatish sozlamalari yetadi. Paket Node.js 24.24.0 bilan tekshirildi.
3. Yangi PowerShell oynasida `node --version` buyrug‘ini bajaring. Masalan, `v24.24.0` ko‘rinadi. Ushbu ishga tushiruvchi kamida 24.2 talab qiladi. 24.x tarmog‘ining oxirgi versiyasi tavsiya qilinadi.
4. `start-windows.cmd` faylini ikki marta bosing. Terminal server manzili va vaqtincha admin kodini chiqaradi. Brauzer avtomatik ochilmasa, manzil satriga <http://127.0.0.1:8787/> ni yozing. Manzilda `http` va `127.0.0.1` ishlating.
5. Ism va familiyangizni kiriting. O‘z noutbukingizda **Shu qurilmada profilimni eslab qolish** belgisini qoldirib **Kirish** tugmasini bosing. Mahalliy profil yaratiladi.
6. **Speaking → 1-kun** sahifasida **Text sample** maydoniga bir gap yozing. **Profilga saqlandi** yozuvini kuting. Sahifani yangilang. Matn qaytsa, saqlash ishlayapti. **Mock tests → Listening** sahifasida audioni ham tekshirishingiz mumkin.

`npm install`, Git, Docker, Wrangler, Cloudflare hisobi yoki API kaliti bu yo‘l uchun kerak emas. `original/app/studio.html` ni alohida ochsangiz, API va saqlash ishlamaydi.

**Terminalni afzal ko‘rsangiz**, `start-windows.cmd` turgan papkaning manzil satriga `powershell` yozib Enter bosing. Quyidagi buyruq brauzerni avtomatik ochmasdan xuddi shu serverni ishga tushiradi.

```powershell
node .\self-host\server.mjs
```

Brauzerda server bergan manzilni oching. Bir vaqtning o‘zida ikkala usulni ishlatmang. Serverni to‘xtatish uchun ishlarni saqlab, terminalda **Ctrl+C** ni bosing. Windows tasdiqlashni so‘rasa, **Y** va Enter bosing. Keyingi safar shu papkadagi `start-windows.cmd` yetarli.

## 2. Noutbuk qanday qilib serverga aylanadi?

Brauzer HTTP so‘rovlarini o‘z kompyuteringizdagi Node.js jarayoniga yuboradi. Server asl HTML, CSS, JavaScript, kitob, audio va test fayllarini uzatadi. Javob yozganingizda asl API ma’lumotni tekshiradi va mahalliy SQLite bazasiga yozadi. `127.0.0.1` shu kompyuterning ichki manzili. `8787` server tinglaydigan port.

Profilga kirish brauzerda saqlanadigan alohida qurilma kalitiga bog‘langan. Xuddi shu ismni boshqa brauzerda yozish yangi profil ochishi mumkin. Brauzer ma’lumotlarini tozalashdan avval zaxira oling. Eski profil saqlanib qolgan bo‘lsa, admin sifatida uni ochishingiz mumkin.

**Admin paneli**

1. Server terminalidagi **Admin kodi** qatorini toping. Bu kodni boshqalarga yubormang.
2. [Mahalliy admin paneli](http://127.0.0.1:8787/#admin) ni ochib **Admin kodi bilan kirish** tugmasini bosing.
3. Terminaldagi kodni kiriting. ChatGPT parolingiz kerak emas. Bitta ishga tushirish uchun kod o‘zgarmaydi. Server qayta ishga tushganda yangi kod beriladi. Admin sessiyasi ko‘pi bilan 8 soat ishlaydi.
4. O‘quvchi qatoridagi **Resurslarni ochish** tugmasini bosing. Bu yerda qilgan o‘zgarishlaringiz o‘sha mahalliy profilga yoziladi.

**Portni o‘zgartirish.** Serverni to‘xtating. Quyidagi ikki buyruqni paket papkasida bajaring. Birinchi buyruq mavjud `.env` faylini almashtirmaydi.

```powershell
if (-not (Test-Path .\.env)) { Copy-Item .\.env.example .\.env }
notepad .\.env
```

`MUTOLAA_PORT=8787` o‘rniga masalan `MUTOLAA_PORT=8899` yozing. Faylni saqlang va serverni qayta oching. Manzil `http://127.0.0.1:8899/` bo‘ladi. Port o‘zgarganda brauzer avvalgi profil kalitini ko‘rmaydi. Avvalgi portga qaytish yoki admin orqali ochish mumkin.

## 3. Ma’lumotlar va zaxira

| Saqlash joyi | Nima bor |
|---|---|
| `original/public` | Statik darslar, Listening audio, SpeakUp, testlar, savollar va interfeys |
| `data/mutolaa.sqlite` | Mahalliy profillar, test natijalari, insholar, versiyalar, xato qaydlari, lug‘at, chunklar, Speaking matnlari va media yozuvlari haqidagi ma’lumot |
| `data/media.sqlite` | Shu serverga saqlangan audio va rasm fayllarining baytlari |
| Brauzer | Qurilma kalitlari, tanlangan profil, ayrim sozlamalar, serverga yetib bormagan mahalliy tahrirlar |

`data` birinchi ishga tushganda yaratiladi. **Arxivda shaxsiy ishlab turgan bazangiz, eski audio yozuvlar va yuklangan rasmlar yo‘q.** ChatGPT Sites’dagi manzil bilan mahalliy manzil o‘rtasida avtomatik sinxronlash mavjud emas.

**Vocabulary’ni ko‘chirish.** [Saytdagi Vocabulary](https://mutolaa-reading-studio.craftyloom37.chatgpt.site/#vocabulary) sahifasida kerakli profilni tanlang va **Nusxa olish** ni bosing. Yuklangan `mutolaa-vocabulary.json` faylini mahalliy saytda **Vocabulary → Nusxadan tiklash** orqali tanlang. Boshqa profil uchun alohida takrorlang. Bu funksiya aynan lug‘atga tegishli. Asl serverdagi insholar va ovozli yozuvlar alohida saqlanadi.

**Zaxira olish**

1. Barcha tahrirlarni saqlang. Matnlar uchun **Profilga saqlandi** yozuvini kuting, audio yozuvlarni ham saqlang. Serverni **Ctrl+C** bilan to‘xtating.
2. `backup-windows.cmd` ni ishga tushiring. Muqobil buyruq — `node .\self-host\backup.mjs`.
3. `backups` ichida yangi sanali papka paydo bo‘ladi. Undagi ikkita bazaning yaxlitligi tekshiriladi. Ikkalasini ham `SHA256SUMS.txt` bilan birga boshqa ishonchli diskka nusxalang. Nusxa shifrlanmagan. Brauzerda qolgan, serverga yozilmagan o‘zgarishlar unga kirmaydi.

**Zaxiradan tiklash**

1. Serverni to‘xtating. Eski dastur va `data` papkasini o‘z joyida qoldiring.
2. ZIP ni boshqa, yangi papkaga oching. Serverni hali ishga tushirmang. `start-windows.cmd` yonida `data` papkasini yarating.
3. Bir xil sanali zaxiradagi `mutolaa.sqlite` va `media.sqlite` fayllarini o‘sha `data` ichiga joylang. Ikkalasi yonma-yon turishi kerak.
4. Yangi papkadan serverni ishga tushiring. O‘sha brauzer, profil va portdan foydalaning. Boshqa qurilmada admin orqali **Resurslarni ochish** ni tekshiring. Insho, matn, rasm va yozuvlarni tekshirmaguningizcha eski papkani saqlang.

**Avvalgi v15 zaxirasi mavjud bo‘lsa.** Bu ixtiyoriy imkoniyat faqat oldingi `Mutolaa-private.zip` dagi aniq eski nusxa uchun. U v18 dagi joriy shaxsiy ma’lumotlarni o‘z ichiga olmaydi. Oldin mahalliy variantda ishlagan bo‘lsangiz, zaxiradagi ikki bazani yuqoridagi tartibda tiklash afzal. v15 uchun avvalgi alohida arxivni ochib, yangi va hali ishga tushmagan paket papkasida quyidagi buyruqdan foydalanish mumkin. Oxirgi yo‘lni `complete.json` va `partial.json` turgan papkaga moslang.

```powershell
node .\self-host\restore.mjs "C:\Mutolaa\Mutolaa-private"
```

Bu importer faqat mos, to‘liq qatorlarni oladi, yarim matnlar va mavjud bo‘lmagan media fayllarini tiklamaydi. Bo‘sh bo‘lmagan mahalliy bazaga oddiy importni rad etadi. Tiklangan profillarni **Admin paneli** orqali tekshiring. `restore.mjs` yangi mahalliy `backup-windows.cmd` nusxalariga kerak emas.

## 4. Boshqa qurilmadan foydalanish

Oddiy sozlamada sayt faqat shu noutbukda ishlaydi. Telefoningizdagi `127.0.0.1` telefonning o‘zini bildiradi. Noutbuk uyquga ketsa, o‘chsa yoki terminal yopilsa, server ishlamaydi. Bu to‘plam internetdagi ommaviy hosting uchun sozlanmagan. Routerda 8787 portini tashqi internetga ochmang.

Agar ikkinchi shaxsiy kompyuteringizdan noutbukingizga oldindan ishonchli SSH kirish sozlangan bo‘lsa, lokal portni yo‘naltirish mumkin. Noutbukda Mutolaa ishlab tursin. Ikkinchi kompyuterda `USERNAME` va `LAPTOP_IP` o‘rniga noutbukdagi hisobingiz va o‘sha tarmoqdagi haqiqiy IP manzilni qo‘ying.

```powershell
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8787:127.0.0.1:8787 USERNAME@LAPTOP_IP
```

SSH serverining kalit izini tekshiring. Ikkinchi kompyuterda port bo‘sh bo‘lishi va SSH buyrug‘i ishlab turishi kerak. O‘sha kompyuterda `http://127.0.0.1:8787/` ni oching. `Ctrl+C` tunnelni uzadi. Bu ixtiyoriy usul alohida SSH xizmatini talab qiladi. Telefon va internet uchun sayt manzilini ushbu paket avtomatik yaratmaydi. Ommaviy nashr uchun HTTPS, foydalanuvchini ishonchli tekshirish, sessiya himoyasi, so‘rov va saqlash limitlari hamda himoyalangan server kerak.

## 5. Muammolarni hal qilish

| Belgisi | Tekshiring |
|---|---|
| `node` topilmadi | MSI o‘rnatilganini tekshiring. PowerShell’ni qayta oching. `where.exe node` va `node --version` ni bajaring. |
| Oyna darhol yopildi | Fayllarni ZIP dan to‘liq oching. PowerShell’da `node .\self-host\server.mjs` buyrug‘i bilan xabarni o‘qing. |
| `EADDRINUSE` yoki «port band» | Avvalgi oynani tekshiring. Zarur bo‘lsa, yuqorida ko‘rsatilganidek boshqa port tanlang. |
| Brauzerda `403` | Server ko‘rsatgan to‘liq manzilni kiriting. `localhost` yoki tarmoq IP manziliga bu paket ruxsat bermaydi. |
| `ERR_CONNECTION_REFUSED` | Terminal ochiqligini, portni, manzil `http://` dan boshlanganini tekshiring. |
| Profil bo‘sh ko‘rinyapti | Eski port va brauzer profilini tekshiring. Keyin admin panelidan qidiring. Bir xil ism bir xil hisob ekanini bildirmaydi. |
| Mikrofon ishlamayapti | Brauzerda mahalliy manzilga mikrofon ruxsatini bering. Windows’da **Privacy & security → Microphone** bo‘limini tekshiring. |
| AI tahriri ishlamayapti | Brauzer modeli yoki internet kerak bo‘lishi mumkin. Matnni yozish, qo‘lda tahrirlash va versiyalash mahalliy ishlaydi. |
| O‘zgarish saqlanmadi | Yozish huquqi va bo‘sh diskni tekshiring. Serverni yopishdan oldin profilga saqlanishini kuting. |

## 6. Kodni o‘rganish va tekshirish

`original` o‘zgartirilmagan manba nusxasi. Kodga tajriba qilishdan oldin ZIP ni saqlab qo‘ying. `self-host` — ushbu paketga qo‘shilgan moslashtiruvchi kod. Faqat mahalliy admin sahifasida uchta yozuv xizmat paytida o‘zbekcha kod bilan kirish matniga moslashtiriladi. Diskdagi asl fayl o‘zgarmaydi.

| Qayerdan boshlash | Nima qiladi |
|---|---|
| `original/app/studio.html`, `original/public/js/main.js` | Sahifa qobig‘i, menyu va bo‘limlar |
| `original/public/js/speaking-sample.js` | Speaking uchun Text sample kiritish va saqlash |
| `original/public/js/writing.js`, `original/public/js/vocab-notebook.js` | Writing va Vocabulary interfeyslari |
| `original/app/api`, `original/lib` | Olti API yo‘li, profillar, ruxsatlar, tekshiruv va saqlash mantig‘i |
| `original/db/schema.ts`, `original/drizzle` | Jadval ta’riflari va to‘rtta migratsiya |
| `self-host/server.mjs`, `self-host/storage.mjs` | Mahalliy HTTP serveri, admin sessiyasi va SQLite |
| `EXPORT-REPORT.md`, `DIRECTORY-TREE.txt` | Eksport chegaralari, xizmatlar xaritasi va fayllar ro‘yxati |

Birinchi mashq sifatida ishchi nusxadagi `original/public/js/speaking-sample.js` faylidan `Javobingizni ingliz tilida yozing…` matnini toping. Uni o‘zgartirib saqlang. Speaking sahifasini `Ctrl+F5` bilan yangilang. Mavjud frontend fayllar o‘zgarsa brauzerni yangilang. Yangi fayl qo‘shsangiz yoki server kodini tahrirlasangiz serverni qayta ishga tushiring. Bu o‘zgarishlar Sites’dagi sahifaga yuborilmaydi.

O‘zgartirishdan **oldin** `check-windows.cmd` orqali fayl nazorat summalari va mahalliy sinovlarni tekshiring. Kod o‘zgartirilgach eski summa mos kelmasligi tabiiy. Qo‘lda tekshirish uchun paketning bosh papkasida quyidagilarni bajaring.

```powershell
node .\self-host\verify.mjs
node --test "self-host/*.test.mjs"
Push-Location .\original
node --test "test/*.test.mjs"
Pop-Location
```

**Manbalar** · [Node.js 24 yuklamalari](https://nodejs.org/dist/latest-v24.x/) · [Node.js SQLite](https://nodejs.org/api/sqlite.html) · [Microsoft OpenSSH](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse) · [SSH –L](https://man.openbsd.org/ssh.1)
