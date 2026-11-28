# 🚗 HybridRadar GE — სრული უფასო დაყენების გზამკვლევი (დამწყებთათვის)

ეს ინსტრუქცია შექმნილია ისე, რომ **პროგრამირების არანაირი გამოცდილება არ დაგჭირდეთ**.  
მთელი სისტემა მუშაობს **100% უფასოდ** — სერვერების დაქირავებისა და ბარათის მიბმის გარეშე!

---

## ⚡ როგორ მუშაობს სისტემა?

1. **GitHub Actions (უფასო ავტომატიზაცია):** ყოველ 30 წუთში ავტომატურად ამოწმებს **MyAuto.ge**-ს.
2. **Python სკრაპერი + განბაჟების კალკულატორი:** ფილტრავს მხოლოდ თქვენს შერჩეულ ჰიბრიდებს (`≤ $11,000`, ან `$11,500`-მდე თუ AI ქულა `≥ 8.5`), ავტომატურად ითვლის განბაჟებას.
3. **Google Gemini AI (უფასო):** კითხულობს განცხადებას, ამოწმებს რისკებს (აირბაგი, გარბენი, ბატარეა, VIN) და უწერს 1-დან 10-მდე ქულას ქართულად.
4. **Telegram ბოტი (უფასო):** კარგი შეთავაზების ან ფასდაკლების პოვნისთანავე გიგზავნით ფოტოსა და შეფასებას Telegram-ში.
5. **Supabase + Vercel (უფასო):** ინახავს მანქანებს და აჩვენებს ლამაზ Dark-Mode ვებ-პანელზე (ტელეფონიდანაც გაიხსნება).

---

## 👀 ნაბიჯი 0: სწრაფი გადახედვა (დემო რეჟიმი — კოდისა და გასაღებების გარეშე)

სანამ გასაღებებს აიღებთ, უკვე შეგიძლიათ ნახოთ ვებ-პანელი თქვენს კომპიუტერში:

1. გახსენით PowerShell ან Command Prompt და ჩაწერეთ:
   ```powershell
   cd D:\autocheck\web
   npm.cmd run dev
   ```
2. გახსენით ბრაუზერში: **http://localhost:5173**
3. საიტი ავტომატურად ჩაირთვება **დემო რეჟიმში** რეალისტური ქართული მანქანებით — შეგიძლიათ გამოსცადოთ ფილტრები, ფავორიტები და შედარება!

---

## 🗄️ ნაბიჯი 1: უფასო მონაცემთა ბაზა (Supabase) — ~3 წუთი

1. შედით საიტზე: **https://supabase.com** და დააჭირეთ **Start your project** (შედით GitHub-ით ან Google-ით).
2. დააჭირეთ **New Project**:
   - **Name:** `hybrid-radar-ge`
   - **Database Password:** მოიფიქრეთ ნებისმიერი პაროლი (ჩაიწერეთ).
   - **Region:** აირჩიეთ `Central EU (Frankfurt)` (ყველაზე სწრაფია საქართველოსთვის).
   - დააჭირეთ **Create new project** და დაელოდეთ 1-2 წუთი.
3. მარცხენა მენიუში დააჭირეთ **SQL Editor** → **+ New query**.
4. გახსენით თქვენს კომპიუტერში ფაილი `D:\autocheck\supabase_schema.sql`, დააკოპირეთ მთლიანი ტექსტი, ჩასვით Supabase-ის SQL Editor-ში და დააჭირეთ მწვანე ღილაკს **Run**.  
   *(ქვემოთ უნდა დაიწეროს `Success. No rows returned` — ეს ნიშნავს, რომ ცხრილები შეიქმნა!)*
5. ახლა აიღეთ 3 მნიშვნელოვანი გასაღები:
   - მარცხენა მენიუში დააჭირეთ **Project Settings** (კბილანას აიქონი ქვემოთ) → **API**.
   - ამოიწერეთ:
     1. **`Project URL`** → ეს არის თქვენი `SUPABASE_URL` (მაგ: `https://xyz123.supabase.co`)
     2. **`anon` / `public`** გასაღები → ეს არის `VITE_SUPABASE_ANON_KEY` (ვებ-საიტისთვის)
     3. **`service_role` / `secret`** გასაღები (დააჭირეთ *Reveal*) → ეს არის `SUPABASE_SERVICE_KEY` (მხოლოდ სკრაპერისთვის — არავის გაუზიაროთ!)

