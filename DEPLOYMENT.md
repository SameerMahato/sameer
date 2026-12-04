# Contact, email, statistics and dashboard: setup guide

## How it works

```
Contact form ──> /api/contact ──> database (enquiry + 2 queued emails) ──> Gmail SMTP
Public pages ──> /api/track   ──> database (only after consent)
You          ──> /admin        (password) ──> enquiries, statistics, retries
Daily job    ──> /api/cron/maintenance ──> retries due emails, deletes expired data
```

- Public pages are static. Only `/api/*` and `/admin/*` run on the server.
- An enquiry is saved before any email is attempted. Email or statistics problems cannot lose it.
- If the database is unreachable, the site still tries to email you directly. In that case nothing is stored and no
  confirmation goes to the visitor.

## 1. Gmail

1. In your Google Account, turn on **2-Step Verification**.
2. Open <https://myaccount.google.com/apppasswords>, create a password named "Portfolio" and copy the 16 letters.
3. Use it as `SMTP_PASSWORD`, with that account's address as `SMTP_EMAIL`.

## 2. Dashboard password (on your computer)

```bash
npm run admin:password
```

It asks for a password (12 or more characters) and writes `ADMIN_PASSWORD_HASH`, `APP_SECRET` and `CRON_SECRET`
to `.env.local`. Only a hash of the password is saved. Restart `npm run dev`, then open
<http://localhost:4321/admin>.

Locally the database is the file `.data/portfolio.db`; nothing else is needed.

## 3. Production database (Turso)

Vercel's file system is temporary, so production needs a hosted database. Turso uses the same libSQL engine as the
local file and offers a free tier; check its current limits.

1. Create an account at <https://turso.tech> and create a database in a region near your Vercel region.
2. Copy the database URL (`libsql://…`) into `DATABASE_URL`.
3. Create a database token and put it in `DATABASE_AUTH_TOKEN`.

Tables are created automatically on first use.

## 4. Vercel

1. Put the project in a **private** Git repository and import it in Vercel (framework: Astro).
2. Under **Settings → Environment Variables** add:

| Name | Required | Value |
| --- | --- | --- |
| `SMTP_EMAIL` | yes | Gmail address that sends |
| `SMTP_PASSWORD` | yes | Google App Password (mark sensitive) |
| `CONTACT_EMAIL` | no | Inbox that receives; defaults to `SMTP_EMAIL` |
| `DATABASE_URL` | yes | Turso URL |
| `DATABASE_AUTH_TOKEN` | yes | Turso token (sensitive) |
| `APP_SECRET` | yes | From `.env.local` (sensitive) |
| `ADMIN_PASSWORD_HASH` | yes | From `.env.local` (sensitive) |
| `CRON_SECRET` | yes | From `.env.local` (sensitive) |
| `PUBLIC_SITE_URL` | yes | `https://your-domain` with no trailing slash |
| `PUBLIC_ANALYTICS_CONSENT` | no | `off` (default: nothing counted, no question), `required` (ask first) or `not-required` |
| `ANALYTICS_RETENTION_DAYS` | no | Default 180 |
| `ENQUIRY_RETENTION_DAYS` | no | Default 730; applies to Completed and Archived only |

3. Deploy. Redeploy after changing any variable. `PUBLIC_*` values are applied at build time.
4. The daily job in `vercel.json` is registered automatically, and Vercel sends `CRON_SECRET` with it.

## 5. After deploying

1. Send yourself a message with an address other than your own, so you receive both emails.
2. Open both on your phone and check them in the mail apps you care about. Check Spam too.
3. Sign in at `/admin` and confirm the enquiry shows both emails as **Sent**.
4. Optional: add a rate-limit rule for `/api/*` in Vercel's Firewall settings, if your plan includes it.
5. Check that the security headers from `vercel.json` arrive on a public page. The local tests cannot check this:

   ```bash
   curl -sI https://your-domain/ | grep -iE 'x-frame-options|x-content-type|referrer-policy|permissions-policy|content-security-policy'
   ```

## Retries

A failed email is retried after about 5 minutes, 30 minutes, 2 hours and 12 hours, then marked **Failed** after five
attempts. Permanent refusals are not retried.

Serverless hosting runs nothing in the background. Due retries run when a new message arrives, in the daily job, or
when you press **Send waiting emails now** (or **Retry now**) in the dashboard. Vercel's free plan limits cron jobs to
infrequent (daily) runs; check the current rules. For faster retries, a scheduler of your choice can call:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/maintenance
```

"Sent" means Gmail accepted the message. It does not prove delivery or opening. No tracking pixels are used. If a
server stops in the moment between Gmail accepting a message and the status being saved, a retry can send it twice.

## Statistics and campaign links

Add tags to links you share, for example:

```
https://your-domain/?utm_source=linkedin&utm_medium=social&utm_campaign=ios_developer_job_search
```

`utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_term` are supported.

- **Direct** means the browser sent no referring site and no tags. Many apps strip the referrer.
- **Unknown** means the source was never captured, for example when statistics were declined or allowed mid-visit.
- Only visitors who allow statistics are counted, so totals are lower than real traffic.
- Project views, clicks and résumé downloads are click counts. Opening a shared PDF link directly is not counted.
- Demo clicks are counted for links marked `data-track="project_demo"`. The projects have no demo links yet.
- Opening the dashboard switches statistics off in that browser, so your own visits are not counted.

### Why first-party statistics

| Option | Cost | Privacy | Custom events and sources | Dashboard |
| --- | --- | --- | --- | --- |
| **Built in (chosen)** | No extra service | Data stays in your database | Full control | `/admin` |
| Vercel Analytics | Custom events need a paid plan | Cookieless | Limited on free use | Vercel |
| Google Analytics 4 | Free | Cookies, data sent to Google, consent needed | Very full | Google, complex |
| Plausible | Paid subscription (or self-hosting) | Cookieless | Good | Plausible |

Check current prices and limits before relying on this comparison.

## Tests

```bash
npm test
```

```bash
npm run test:integration
```

The integration tests build the site and run it against a local stand-in for Gmail and a temporary database.
They never send real email.

## Adding things later

- Another mail provider: replace `src/server/mailer.ts`.
- Reminders or CRM export: read from the `enquiries` table and run from the maintenance job.
- Calendar booking: add a link to the email actions in `src/server/email/templates.ts`.

The email artwork is drawn by `node scripts/email-assets.mjs`.
