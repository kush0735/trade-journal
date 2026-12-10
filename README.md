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

## Weekly review

Open **Review** once a week (or pick any period at the top). You don't need to reopen every trade; the tab reads them for you:

- **Grade and process score.** A letter grade for how well you followed your process (plan flag, mistake tags, notes, re-entries after losses), kept separate from P&L.
- **Process vs outcome.** Every reviewed trade sorted into earned wins, lucky wins, good losses and deserved losses.
- **Leaks and edges.** Sessions, setups, hours, grades, emotions, mistakes, trade number in the day, note themes and more, ranked by how much money each cost or added against your normal rate, with a confidence level and a check against your history before the period.
- **Behaviour patterns.** Quick re-entries after a loss, overtrading late in the day, holding losers longer than winners, winners cut short of your target R, losses past 1R, sizing up after a loss, and outsized red days.
- **Notes coach.** Reads your pre-trade plan and notes, finds the themes you write about (FOMO, revenge, hesitation, impatience, moved stops, patience, confirmation and more, with negation handled, so "didn't chase" doesn't count as chasing), shows how trades with each theme turned out, learns which of your own words come before losses and before wins, flags lessons you keep writing again, and runs a small model that predicts losing trades from the note text, scored only on trades it never saw.
- **Feedback on each trade.** Contradictions (followed plan but tagged a mistake, A grade with FOMO in the note), missing pre-trade plans and lessons, and what your history says about what you wrote.
- **What-if rules.** Replays rules such as "no trades in the NY Lunch session" or "stop after 2 losses" over the period and your whole journal. Adopt the ones you'll follow; the next review checks whether you kept them.
- **Trades worth opening** and a written review (what went well, what to fix, plan for next period), saved with the period.

The analysis runs in the browser. Notes never leave your journal.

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

## Insights

The Insights tab reads the whole journal at once and writes it up in plain language:

- **One-paragraph summary** of where you stand, what pays you and what costs you.
- **Timeline and turning points**: cumulative R with the dates where results or discipline shifted (binary segmentation on per-trade R and on clean-trade rate), and for each turn the habits that changed most around it, weighted by how those habits relate to results across the journal.
- **Eliminate / reduce / improve / keep**, ranked by money.
- **Best version vs worst version**: traits that separate your best and worst quarter of trades.
- **Habit trends**: your recent third of trades against the rest.
- **State effects**: results after a loss, after 2 losses, after a red day, after a big winner.
- **Rules scorecard** for every rule adopted in a review.

Everything is computed in the browser; nothing leaves the app.
