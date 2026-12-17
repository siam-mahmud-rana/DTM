# DTM — Debate Tournament Manager: সম্পূর্ণ সেটআপ গাইড (বাংলা)

এই প্রজেক্টে শুধু **HTML + CSS + Vanilla JavaScript** এবং **Supabase** (ডাটাবেস + লগইন) ব্যবহার হয়েছে। কোনো ফ্রেমওয়ার্ক বা বিল্ড টুল লাগে না। Vercel-এ সরাসরি ডিপ্লয় করা যায়।

> ⚠️ **নিরাপত্তা:** ফ্রন্টএন্ডে শুধু `anon / publishable` কী ব্যবহার করবেন। `service_role` কী **কখনোই** এই প্রজেক্টের কোনো ফাইলে, GitHub-এ বা Vercel-এর ভেরিয়েবলে দেবেন না।

---

## ১. ZIP ফাইল এক্সট্র্যাক্ট করুন

ZIP আনজিপ করলে নিচের ফোল্ডার পাবেন:

```
admin.html  display.html  index.html  404.html
assets/ (css, js, img)
supabase/migrations/001…005 + DTM-complete-migration.sql
docs/SETUP-BN.md   scripts/build-config.mjs
vercel.json  package.json  .env.example  tests/
```

## ২. Supabase প্রজেক্ট তৈরি

1. https://supabase.com এ লগইন করে **New project** চাপুন।
2. নাম দিন (যেমন `dtm`), একটি শক্তিশালী Database Password দিন, কাছের Region বেছে নিন।
3. প্রজেক্ট তৈরি হওয়া পর্যন্ত অপেক্ষা করুন।

## ৩. SQL মাইগ্রেশন চালান

**SQL Editor → New query** খুলে নিচের ফাইলগুলো **ক্রমানুসারে** পেস্ট করে **Run** দিন:

| ক্রম | ফাইল | কাজ |
|---|---|---|
| 1 | `001_schema.sql` | সব টেবিল, কনস্ট্রেইন্ট, ইনডেক্স, ট্রিগার (কনফ্লিক্ট প্রতিরোধসহ) |
| 2 | `002_rls.sql` | Row Level Security ও অ্যাক্সেস নিয়ম |
| 3 | `003_storage.sql` | লোগো আপলোডের জন্য `branding` বাকেট |
| 4 | `004_realtime.sql` | স্মার্টবোর্ড লাইভ আপডেট |
| 5 | `005_first_admin.sql` | অ্যাডমিন সংক্রান্ত সহায়ক স্ক্রিপ্ট |

**শর্টকাট:** শুধু `supabase/DTM-complete-migration.sql` একবারে পেস্ট করে Run দিলেও হবে (এতে ১–৫ সব আছে)। স্ক্রিপ্টগুলো একাধিকবার চালালেও সমস্যা হয় না।

## ৪. লগইন (Auth) সেটিংস

1. **Authentication → Providers → Email** চালু আছে কিনা দেখুন।
2. দ্রুত শুরু করতে: **Authentication → Sign In / Providers → Email → "Confirm email"** বন্ধ করুন। (চালু রাখলে সাইন-আপের পর ইমেইলের লিংকে ক্লিক করে নিশ্চিত করতে হবে।)
3. **Authentication → URL Configuration** এ **Site URL** হিসেবে আপনার Vercel ডোমেইন দিন (ডিপ্লয়ের পর)।

## ৫. কী (Key) বসান

**Project Settings → API** থেকে দুটি মান নিন: **Project URL** এবং **anon / publishable key**।

**পদ্ধতি ক — ফাইলে বসানো (সবচেয়ে সহজ):** `assets/js/config.js` খুলে লিখুন:

```js
window.DTM_CONFIG = {
  SUPABASE_URL: "https://আপনার-প্রজেক্ট.supabase.co",
  SUPABASE_ANON_KEY: "আপনার-anon-key",
  SUPABASE_JS_VERSION: "2.57.4"
};
```

**পদ্ধতি খ — Vercel Environment Variables:** `config.js` ফাঁকা রেখে Vercel-এ `SUPABASE_URL` ও `SUPABASE_ANON_KEY` ভেরিয়েবল দিন; বিল্ডের সময় `scripts/build-config.mjs` নিজেই `config.js` তৈরি করবে (service_role কী দিলে বিল্ড বন্ধ হয়ে যাবে)।

