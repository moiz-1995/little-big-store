# LITTLE / BIG — CONNECTING SUPABASE

This is the one-time job that turns the shop from a working demo into a real shop.

Until it is done, everything in the admin is practice: photos vanish when you refresh,
the login is not a login, and no order is stored anywhere. After it is done, a staff
member can add a product from their phone and a customer in Lahore can buy it.

There are two parts to this document.

- **Part One** is for Agha — the setup. You do it once. It takes about forty minutes.
- **Part Two** is for whoever adds products day to day. Print it, or send them the link.

At the end there is a short section called **What changes the day this is switched on**.
Read that one even if you skip everything else.

---

# PART ONE — SETUP

For the owner. Do these in order. Nothing here needs you to write code — where a block
of text appears, you copy it and paste it, and the instructions say exactly where.

---

## 1. CREATE THE PROJECT

1. Go to **https://supabase.com** and click **Start your project**.
2. Sign in with GitHub. Use the same GitHub account this shop is stored under
   (`Agha-95`). This keeps everything in one place.
3. You land on a dashboard. Click **New project**.
4. Fill in three things:

   | Box | What to put |
   |---|---|
   | **Name** | `little-big-store` |
   | **Database Password** | Click **Generate a password**, then **copy it and save it somewhere safe** |
   | **Region** | **South Asia (Mumbai)** — `ap-south-1` |

5. Leave the plan on **Free**.
6. Click **Create new project**. It takes two or three minutes to build. Wait.

### About that password

You will almost never need it. It is not how you log in — it is the master key to the
database itself. Save it in your phone's notes or a password manager. If you lose it you
can reset it, but resetting it while the shop is live briefly breaks the shop.

### Why the region matters, and why you cannot change it later

Your database lives in one physical building. Every time a customer opens a product page,
their phone asks that building a question and waits for the answer. A page asks several
questions. The further away the building, the longer every one of those waits.

Rough round-trip from Rawalpindi:

| Region | Distance | Wait per question |
|---|---|---|
| **South Asia (Mumbai)** | ~1,700 km | ~40–60 ms |
| Southeast Asia (Singapore) | ~4,700 km | ~120 ms |
| Central EU (Frankfurt) | ~5,500 km | ~140 ms |
| East US (Virginia) | ~11,500 km | ~250 ms |

Mumbai is not a political statement, it is the nearest data centre Supabase operates.
Choosing Virginia instead would make every page in your shop noticeably slower for every
customer you have, on the mobile connections most of them are using.

**You cannot change the region afterwards.** Moving means creating a second project and
starting this document again. Get it right now.

### One thing to know about the free plan

A free project **pauses itself after a week with no traffic**. That is fine while you are
setting up and fine once real customers are visiting. But if you set this up and then do
not touch it for two weeks, the shop will show errors until you go into the dashboard and
click **Restore**. Once you are taking real orders, move to the Pro plan — it is about
$25/month and the pausing stops.

---

## 2. FIND YOUR THREE KEYS

In the left sidebar click the gear icon (**Project Settings**), then **API Keys**.

You are looking for three values. Depending on how new your project is, Supabase shows
them under slightly different names — both sets are listed here.

| What it is | Newer name | Older name | Looks like |
|---|---|---|---|
| The address of your database | **Project URL** | Project URL | `https://abcdefgh.supabase.co` |
| The key the public is allowed to have | **Publishable key** | `anon` `public` | `sb_publishable_...` or a long `eyJ...` string |
| The key nobody may have | **Secret key** | `service_role` `secret` | `sb_secret_...` or a long `eyJ...` string |

If you only see the older names, look for a tab or a link marked **Legacy API keys**, or
the other way round. The values do the same job either way.

### Which two are safe

**The Project URL and the publishable key are safe.** They are sent to every customer's
browser by design. Anyone who opens your shop and knows where to look can read them. That
is not a leak — it is how the shop works. What protects your data is not hiding these
keys, it is the rules we put in the database (step 4), which say things like *the public
may read published products and nothing else*.

**The secret key is not safe, ever.**

### What happens if the secret key leaks

The secret key ignores every rule in the database. Whoever holds it can:

- read every order, with every customer's name, phone number and home address
- read your **cost prices** — what you pay your supplier for each item
- change any price to anything
- delete your entire catalogue and every order you have ever taken

There is no undo and no warning email. So:

