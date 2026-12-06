# الشروق فيوتشر — نشر الموقع على VPS (Ubuntu 24.04) بفرونت وباك منفصلين

ثلاثة فولدرات مستقلة، كل واحد له `docker-compose.yml` و`.env` وسكربت نشر خاص به:

| الفولدر | المحتوى | يُنشر لوحده |
|---|---|---|
| `backend/` | **ASP.NET Core Web API** (.NET 10) + **PostgreSQL 17** + تخزين الملفات | `bash scripts/deploy.sh` |
| `frontend/` | **Next.js 15** (عربي/إنجليزي، فاتح/داكن) | `bash scripts/deploy.sh` |
| `proxy/` | **Caddy**: HTTPS تلقائي ويوزّع الطلبات | `docker compose up -d` |

```
المتصفح ──► Caddy (80/443)
              ├── /api/*  ──► backend: ASP.NET Core API ──► PostgreSQL
              └── الباقي  ──► frontend: Next.js (بيكلّم الـ API عبر شبكة Docker "elshorouk")
```

الفولدرات بتتكلّم مع بعض عبر شبكة Docker مشتركة اسمها `elshorouk`. قاعدة البيانات على شبكة خاصة بالباك فقط، ومش مكشوفة للإنترنت.
تقدر ترفع كل فولدر كـ repo منفصل على GitHub (أو تسيبهم في repo واحد)، وتحدّث الفرونت من غير ما تلمس الباك والعكس.

> الإيميل بيتبعت عن طريق **Brevo SMTP**.

---

## 1) المتطلبات
- VPS **Ubuntu 24.04** (الأفضل 2 GB RAM).
- دومين (Namecheap ← Advanced DNS): سجل **A** باسم `@` (وكمان `www` لو عايز) يشاور على IP الـ VPS. للتجربة بدون دومين استخدم `DOMAIN=:80` وادخل بالـ IP.

## 2) تجهيز السيرفر (مرة واحدة)
```bash
ssh root@YOUR_SERVER_IP
apt-get update && apt-get install -y git
git clone https://github.com/adham-hashem/elshorouk-future-web.git /opt/src
mkdir -p /opt/elshorouk && cp -r /opt/src/vps/. /opt/elshorouk/     # لو الفولدرات في repo واحد
cd /opt/elshorouk
bash scripts/setup-vps.sh      # Docker + جدار ناري (SSH/80/443) + swap + شبكة elshorouk
```
> لو رفعت كل فولدر في repo لوحده: `git clone` للـ backend في `/opt/elshorouk/backend` وللـ frontend في `/opt/elshorouk/frontend` وللـ proxy في `/opt/elshorouk/proxy`.

## 3) الباك إند (API + قاعدة البيانات)
```bash
cd /opt/elshorouk/backend
cp .env.example .env && nano .env
bash scripts/deploy.sh
```
قيم `.env` المهمة: `SITE_URL=https://yourdomain.com`، و`DB_PASSWORD` و`AUTH_SECRET` و`INTERNAL_API_KEY` و`SETUP_SECRET` (كلها `openssl rand -base64 48`)، وبيانات Brevo (الخطوة 6).
الجداول والفهارس والدوال بتتعمل لوحدها أول تشغيل.

## 4) الفرونت إند
```bash
cd /opt/elshorouk/frontend
cp .env.example .env && nano .env      # SITE_URL + نفس INTERNAL_API_KEY بتاع الباك
bash scripts/deploy.sh
```

## 5) البروكسي و HTTPS
```bash
cd /opt/elshorouk/proxy
cp .env.example .env && nano .env      # DOMAIN=yourdomain.com
docker compose up -d
```
افتح `https://yourdomain.com/setup` وأنشئ حساب الأدمن بالـ `SETUP_SECRET`، وبعدين ادخل من `/login`. بعدها غيّر أو احذف `SETUP_SECRET` من `backend/.env` ثم `docker compose up -d elshorouk-api`.