---

## 🤖 ნაბიჯი 2: უფასო Gemini AI გასაღები — ~1 წუთი

1. შედით საიტზე: **https://aistudio.google.com/apikey** (შედით თქვენი Google / Gmail ანგარიშით).
2. დააჭირეთ **Create API key**.
3. დააკოპირეთ მიღებული გასაღები (იწყება `AIzaSy...`).  
   → ეს არის თქვენი `GEMINI_API_KEY`.

*(Gemini 2.5 Flash Free Tier სრულიად საკმარისია დღეში ასობით მანქანის შესაფასებლად უფასოდ.)*

---

## 📲 ნაბიჯი 3: უფასო Telegram ბოტი — ~2 წუთი

### 3.1 შექმენით ბოტი (`TELEGRAM_BOT_TOKEN`):
1. Telegram-ში მოძებნეთ ოფიციალური ბოტი **`@BotFather`** (ლურჯი ნიშნით) და დააჭირეთ **Start**.
2. მიწერეთ ბრძანება: `/newbot`
3. სახელად მიწერეთ მაგალითად: `HybridRadar GE`
4. Username-ად მიწერეთ უნიკალური სახელი, რომელიც მთავრდება `bot`-ზე, მაგალითად: `my_hybrid_radar_ge_bot`
5. `@BotFather` გამოგიგზავნით გრძელ ტოკენს (მაგ: `7123456789:AAHxxxxxxx...`).  
   → ეს არის თქვენი `TELEGRAM_BOT_TOKEN`.
6. **ძალიან მნიშვნელოვანი:** დააჭირეთ თქვენი ახალი ბოტის ლინკს (`t.me/my_hybrid_radar_ge_bot`) და დააჭირეთ **Start**! *(თუ Start-ს არ დააჭერთ, ბოტს შეტყობინების გამოგზავნის უფლება არ ექნება.)*

### 3.2 გაიგეთ თქვენი Chat ID (`TELEGRAM_CHAT_ID`):
1. Telegram-ში მოძებნეთ **`@userinfobot`** და დააჭირეთ **Start**.
2. ბოტი მოგწერთ თქვენს **`Id`**-ს (მხოლოდ ციფრები, მაგ: `512345678`).  
   → ეს არის თქვენი `TELEGRAM_CHAT_ID`.

---

## ☁️ ნაბიჯი 4: ატვირთეთ GitHub-ზე და ჩართეთ 24/7 ავტომატიზაცია — ~3 წუთი

1. შედით **https://github.com** (შექმენით უფასო ანგარიში თუ არ გაქვთ).
2. დააჭირეთ **+** (ზედა მარჯვენა კუთხეში) → **New repository**.
   - **Repository name:** `hybrid-radar-ge`
   - აირჩიეთ **Public** *(Public რეპოზიტორზე GitHub Actions სრულიად შეუზღუდავი და 100% უფასოა! თქვენი გასაღებები მაინც დაფარულია Secrets-ში და ვერავინ ნახავს)*.
   - დააჭირეთ **Create repository**.
3. ატვირთეთ `D:\autocheck` ფოლდერის ფაილები თქვენს რეპოზიტორში (GitHub Desktop-ით ან Git-ით):
   ```powershell
   cd D:\autocheck
   git init
   git add .
   git commit -m "Initial HybridRadar GE setup"
   git branch -M main
   git remote add origin https://github.com/თქვენი_სახელი/hybrid-radar-ge.git
   git push -u origin main
   ```
4. ახლა ჩაწერეთ თქვენი გასაღებები GitHub Secrets-ში:
   - გახსენით თქვენი რეპოზიტორი GitHub-ზე → დააჭირეთ **Settings** (ზედა მენიუ) → მარცხნივ **Secrets and variables** → **Actions**.
   - დააჭირეთ **New repository secret** და სათითაოდ დაამატეთ ეს 5 (ან 6) გასაღები:
     | Name | Value (მნიშვნელობა) |
     |---|---|
     | `SUPABASE_URL` | თქვენი Supabase Project URL |
     | `SUPABASE_SERVICE_KEY` | თქვენი Supabase `service_role` გასაღები |
     | `GEMINI_API_KEY` | თქვენი Google Gemini API გასაღები |
     | `TELEGRAM_BOT_TOKEN` | `@BotFather`-ის ტოკენი |
     | `TELEGRAM_CHAT_ID` | `@userinfobot`-ის ციფრები |
     | `DASHBOARD_URL` | *(არასავალდებულო — ჩასვით ნაბიჯი 5-ის შემდეგ Vercel-ის ლინკი)* |
