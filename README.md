# Bahin — deploy on Vercel

Frontend: `public/index.html` (HTML + CSS + JavaScript classes). Backend: `api/house.js` (Node.js). Database: MySQL (`schema.sql`).

1. Create a MySQL database on a host Vercel can reach (Vercel does not host MySQL itself, e.g. Aiven, TiDB Cloud, Railway, Clever Cloud). Run `schema.sql` on it.
2. Push this folder to GitHub, then import the repo in Vercel (no build command needed).
3. In Vercel → Settings → Environment Variables, add `DATABASE_URL` (format in `.env.example`) and redeploy.

Each device gets its own house, saved in MySQL and mirrored in the browser, so the app still works offline or without a database. Payments and reminders are simulated.
