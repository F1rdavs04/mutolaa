# Google bilan kirishni yoqish

Bu ishni sayt egasi bir marta bajaradi. O‘quvchilar faqat **Google bilan kirish** tugmasini bosadi.

## 1. Google’dan kalit olish

1. [Google Cloud Console](https://console.cloud.google.com/) ga kiring va yangi loyiha yarating (masalan, `Mutolaa`).
2. **Google Auth Platform** bo‘limini oching, ilova nomi va aloqa emailini kiriting. Foydalanuvchi turi (Audience): **External**.
3. **Audience** sahifasida **Publish app** ni bosing. Aks holda faqat siz qo‘lda qo‘shgan test foydalanuvchilar kira oladi.
4. **Clients → Create client → Web application** ni tanlang. **Authorized redirect URIs** ga ikkala manzilni qo‘shing:
   - `http://127.0.0.1:8787/auth/google/callback` (kompyuteringiz uchun)
   - `https://SAYT-DOMENI/auth/google/callback` (internetdagi sayt uchun, o‘z domeningizni yozing)
5. **Client ID** va **Client secret** ni saqlab oling. Secret’ni hech kimga yubormang, GitHub’ga yoki chatga yozmang.

## 2. Kompyuterda yoqish

`.env.example` dan `.env` nomli nusxa oling (u GitHub’ga chiqmaydi) va ikki qatorni to‘ldiring:

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

Serverni qayta ishga tushiring. Terminalda `Google yoqilgan` chiqadi. Bu ikki qiymat bo‘lmasa, kompyuterdagi nusxa avvalgidek ism bilan ochiladi.

## 3. Railway’da yoqish

**Variables** bo‘limiga `GOOGLE_CLIENT_ID` va `GOOGLE_CLIENT_SECRET` ni qo‘shing. **Buni yangi kodni deploy qilishdan oldin bajaring:** ular bo‘lmasa, internetdagi server ataylab ishga tushmaydi.

## Bilish kerak

- Google’dan faqat ism-familiya so‘raladi. Email so‘ralmaydi va saqlanmaydi. O‘quvchi ismini profilida o‘zgartirishi mumkin.
- Avval ism bilan ochilgan profil shu qurilmada saqlangan bo‘lsa, o‘quvchi Google bilan kirgach uni o‘z hisobiga bog‘lashi mumkin.
- Kirish 30 kun saqlanadi. `GOOGLE_CLIENT_SECRET` almashtirilsa, hamma qaytadan kiradi, ma’lumotlar yo‘qolmaydi.
- Admin paneliga avvalgidek alohida kod bilan kiriladi.