- Never paste it into WhatsApp, email, a screenshot, or a chat with a developer.
- Never put it in a file that gets saved into GitHub. The `.env.local` file we use is
  already blocked from GitHub — that is deliberate, do not un-block it.
- If you ever think it has been seen by someone it should not have been, go to
  **Project Settings → API Keys**, click the secret key, and **roll** (regenerate) it.
  Then update the value in Vercel and redeploy. The old one dies instantly.

The staff member who adds products **does not need this key and must never be given it.**
They get an email and password (step 5).

---

## 3. PASTE THE KEYS IN TWO PLACES

The shop runs in two places: on your own computer while someone is working on it, and on
the internet at Vercel where customers see it. Each needs its own copy.

### 3a. On your computer — `.env.local`

1. Open the project folder `little-big-store`.
2. There is a file called `.env.example`. Make a copy of it and rename the copy to
   **`.env.local`** exactly — with the dot at the front.
3. Open `.env.local` in any text editor and make it look like this, pasting your own
   values after each `=` sign with no spaces and no quote marks:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-secret-key
```

4. Delete the `NEXT_PUBLIC_ADMIN_DEMO_PHRASE` line. The demo phrase is finished.
5. Save, and restart the shop (`npm run dev`).

`.env.local` never goes to GitHub — `.gitignore` already blocks every `.env*` file except
the example. Leave that alone.

> **The `NEXT_PUBLIC_` prefix is not decoration.** Anything starting with it is baked into
> the page and sent to every visitor. That is correct for the first two. It would be a
> catastrophe for the third. `SUPABASE_SERVICE_ROLE_KEY` has no prefix and must never be
> given one.

### 3b. On the internet — Vercel

1. Go to **https://vercel.com**, open the **little-big-store** project.
2. Click **Settings**, then **Environment Variables** in the left menu.
3. Add the same three, one at a time. For each: type the name in **Key**, paste the value
   in **Value**, tick **Production**, **Preview** and **Development**, click **Save**.

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`

4. If `NEXT_PUBLIC_ADMIN_DEMO_PHRASE` is listed there, delete it.
5. **Redeploy.** Environment variables only take effect on a fresh build. Go to the
   **Deployments** tab, find the newest one, click the **...** menu on its right, and
   choose **Redeploy**. Nothing changes on the live site until you do this.

---

## 4. RUN THE MIGRATIONS AND THE SEED

A **migration** is a file of instructions that builds the empty tables — a shelf for
products, a shelf for orders, and the rules about who may look at which shelf. The
**seed** is what fills those shelves with the catalogue that already exists in the demo,
so you are not typing forty products in by hand.

The migration files live in the project folder under `supabase/migrations/`. They are
numbered, and **the numbers are the order they must be run in**. Running them out of order
will fail, usually harmlessly, but do not risk it.

### The simple way — paste them into the website

No software to install.

1. In Supabase, click **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Open the **first** file in `supabase/migrations/` (the lowest number) in a text editor.
   Select all of it, copy it.
4. Paste it into the SQL Editor and click **Run**.
5. You should see *Success. No rows returned.* That is what success looks like — it built
   things, it did not find things.
6. Click **New query** again and repeat for the next file, in number order, until you have
   run every file in the folder.

If one goes red, **stop**. Do not run the next one. Copy the red text and send it to your
developer — a half-built database is much easier to fix than a half-built database that
has had three more files run on top of it.

### The faster way — the command line

If you are comfortable in a terminal, from inside the project folder:

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

Your project ref is the `abcdefgh` part of your Project URL.

### Then the seed

The seed reads the demo catalogue out of the project and writes it into your new
database. It needs the secret key, which is why it only runs on your own computer and
never on the website.

From inside the project folder, with `.env.local` filled in from step 3a:

```bash
node scripts/supabase/seed.mjs
```

Run it once. If you do run it again, nothing is duplicated — it finds the rows
it wrote last time and updates them in place. You will end up with the same
catalogue, not two of it.

To check everything reads correctly without touching the database at all, add
`--dry-run`. It needs no keys and writes nothing.

### Check it landed

In Supabase click **Table Editor** in the sidebar. Choose the **products** table. You
should see the catalogue — around forty rows, with names you recognise. Click through
`product_variants`, `product_images`, `categories` and `orders` and confirm each has rows
in it.

Then click **Storage** in the sidebar. There should be a bucket ready to hold product
photos. If Storage is completely empty, the migrations did not finish — go back and check
each one ran green.

---