5. **შეამოწმეთ მუშაობა ახლავე:**
   - გადადით **Actions** ჩანართზე → მარცხნივ აირჩიეთ **HybridRadar GE — Automated 30-Min Hybrid Hunter**.
   - დააჭირეთ **Run workflow** → **Run workflow**.
   - 1-2 წუთში სკრაპერი დაასრულებს მუშაობას, შეავსებს Supabase-ს და თუ კარგ ჰიბრიდს იპოვის, Telegram-ზეც მოგივათ შეტყობინება! 🎉

---

## 🌐 ნაბიჯი 5: გამოაქვეყნეთ ვებ-პანელი უფასოდ (Vercel) — ~2 წუთი

1. შედით **https://vercel.com** და გაიარეთ ავტორიზაცია **Continue with GitHub**-ით.
2. დააჭირეთ **Add New...** → **Project**.
3. სიაში იპოვეთ `hybrid-radar-ge` და დააჭირეთ **Import**.
4. **მნიშვნელოვანი პარამეტრები:**
   - **Root Directory:** დააჭირეთ *Edit* და აირჩიეთ **`web`** ფოლდერი!
   - გაშალეთ **Environment Variables** და დაამატეთ 2 ცვლადი:
     | Key | Value |
     |---|---|
     | `VITE_SUPABASE_URL` | თქვენი Supabase Project URL |
     | `VITE_SUPABASE_ANON_KEY` | თქვენი Supabase `anon / public` გასაღები |
5. დააჭირეთ **Deploy**!
6. ~1 წუთში მიიღებთ თქვენს პერსონალურ ბმულს (მაგ: `https://hybrid-radar-ge.vercel.app`).  
   *(სურვილის შემთხვევაში, ეს ბმული დაამატეთ GitHub Secrets-ში სახელით `DASHBOARD_URL`, რათა Telegram-ის შეტყობინებებს ღილაკი „📊 HybridRadar პანელი“ დაემატოს.)*

---

## ⚙️ როგორ შევცვალო ბიუჯეტი ან მანქანის მოდელები?

ყველა წესი თავმოყრილია ერთ ფაილში: **`scraper/config.py`**
- `MAX_BUDGET_USD = 11_000` — ძირითადი მაქსიმალური ბიუჯეტი
- `STRETCH_BUDGET_USD = 11_500` — მაქსიმალური ბიუჯეტი ტოპ AI შეფასებაზე (`≥ 8.5`)
- `MAX_MILEAGE_KM = 200_000` — მაქსიმალური გარბენი
- `TARGET_MODELS` — მოდელების სია და მინიმალური წლები

შეგიძლიათ ეს ფაილი პირდაპირ GitHub-ის საიტზე დაარედაქტიროთ (ფანქრის აიქონით) და შეინახოთ (**Commit changes**).

---

## ❓ ხშირად დასმული კითხვები

- **რამდენი ღირს ეს ყველაფერი?** — **0 ლარი / $0.** Supabase, Gemini API Free Tier, Telegram Bot, GitHub Actions (Public repo) და Vercel Hobby გეგმები სრულიად უფასოა.
- **რატომ ჩანს „დემო რეჟიმი“?** — როცა `web/.env` ან Vercel-ის Environment Variables ჯერ არ არის შევსებული, საიტი ავტომატურად გაჩვენებთ სატესტო მანქანებს. როგორც კი `VITE_SUPABASE_URL` და `VITE_SUPABASE_ANON_KEY`-ს დაამატებთ, დემო ბანერი ავტომატურად გაქრება და რეალური მანქანები გამოჩნდება.
- **შეიძლება კომპიუტერიდან გავუშვა სკრაპერი სატესტოდ?** — დიახ! დააკოპირეთ `scraper/.env.example` ფაილი სახელით `scraper/.env`, ჩაწერეთ გასაღებები და გაუშვით:
  ```powershell
  cd D:\autocheck\scraper
  python main.py --dry-run
  ```