## ৬. প্রথম অ্যাডমিন

1. সাইটের `index.html` খুলুন → **Sign up (নতুন অ্যাকাউন্ট)** ট্যাবে ইমেইল ও পাসওয়ার্ড দিন।
2. **প্রথম অ্যাকাউন্টটি নিজে থেকেই Admin** হয়। পরের অ্যাকাউন্টগুলো `viewer` — তারা অ্যাডমিন প্যানেলে ঢুকতে পারবে না।
3. আরেকজনকে অ্যাডমিন করতে SQL Editor-এ চালান:

```sql
update public.profiles set role = 'admin' where email = 'name@example.com';
```

> নিরাপত্তার জন্য প্রথম অ্যাডমিন তৈরি হলে সাইন-আপ ব্যবহার সীমিত রাখুন (Supabase → Authentication → Sign In / Providers → "Allow new users to sign up" বন্ধ করা যায়)।

## ৭. GitHub ও Vercel-এ ডিপ্লয়

1. GitHub-এ নতুন Repository খুলে প্রজেক্ট ফাইলগুলো আপলোড/পুশ করুন:
   ```bash
   git init && git add . && git commit -m "DTM" 
   git branch -M main && git remote add origin https://github.com/আপনার/dtm.git && git push -u origin main
   ```
2. https://vercel.com → **Add New → Project** → রিপোজিটরি Import করুন।
3. Framework Preset: **Other**। Build Command ও Output Directory `vercel.json` থেকে স্বয়ংক্রিয় আসবে। (পদ্ধতি খ ব্যবহার করলে Environment Variables যোগ করুন।)
4. **Deploy** চাপুন। ডিপ্লয় শেষে লিংকটি Supabase-এর Site URL-এ বসান।

## ৮. ব্যবহার

### টুর্নামেন্ট তৈরি (Create Tournament)
1. **পর্যায়:** একাধিক পর্যায় থাকলে চেকবক্স টিক দিন → ২ বা ৩ বেছে প্রতিটির নাম দিন।
2. **প্রতিটি পর্যায়ের টিম ও ফরম্যাট:** মোট টিম লিখুন → Automatic/Manual বাছুন।
   - Automatic + জোড় সংখ্যা: Group বা Knockout বাছুন; গ্রুপ সংখ্যা ও টিম/গ্রুপ দিন → গ্রুপ ও টিম স্বয়ংক্রিয় তৈরি, নাম ও গ্রুপ সম্পাদনা করা যায়।
   - Automatic + বিজোড় সংখ্যা: নিজে থেকেই Points Table (সবাই একটি টেবিলে)।
   - Manual: Points Table বা Knockout; গ্রুপের ফর্মে নিজে টিমের নাম লিখুন। মোট টিম ঘোষিত সংখ্যার সমান না হলে সেভ হবে না।
   - Knockout-এ টিম সংখ্যা যাই হোক, bye স্বয়ংক্রিয়ভাবে হিসাব হয়।
3. **Adjudicator:** প্রতি পর্যায়ে কতজন লিখুন বা **Add Adjudicator** চাপুন (নাম বাধ্যতামূলক; প্রতিষ্ঠান ও যোগাযোগ ঐচ্ছিক)।
4. **Venue:** প্রতি পর্যায়ের ভেন্যু দিন।
5. **Match সাজানো:** Automatic (সম্পূর্ণ সূচি ও অ্যাডজুডিকেটর/ভেন্যু স্বয়ংক্রিয়) বা Manual।

একটি পর্যায় শেষ করেই পরেরটির কনফিগারেশন শুরু হয়। প্রতিটি পর্যায়ের টিম, গ্রুপ, বিচারক, ভেন্যু, ম্যাচ ও ফলাফল আলাদা — কখনো মিশে না।

### Match Schedule
রাউন্ড অনুযায়ী ম্যাচ; ড্রপডাউন থেকে বিচারক ও ভেন্যু বদলানো যায়। যে বিচারক/ভেন্যু একই সময়ে ব্যস্ত তা বন্ধ (disabled) দেখায়। Manual মোডে Round, Team 1, Team 2, Adjudicator, Venue বেছে ম্যাচ যোগ হয়; কনফ্লিক্ট থাকলে সেভের আগেই ত্রুটি দেখায়। ভেন্যু কম থাকলে একই রাউন্ড একাধিক সেশনে ভাগ হয়।

