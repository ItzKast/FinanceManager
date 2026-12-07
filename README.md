# Moje Finance — Personal Finance & Budgeting PWA (CZK)

A modern, mobile-first Personal Finance & Budgeting Progressive Web App designed specifically for **iPhone and iPad (iOS / iPadOS Safari)** in Czech currency (`CZK / Kč`), featuring:

- **Accounts & Net Worth Dashboard:** Cash, Checking, Savings (with `% p.a.` interest rate), and Other accounts with prominent Net Worth card.
- **Transactions & Transfers:** Expenses (`Výdaj`), Incomes (`Příjem`), and Account Transfers (`Převod`) with Czech categories, search, and date grouping.
- **"Platím a spořím" (Round-Up & Save):** Automatically rounds every expense UP to the nearest 10 Kč and adds `+10 Kč` on top (e.g. `143 Kč → +17 Kč`, `150 Kč → +10 Kč`) into your Default Savings Account.
- **Automated Monthly Savings Interest (Česká spořitelna style):** Daily balance accrual (`daily_balance * (rate / 100) / 365`) paid out automatically on the **1st of every month** minus **15% withholding tax** (`net = gross * 0.85`).
- **Standing Orders (`Trvalé platby`) & Chronological Catch-Up Engine:** Automatically catches up any missed monthly standing orders and 1st-of-month interest payouts in exact historical order with idempotent database keys (zero duplicates across iPhone & iPad).
- **Supabase Cloud Sync (Room Code + PIN):** Instant real-time synchronization between iPhone and iPad without email/password sign-up, plus offline `localStorage` fallback and JSON Export/Import backup.
- **Native iOS PWA Experience:** Complete `manifest.json`, offline Service Worker (`public/sw.js`), PNG Apple Touch Icons (`180×180`, `192×192`, `512×512`), safe-area padding for Dynamic Island & home indicator, and automatic Light / Dark Mode.

---

## 1. Supabase Setup (Cloud Sync between iPhone & iPad)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard, paste the full contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
   - This creates the `rooms`, `accounts`, `transactions`, and `standing_orders` tables, adds `GRANT ALL` and `anon` RLS policies, sets up unique idempotency constraints, and enables Supabase Realtime on all tables.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## 2. Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure Supabase credentials (optional — app also works 100% offline locally)
cp .env.local.example .env.local
# Edit .env.local with your NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY

# 3. Start the development server
npm run dev
```

Open `http://localhost:3000`.

---

## 3. Deploy to Vercel (Recommended for iPhone & iPad)

1. Push this repository to GitHub (or import it directly in [vercel.com](https://vercel.com)).
2. In **Vercel Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Click **Deploy** — Vercel serves your app over HTTPS automatically, which is required for iOS Safari PWA Service Workers and Home Screen installation.

---

## 4. Install on iPhone & iPad + Pair Devices

1. Open your deployed Vercel URL in **Safari** on your iPhone.
2. Tap the **Share** button → **Add to Home Screen** (`Přidat na plochu`).
3. Launch **Moje Finance** from your Home Screen.
4. Go to the **Synchronizace** tab → **Vytvořit nový pokoj** (generate a Room Code + 4-digit PIN and save).
5. Repeat steps 1–3 on your **iPad**, open **Synchronizace** → **Připojit se k pokoji**, and enter the exact same Room Code & PIN. Both devices now sync in real time!