## 5. MAKE YOURSELF AN ADMIN

Two moves: create your account, then mark that account as an admin. A Supabase account on
its own can log in but can do nothing.

### 5a. Create the account

1. In Supabase, click **Authentication** in the left sidebar, then **Users**.
2. Click **Add user**, then **Create new user**.
3. Email: **`agha.moiz1995@yahoo.com`**
4. Password: choose a real one. Not the demo phrase. Not a password you use anywhere else.
5. Tick **Auto Confirm User** — otherwise it waits for you to click a link in an email.
6. Click **Create user**.

### 5b. Mark it as an admin

1. Click **SQL Editor**, then **New query**.
2. Paste this exactly, and click **Run**:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
where email = 'agha.moiz1995@yahoo.com';
```

3. It should say one row was affected. If it says zero, the email does not match the
   account you just made — check the spelling and run it again.

### 5c. Check it took

New query, paste this, Run:

```sql
select email, raw_app_meta_data->>'role' as role from auth.users;
```

You want to see your email with **admin** beside it. If the role column is blank, 5b did
not work — do not carry on, because a blank role means the admin panel will refuse you.

### Adding your staff member later

Exactly the same two moves: create their user in **Authentication → Users** with their own
email and their own password, then run the SQL in 5b with their email instead of yours.

Give them their own account. Do not share yours. Two accounts means that when something is
changed you can see who changed it, and when someone leaves you delete one account instead
of changing a password everybody knows.

---

## 6. CHECK IT ACTUALLY WORKED

Do this end to end. It is the only proof that matters.

1. Open your live shop and scroll to the very bottom. Click **Store admin**.
2. The login screen now asks for an **email and password**, not a phrase. If it still asks
   for a phrase, Vercel has not rebuilt — go back to step 3b and redeploy.
3. Sign in with the account from step 5. You should land on the dashboard.
4. The orange **Demo mode** bar should be gone.
5. Click **Add a product**. Go through the eight steps with something real — take a photo
   on your phone if you have to.
6. On step 2, add a photo. **Refresh the page.** The photo is still there. In the demo it
   would have vanished; that single difference is the whole point of this document.
7. Finish the wizard and click **Publish to the shop**.
8. Open your shop in a **different browser**, or on your phone with WiFi off — somewhere
   you are definitely not logged in. Find the product. The photo loads.
9. Add it to a basket and place an order.
10. Back in the admin, click **Orders**. Your order is there, and it is **not** marked as a
    demo order.

If all ten worked, you are connected. Now read the last section.

---

# PART TWO — FOR WHOEVER ADDS THE PRODUCTS

Nothing in this half needs any technical knowledge. If a word here is confusing, that is
our fault, not yours.

---

## GETTING IN

1. Open the shop website.
2. Scroll to the very bottom of any page.
3. Click **Store admin**.
4. Type your email and your password.
5. Click **Log in**.

You will have been given your own email and password. They are yours — do not share them,
and do not use anyone else's. If you forget the password, ask Agha to reset it. Nobody can
tell you what your old one was.

**Log out when you finish**, especially on a shared computer. The **Log out** button is at
the bottom of the grey menu on the left.

---

## ADDING A PRODUCT

Click **Add a product** on the dashboard. It is eight short screens, not one long form. You
can go back at any time, and **nothing goes into the shop until you press Publish** on the
last screen.

**1 — What are you selling?**
Pick the closest match: Kids Backpack, Wallet, Lunch Box, and so on. This choice decides
which questions you get later. A bottle is never asked about laptop pockets.

**2 — Photos**
Drag them in, or click **Choose photos from this device**. See the next section.

**3 — Name and price**
The product name, one line of description, the price — and **Who is it for?**

**4 — Details**
Size, weight, material. Fill in what you actually know. Anything you leave blank is simply
not shown to the customer. It does not look broken, and a blank field is always better than
a guess.

**5 — Features**
The three or four things that make it worth buying.

**6 — Colours**
One row per colour. If it only comes in one, add that one.

**7 — Stock**
How many of each colour are physically in the room with you.

**8 — Check and publish**
This shows the product exactly as a customer will see it. If it looks wrong here, it will
look wrong in the shop. Then **Publish to the shop**, or **Save as draft** if you are not
ready.

---

## PHOTOS — MATCH WHAT IS ALREADY THERE

Every product already in the shop was shot the same way: **on a plain warm backdrop, tall
rather than wide, 1400 pixels across by 1750 tall.** A shop where every photo matches looks
like a shop. One photo on a white desk, one on a bedsheet, and one in a car boot looks like
a market stall.

So:

- **Plain warm backdrop.** A cream, sand or soft beige wall, sheet or card. Not white, not
  black, not patterned, not a table with things on it.
- **Same backdrop every single time.** Find one spot in the house and always use it.
- **Portrait, not landscape.** Taller than it is wide.
- **Aim for about 1400 x 1750.** Any modern phone photo is bigger than this, which is
  fine — the shop resizes it. What matters is the tall shape and that it is not tiny.
- **Daylight, never flash.** Near a window, in the morning. Flash flattens the product and
  turns the backdrop grey.
- **Fill the frame.** The product should take up most of the picture. Do not leave a metre
  of empty wall around a wallet.
- **JPG, PNG or WEBP, under 8 MB each.**

Take them in this order, and add them in this order:

1. **Front** — the whole product, straight on. This is your cover.
2. **Angled** — turned slightly, so it looks three-dimensional.
3. **Back** — straps, panels, anything on the reverse.
4. **Interior** — open, showing the inside and the pockets.
5. **Detail** — close on a zip, a buckle or the stitching.
6. **Lifestyle** — being worn or used.
7. **Scale** — beside something familiar, so the size is obvious.

**The cover photo** is the one customers see first, on the shelf and in search. Click the
star under your best straight-on photo to make it the cover. Use the little arrows to
reorder the rest — that order is the order customers scroll through.

---

## WHAT EACH FIELD MEANS

**Product name** — what it is, as a person would say it. Not a code number.

**One-line description** — a single line under the name. One line. Not a paragraph.

**Selling price** — what the customer pays, in rupees. Whole rupees, no paisa.

**Was price** — the higher price it used to sell at, which shows the customer a crossed-out
price and a discount badge. **Only fill this in if it genuinely used to sell at that
price.** Inventing one to fake a discount is dishonest and customers notice.

**Cost price** — what the shop paid the supplier. **Leave this blank unless Agha has told
you the number.** It is private: customers never see it, it never appears on an order, and
the database itself is built so that the public side of the website physically cannot read
it. It exists so the admin can show profit and margin.

**Who is it for?** — this is the most important tick-box on the page.

The whole shop reorganises itself around who is shopping: **Toddler, Child, Teen, Student,
Work, For Mums, For Dads.** When a customer picks one at the top of the site, the colours
change and they only see products meant for that person.

Tick every stage the product honestly suits. Two or three is normal. **A product with
nothing ticked is still in the shop, but almost nobody will ever find it.** Ticking all
seven means it shows everywhere, which usually means it belongs nowhere.

Ask: *if someone was shopping for this exact person, would they be pleased to see this?*

**Stock** — the real number of pieces you have. When it hits zero the product stays visible
but is marked Out of stock and cannot be bought. That is on purpose — a product that
disappears looks discontinued.

---

## WHY IT WILL NOT LET YOU PUBLISH

On the last screen, if **Publish to the shop** is greyed out, the reason is written in red
just above it. It is always one of four things:

- **No product name**
- **No selling price**
- **No photo**
- **No colours**

These four are not optional and there is no way around them, because each one produces a
listing that is broken for a customer:

- A product with **no price** cannot be added to a basket. It is not for sale, it is just a
  picture. The shop would be listing something nobody can buy.
- A product with **no photo** shows an empty grey rectangle on the shelf. Nobody clicks an
  empty rectangle. Photos sell the product — they matter more than the description.

Fix the one thing it names and the button works.

If the product is genuinely not ready — the photos are still on the camera, the price is
not decided — click **Save as draft** instead. It waits in your product list marked
**Draft**, and no customer can see it.

---

## REMOVING A PRODUCT

Click **Products**, find it, and click **Archive**.

**Archive it. Do not delete it.** Archiving hides it from customers but keeps the record, so
last month's orders still make sense when you look at them. You can bring it back later. A
deleted product leaves holes in your own order history.

---

## WHEN SOMETHING LOOKS WRONG

Stop. Do not try to fix it by publishing it again, and do not delete things to tidy up.

Contact Agha Moiz:

- **agha.moiz1995@yahoo.com**
- **0335 5545892** (WhatsApp is fine)

Say what you were doing, what you expected, and what happened instead. A screenshot is
worth three paragraphs.

Things worth reporting straight away rather than working around:

- a photo that will not upload, or uploads and then does not appear
- a price showing the wrong number in the shop
- an order that appears twice, or an order for something you never listed
- being asked for your password again in the middle of doing something
- anything at all that mentions a key, a token, or the words *service role*

You will never be asked for your password by email, and you never need to know any key or
code to do your job. If something asks you for one, that is worth a phone call.

---

# WHAT CHANGES THE DAY THIS IS SWITCHED ON

Three things change, immediately, for everybody.

**1. Uploads become permanent and public.**
Until now a photo lived in your browser tab and died when you refreshed. Now every photo
you add is uploaded to storage and given a public web address the moment you add it —
before you publish, before you even reach step 3. Anyone with that address can view it. So
do not upload anything you would not put on a billboard: no photos with family in the
background, no screenshots of invoices, no supplier paperwork. Removing a photo from a
product removes it from the shop, but treat anything you have uploaded as having been
public.

**2. The admin phrase becomes a real login.**
`little-big-demo` stops working, and so does anything that used it. The login is now an
email and password checked by Supabase, and the check happens on the server before the
admin page is ever sent — not in the browser where it could be clicked past. Delete the
`NEXT_PUBLIC_ADMIN_DEMO_PHRASE` variable from `.env.local` and from Vercel; leaving it
there does nothing dangerous, but it is a loaded gun on the table.

This also means an old habit stops being harmless: everyone who needs the admin gets
**their own account**. Sharing one login means that when a mistake is made, nobody can tell
who made it, and when someone leaves, everybody has to change their password.

**3. The demo orders are still in there, and they must go before you trade.**

The seed loads the practice orders along with the catalogue. They have invented customer
names and invented amounts. Left in place they will quietly poison every number on your
dashboard — today's takings, your bestsellers, your customer count — and you will make real
decisions about real stock based on them.

The first time a real customer places a real order, delete them. In Supabase, **SQL
Editor → New query**, paste, **Run**:

```sql
-- The fourteen practice orders, named one by one so this cannot reach anything
-- else. Your first real order is LB-1042. The line items go with them on their
-- own — the database is built so an order's items cannot outlive it.
delete from orders where order_number in (
  'LB-1028', 'LB-1029', 'LB-1030', 'LB-1031', 'LB-1032', 'LB-1033', 'LB-1034',
  'LB-1035', 'LB-1036', 'LB-1037', 'LB-1038', 'LB-1039', 'LB-1040', 'LB-1041'
);