### Round Result Entry
১. বিজয়ী নির্বাচন → ২. স্কোর দিন (বেশি স্কোরকারী স্বয়ংক্রিয় নির্বাচিত হয়) → ৩. **Save Results** → ৪. **NEXT ROUND**। সেভ করলে পয়েন্ট টেবিল তখনই আপডেট হয়; পুরোনো ফল সংশোধনও করা যায়। Knockout-এ বিজয়ী পরের রাউন্ডে নিজে থেকে চলে যায়।

### Points Table
Position, Team, Played, Won, Lost, Points (জয় = ২, হার = ০; সমান হলে জয় → স্কোর পার্থক্য → মোট স্কোর)। প্রতি গ্রুপের আলাদা টেবিল।

### Public Smartboard
`display.html?t=<টুর্নামেন্ট-আইডি>` — প্রজেক্টরে খুলুন (অ্যাডমিন প্যানেলের **Public Smartboard** সেকশনে লিংক ও কপি বাটন আছে)। ১ পর্যায় = ১ কলাম, ২ পর্যায় = পাশাপাশি ২ কলাম, ৩ পর্যায় = ৩ কলাম। লাইভ আপডেট হয় (Realtime + প্রতি ২০ সেকেন্ডে রিফ্রেশ)। পূর্ণ পর্দার বাটন আছে। শুধু **Public** টুর্নামেন্ট ও জনসাধারণের জন্য নিরাপদ তথ্য দেখা যায়; বিচারক/ভেন্যুর তথ্য গোপন থাকে।

### 🎨 Branding & Theme (লোগো ও থিম)
অ্যাডমিন প্যানেলের নতুন সেকশন:
- **লোগো আপলোড** (PNG/JPG/WebP, সর্বোচ্চ ২ MB) — গাঢ় ও হালকা ব্যাকগ্রাউন্ডের জন্য আলাদা লোগো দেওয়া যায়।
- **নাম, ট্যাগলাইন, স্মার্টবোর্ডের শিরোনাম** পরিবর্তন।
- **থিম:** ৬টি প্রিসেট (HACDC নেভি-গোল্ড ডিফল্ট, Royal, Emerald, Crimson, Slate, Light) অথবা নিজের ব্যাকগ্রাউন্ড/অ্যাকসেন্ট রং (hex বা কালার পিকার), ফন্ট ও কোণের গোলাকার ভাব।
- লাইভ প্রিভিউ ও কনট্রাস্ট (পড়ার যোগ্যতা) সতর্কতা; **Save** করলে অ্যাডমিন, লগইন ও পাবলিক স্মার্টবোর্ড — সব পেজে প্রযোজ্য হয়।
- **Reset theme / Reset everything** দিয়ে ডিফল্টে ফেরা যায়।

## ৯. সমস্যা সমাধান

| সমস্যা | সমাধান |
|---|---|
| "Supabase is not configured" | `assets/js/config.js` এ URL ও anon key বসান |
| সাইন-আপের পর ঢুকতে পারছি না | Email confirm চালু থাকলে মেইলের লিংকে নিশ্চিত করুন, অথবা Confirm email বন্ধ করুন |
| "Admin only" দেখাচ্ছে | প্রথম অ্যাকাউন্টই অ্যাডমিন; অন্যদের জন্য §৬ এর SQL চালান |
| স্মার্টবোর্ড ফাঁকা | টুর্নামেন্ট Public কিনা দেখুন (Competition Setup সেকশনে Public করুন) এবং `004` মাইগ্রেশন চালানো হয়েছে কিনা দেখুন |
| লোগো আপলোড ব্যর্থ | `003_storage.sql` চালানো হয়েছে কিনা ও ফাইল ২ MB এর কম কিনা দেখুন |
| মাইগ্রেশনে ত্রুটি | `001` থেকে ক্রমানুসারে চালান, বা `DTM-complete-migration.sql` একবারে চালান |

## ১০. টেস্ট চালানো (ঐচ্ছিক)

```bash
node tests/logic.test.js     # শিডিউলিং, কনফ্লিক্ট, পয়েন্ট টেবিল
node tests/theme.test.js     # থিম ইঞ্জিন ও কনট্রাস্ট
python3 tests/e2e.py         # ব্রাউজার e2e (Playwright লাগে)
psql -f tests/sql_test.sql   # ডাটাবেস নিয়ম (লোকাল Postgres-এ)
```