## 6) الإيميل عبر Brevo
1. سجّل في [brevo.com](https://www.brevo.com) (المجاني ≈ 300 إيميل/يوم).
2. **Senders, Domains → Domains**: أضف دومينك وحط سجلات DNS (DKIM / DMARC / كود Brevo) في Namecheap ← Advanced DNS ثم Authenticate. من غيرها الإيميلات هتروح سبام.
3. **Senders**: أضف `info@yourdomain.com` وفعّله.
4. **SMTP & API ← SMTP ← Generate a new SMTP key**.
5. في `backend/.env`:
   ```
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=<Login من Brevo>
   SMTP_PASS=<SMTP key>
   MAIL_FROM="El Shorouk Future <info@yourdomain.com>"
   ```
6. `cd backend && docker compose up -d elshorouk-api` ثم من لوحة التحكم ← الإعدادات ← **اختبار الإيميل**.

## 7) التحديث لاحقًا
```bash
cd /opt/elshorouk/backend  && git pull && bash scripts/deploy.sh    # لو غيّرت الـ API
cd /opt/elshorouk/frontend && git pull && bash scripts/deploy.sh    # لو غيّرت الواجهة
```
البيانات (قاعدة البيانات والملفات) في Docker volumes ومش بتتأثر.

## 8) النسخ الاحتياطي (من فولدر backend)
```bash
cd /opt/elshorouk/backend
bash scripts/backup.sh
crontab -e     # نسخة يومية 3 فجرًا:
0 3 * * * cd /opt/elshorouk/backend && bash scripts/backup.sh >> backups/backup.log 2>&1
```
بتتحفظ في `backend/backups/` (آخر 14 يوم). **انسخها بعيدًا عن السيرفر.** الاسترجاع: `bash scripts/restore.sh backups/db-....sql.gz backups/uploads-....tar.gz`

## 9) أوامر مفيدة
```bash
docker ps                                   # كل الحاويات
cd /opt/elshorouk/backend  && docker compose logs -f elshorouk-api
cd /opt/elshorouk/frontend && docker compose logs -f elshorouk-web
cd /opt/elshorouk/backend  && docker compose exec db psql -U elshorouk elshorouk
```

## ملاحظات أمان
- الـ `INTERNAL_API_KEY` لازم يكون واحد في `backend/.env` و`frontend/.env`.
- تسجيل الدخول واستعادة كلمة المرور محدودة بـ 10 محاولات/دقيقة لكل زائر.
- الجلسات: كوكي `HttpOnly` + `Secure` (على HTTPS) + توقيع HMAC؛ تغيير كلمة المرور يطرد باقي الأجهزة.
- صور المستندات الخاصة بتتعرض بروابط موقّعة بتنتهي بعد ساعة.

## سيرفر فيه موقع آخر (Caddy موجود على 80/443)
لو فيه Caddy شغال أصلًا (مثل afyvia) **متشغّلش فولدر `proxy/`** (البورتات مشغولة):
1. `docker network create elshorouk` ثم نفّذ الباك والفرونت (الخطوات 3 و4) من غير `setup-vps.sh`.
2. ضم حاوية Caddy الموجودة للشبكة: `docker network connect elshorouk <caddy-container>`، وللدوام أضف في docker-compose بتاعها:
   ```yaml
   services:
     <caddy-service>:
       networks: [default, elshorouk]
   networks:
     elshorouk:
       external: true
   ```
3. الصق محتوى `proxy/shared-caddy-snippet.Caddyfile` في الـ Caddyfile الموجود، وبعدين: `docker exec <caddy-container> caddy reload --config /etc/caddy/Caddyfile`.
4. أسماء حاويات الموقع هنا (`elshorouk-api`, `elshorouk-web`) مقصود إنها مختلفة عشان ما تتعارضش مع `api`/`web` في المواقع الأخرى.
