# Mutolaa v18 · Shaxsiy HTTPS server

Internet uchun qo‘shilgan server asl ilovani faqat ichki manzilda ishlatadi. Tashqi so‘rovlarni `cloud.mjs` qabul qiladi. **Sayt hammaga ochiq:** havolani bilgan har kim kodsiz kirib, profil yaratadi, o‘qish materiallari va audiolardan foydalanadi. Shaxsiy kod faqat admin panelini himoyalaydi. Kod egasi **barcha profillarning administratori** bo‘ladi. Uni o‘quvchilarga bermang. Har bir brauzer o‘z profil kalitini alohida saqlaydi. Boshqa qurilmadan avvalgi profilni ochish uchun **Admin paneli → Resurslarni ochish** ni tanlang.

## Railway

1. Railway’da shaxsiy GitHub hisobingizni ulang. Faqat `F1rdavs04/mutolaa` repozitoriysiga kirish huquqini tanlang. Tarif va bo‘sh limitlarni tekshiring.
2. Bitta xizmat yarating. Manba sifatida shu repozitoriyning `main` tarmog‘ini tanlang. Loyiha ildizidagi `Dockerfile` avtomatik topiladi. Alohida build yoki start buyrug‘i kerak emas.
3. Shu xizmatga **Volume** ulang va uni `/data` manziliga biriktiring. Bitta nusxada ishlating. SQLite bazalari va profil fayllari shu diskka yoziladi. Diskni o‘chirish yoki boshqa, bo‘sh diskni ulash ma’lumotlaringizga kirishni yo‘qotishi mumkin.
4. Xizmatning **Variables** bo‘limida `MUTOLAA_ACCESS_KEY` nomi bilan parol menejerida yaratilgan kamida 32 ta tasodifiy harf va raqamdan iborat maxfiy kodni saqlang. Kodni repozitoriyga, URL yoki chatga yozmang. Uni faqat o‘zingiz ishlating.
5. **Networking → Public Networking → Generate Domain** orqali domen oling. Port avtomatik tanlanadi. Portni qo‘lda belgilasangiz, `PORT` o‘zgaruvchisini ham o‘sha raqamga tenglang. Tekshiruv uchun `/healthz` yo‘lini tanlang. Sozlamalarni saqlang va deploy qiling.
6. HTTPS havolani oching. Profil yarating, sinov inshosi yozing va kichik audio yozuvni saqlang. Xizmatni qayta ishga tushirgach, ikkala yozuvni qayta ochib ko‘ring. Admin paneli uchun `/signin-with-chatgpt` manzilida kirish kodini kiriting.

`RAILWAY_PUBLIC_DOMAIN` va `RAILWAY_VOLUME_MOUNT_PATH` qiymatlarini Railway beradi. Maxsus domen uchun `MUTOLAA_HOST` ga faqat domen nomini yozing. Domen, doimiy disk yoki maxfiy kod berilmagan bo‘lsa, server ishga tushmaydi. Bu vaqtinchalik diskka yozib yuborishdan saqlaydi. Bo‘sh loyiha dastlabki sozlamalar kiritilguncha xato ko‘rsatishi mumkin.

**Hajm va foydalanish.** Tarifdagi trafik va hajm limitini tekshirib turing. Diskni ayniqsa ovozli yozuvlar tez to‘ldirishi mumkin. Muhim o‘zgarishlardan oldin ikkala SQLite bazasi uchun birgalikda zaxira oling. Xizmatning eski ChatGPT Sites sayti yoki uy kompyuteringiz bilan avtomatik sinxronlashuvi yo‘q.

**Xavfsizlik.** Admin seansi yetti kun amal qiladi. **Mening profilim → Kabinetdan chiqish** tugmasi brauzerdagi admin seansini o‘chiradi. Hamma qurilmalarni chiqarish uchun maxfiy kodni xizmat sozlamalarida almashtiring va qayta deploy qiling. Umumiy kompyuterdan foydalansangiz, maxfiy brauzer oynasini tanlang va ishingiz tugagach oynani yoping.

## Boshqa Docker serveri

Node.js 24 ishlatadigan konteynerni faqat ishonchli HTTPS proksi ortida ishga tushiring. Proksi tashqi manzilni `Host` sarlavhasida saqlashi, `X-Forwarded-Proto` qiymatini `https` ga va `X-Real-IP` ni haqiqiy mijoz manziliga o‘zi o‘rnatishi kerak. Ichki HTTP portini internetga ochmang. `MUTOLAA_HOST`, `MUTOLAA_ACCESS_KEY` va `MUTOLAA_DATA_DIR=/data` o‘zgaruvchilarini sozlang va `/data` ga doimiy disk ulang. Standart port 8080.

## Tekshiruv

Node.js 24 bilan loyiha ildizida ishga tushiring.

```sh
node self-host/verify.mjs
node --test "self-host/*.test.mjs" "original/test/*.test.mjs" cloud.test.mjs
```

Asl Windows nusxasini ochish bo‘yicha yo‘riqnoma [README.md](README.md) ichida. Internet uchun qo‘shilgan fayllar Windows ishga tushirish tartibini o‘zgartirmaydi.