-- A customer record is only ever created by an order arriving, so anyone now
-- left with no orders at all is a leftover of the practice ones.
delete from customers c
where not exists (select 1 from orders o where o.customer_id = c.id);
```

Then check: **Table Editor → orders** should contain only orders you recognise as real.
Compare the count before and after — it should have dropped by exactly 14.

> **Do not use `where is_demo = true` for this.** You will see that column in the table
> and it looks like the obvious way to do it. It is not currently trustworthy: the
> checkout still stamps `is_demo` on every order it takes, real ones included, and that
> query would delete your customers' orders along with the practice ones. Ask your
> developer to confirm this has been fixed — see the note at the end of this section —
> before you ever type it. Deleting by order number, above, cannot go wrong either way.

**For the developer:** `src/app/(storefront)/checkout/actions.ts` hard-codes `isDemo:
true` on the order it builds, which was correct while checkout was a mock and is now a
data-integrity bug — `supabase-commerce.ts` passes it straight through to `place_order`.
It should be `false`, or read from an env flag if a seeded demo deployment is still
wanted. Once that ships, `is_demo` means what it says and the column becomes the right
tool for this job.

---

## THE SHORT VERSION OF THE SECURITY

You do not need to act on any of this, but you should know it is true, because it is what
lets you hand the admin to a member of staff without worrying.

- **Cost prices are unreadable from the public side.** Not by convention — by a rule inside
  the database. If someone took the publishable key out of the page source and asked the
  database directly for cost prices, it would return nothing.
- **Orders and customer details cannot be read from a browser at all.** Only the server,
  holding the secret key, can see them.
- **Order totals are calculated on the server**, from prices read fresh out of the database.
  Whatever amount a browser claims something costs is ignored. A customer cannot edit a
  price on the way to checkout.
- **Draft products are invisible to the public**, not merely hidden from view. The database
  will not hand them out.
- **The secret key exists only on the server.** It is not in the page, not in the app, not
  in anything a customer's phone downloads.
