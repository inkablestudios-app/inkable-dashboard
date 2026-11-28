# Moving the database to Neon (free) — step by step

**Why:** Netlify's database costs 10 credits for every hour it's awake, and the free plan has 300
credits a month, so about 30 hours of use. Neon's free plan keeps the same kind of database at no
cost (it sleeps after 5 minutes idle; 100 compute hours a month at its standard size, much more at
the smallest size) and doesn't use Netlify credits at all.

**What's ready:** the app can use Neon as soon as it's set up in Netlify. Until you press
"Move my data", it keeps using the Netlify database exactly as before. The move copies everything
(jobs, clients, payments, settings, your login password, client links), checks the counts match,
and only then switches. If anything fails it's undone and nothing changes. The Netlify database is
only read, so it stays as a safety copy.

Two versions are ready:
- **Live site:** branch `db-move-live` = today's live version + only this change. No new features.
- **Test site:** `dev` / `wip-v2.38` = all the new features + this change.

## Steps (on or after Dec 9, when Netlify credits come back)

1. **Create a free Neon account** at neon.tech. Create a project, region **AWS US East (N. Virginia)**
   (closest to Netlify's servers).
2. In Neon, click **Connect**, choose the **pooled connection**, and copy the connection string
   (starts with `postgresql://`). **Don't paste it in chat or email** — it's a password.
3. In Netlify: **Project configuration → Environment variables → Add a variable**:
   - Key: `INKABLE_DB_URL`
   - Value: the Neon connection string
   - Tick **"Contains secret values"**
   - Scope / deploy contexts: **Production** only for now.
4. Tell Claude to put `db-move-live` live (it merges into `main`; one production deploy, about 15 credits).
5. Open the live Dashboard, go to **Settings → Data** and **Download Backup** (safety copy).
6. Close the Dashboard on your other devices. Still in **Settings → Data**, a blue box
   "Move to the new database" lists what will be copied. Press **Move my data**. It takes seconds.
7. The box changes to **"✅ Using the new database"** with the counts. Check a few jobs, a client,
   a payment, and open one client link.
8. Done. Leave the old Netlify database alone for a couple of weeks as a safety copy; after that it
   can be deleted (Data & Storage → Database in Netlify).

**Test site (later):** in Neon, create a **branch** called `test` from the main branch *after* step 7
(it's a copy of your data). Copy its connection string and add a second value for `INKABLE_DB_URL`
in Netlify scoped to **Branch deploys**. Then testing never touches real data and costs nothing.

**If something looks wrong after the move:** remove `INKABLE_DB_URL` in Netlify and redeploy — the
app goes back to the Netlify database, which still has everything as it was before the move
(changes made after the move would be only in Neon).

## Also changed
The Dashboard now checks for updates every 30 minutes (was 5) and only while it's on screen, and at
most every 2 minutes when you come back to it. A tab left open in the background no longer keeps the
database awake.
