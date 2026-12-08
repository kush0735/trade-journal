# Trade Journal

A private futures trading journal. Import Tradovate Performance CSV exports, review every trade (setup, grade, bias, mistakes, emotion, notes, screenshots), and see your stats on a dashboard: equity curve, P&L calendar, R distribution and breakdowns by setup, session, bias, instrument, weekday and more.

Free to run: the app is a static site (hosted on Vercel), and the data, sign-in and screenshots live in Supabase. Both have free plans.

## Setup (about 15 minutes, once)

### 1. Supabase: database, sign-in and screenshot storage

1. Create a free account at [supabase.com](https://supabase.com) and start a **New project**. Save the database password it gives you somewhere safe.
2. When the project is ready, open **SQL Editor**, click **New query**, paste the whole of `supabase/schema.sql`, and click **Run**. This creates the tables, locks every row to your account, and creates a private `shots` bucket for screenshots.
3. Open **Project Settings → API** and copy two values:
   - **Project URL**
   - **anon public** key (this key is safe to use in the browser; your data is protected by the row rules in the schema)

### 2. Vercel: hosting

1. Sign in at [vercel.com](https://vercel.com) with your GitHub account.
2. **Add New → Project**, pick the `trade-journal` repo. Vercel detects Vite on its own.
3. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL`: your Project URL
   - `VITE_SUPABASE_ANON_KEY`: your anon public key
4. Click **Deploy**. You get a link like `https://trade-journal-xxxx.vercel.app`.

### 3. Connect the two

1. In Supabase, open **Authentication → URL Configuration** and set **Site URL** to your Vercel link. Email confirmation and password reset links then open your app.
2. Open your Vercel link, enter your email and a password, and click **Create account**. Confirm the email Supabase sends, then sign in.
3. In Supabase **Authentication**, turn off new sign-ups once your account exists, so nobody else can create one. The row rules already stop other accounts from seeing your data, but this keeps the project to you alone.

### 4. Move your data over from the Claude version

1. In the Claude version of the journal, open **Import → Copy full backup (JSON)**.
2. In this app, open **Import → Paste a backup instead**, paste it, and click **Restore pasted backup**.

Fills, notes, bias and settings come across. Screenshots uploaded to the Claude version stay there and need to be uploaded again here.

### 5. Put it on your phone's home screen

Open the app in Safari, tap **Share → Add to Home Screen**. It opens full screen like an app.

## Daily use

1. Export the Performance CSV from Tradovate.
2. **Import**: drop the file in. Fills already in the journal are skipped, so importing the same file twice is safe.
   No export handy? **Trades → + Add trade** lets you enter a trade by hand: instrument, direction, entry, and one row per exit for partials. Trades added this way can be edited later from their page.
3. **Trades → To review**: open each trade, set the bias, setup, grade and notes, upload or paste screenshots, and tick **Review complete**.

## Notes

- Free Supabase projects can be paused after a long stretch with no use. If the app stops loading after a break, open the Supabase dashboard and restore the project.
- Times are stored as the wall-clock times in your Tradovate export (ET), so sessions line up with **Settings → Session start times**.
- Back up from **Import → Download full backup** now and then.

## Development

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and anon key
npm run dev                  # http://localhost:5173
npm run build                # production build in dist/
```

`npm run test:ui` builds the app against an in-memory data layer (`test/mock-store.js`) with sample trades and drives it in headless Chrome at desktop and phone widths. It needs Python with Playwright and Chrome.

### Files

| Path | What it is |
|---|---|
| `index.html` | Page shell and styles |
| `src/app.js` | Views, stats, CSV import, screenshots, settings |
| `src/store.js` | Supabase data layer (tables, auth, storage) |
| `supabase/schema.sql` | Tables, row level security and storage bucket |
| `public/` | App icons and home screen manifest |
