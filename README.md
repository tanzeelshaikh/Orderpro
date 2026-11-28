# OrderPro (v2.1)

## 1. Server (zaroori)
APK sirf ek "darwaza" hai. App ka asli server aur database online hona chahiye.

1. https://neon.tech par free Postgres banayein, connection string copy karein.
2. https://render.com par "New > Blueprint" se is repo ko jorein (render.yaml maujood hai).
3. Render mein 2 variables daalein:
   - `DATABASE_URL` = Neon wali string
   - `ADMIN_PASSWORD` = apna mazboot password
4. Deploy ke baad address milega, jaise `https://orderpro.onrender.com`.

(Free Render service 15 minute idle rehne par so jati hai, pehli dafa khulne mein ~1 minute lagta hai.)

## 2. APK banana (GitHub Actions)
1. Is poori zip ko repo mein upload karein (ya sirf zip file hi rakh dein).
2. Actions > "Build OrderPro APK" > Run workflow. Optional: server address likh dein.
3. Khatam hone par "OrderPro-APK" artifact download karein, andar `OrderPro.apk` hai.

Server address build mein na dalein to APK pehli dafa khud poochay ga.
App ke andar "More" page par "Server badlein" button se address badal sakte hain.

## Local chalana
```
cp .env.example .env     # DATABASE_URL aur ADMIN_PASSWORD bharein
npm install
npm run db:push
npm run dev
```
