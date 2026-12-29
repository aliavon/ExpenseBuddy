# ExpenseBuddy user manual

For family members who use the web app. Screens are described in words; the labels below are the English interface text. Switch the language to Polish at any time (see [Language](#language)).

## Contents

[First use: from sign-up to a saved purchase](#first-use-from-sign-up-to-a-saved-purchase) · [Your account](#your-account) · [Family](#family) · [Purchases](#purchases) · [Income](#income) · [Inventory](#inventory) · [Shopping lists](#shopping-lists) · [Language](#language) · [Telegram](#telegram) · [Problems](#problems)

## First use: from sign-up to a saved purchase

1. Open the app address your family uses. You land on **Sign In**; choose **Create Account**.
2. Fill in **First Name**, **Last Name**, **Email Address**, **Password** (at least 8 characters) and **Confirm Password**, then press **Create Account**. The message says to check your email.
3. Open the email and click the verification link. The page says **Email Verified!**; choose **Go to Login**. Look in the spam folder if nothing arrives. Until the address is verified, sign-in is refused (see [Problems](#problems)).
4. On **Sign In** enter your email and password and press **Sign In**. A new account has no family yet, so you see **Family Setup**.
5. Choose **Create a New Family**, type a **Family Name** (at least 2 characters), and press **Create Family**. You become the family's Owner and the app opens **Add Purchases**. To join an existing family instead, see [Join a family](#join-a-family).
6. On **Add Purchases** the table already has one empty row. Fill it in:
   - **Name\***: type the product name and press Enter to accept a new name, or pick an existing one.
   - **Category**: pick or type one (optional, but it makes later views useful).
   - **Quantity\***: for example `2`.
   - **Unit\***: already `pcs`; change it to `kg`, `l` and so on if needed.
   - **Price(zł)\***: the price of the line, for example `7.98`.
   - **Date\***: already today.
7. Press **Save**. A green message says **Purchases saved successfully!**
8. Open **View Purchases** in the menu, pick a date range that includes today, and the purchase is listed with the **Sum** of the range.

Fields marked with \* are required.

## Your account

**Menu.** The top bar has **Add Purchases**, **View Purchases**, **Inventory**, **Shopping lists**, **Family Income** and **Family Dashboard**. On a phone, open it with **Open menu**. Your avatar opens the profile panel.

**Profile panel.** It shows your name, whether your email is **Verified**, your family and role, and **Personal Settings**:

- **Edit Personal Information**: first, middle and last name.
- **Change Password**: enter the current password and a new one of at least 8 characters.
- **Change Email Address**: enter the new address and your current password. The app sends a message to both the old and the new address; open the link in it to confirm. After the change you are signed out and sign in with the new address.
- **Logout**: asks for confirmation.

**Forgot your password.** On **Sign In** choose **Forgot your password?**, enter your email, and open the link in the message (it works once, for one hour). Set a new password; all your sessions end and you sign in again. After too many wrong passwords you are asked to wait a few minutes.

## Family

Everything you record belongs to your family. Members see the same purchases, income, inventory and lists; other families never see them.

### Roles

| Role | What it can do |
|---|---|
| Owner | Everything: edit family information, approve or reject join requests, remove members |
| Admin | Sees and edits family data; cannot approve requests or remove members |
| Member | Records and views family data |

### Create a family

After signing in without a family, **Create a New Family** as in step 5 above. A **Family Description** is optional.

### Join a family

1. On **Family Setup** choose **Find and Join an Existing Family**.
2. Type part of the family's name and press **Search Families**.
3. Press **Request to Join** next to the right family. The family's Owner gets an email.
4. **Family Setup** lists **Your Family Join Requests** with their status: Pending, Approved, Rejected or Cancelled, and the Owner's response. Once the status is Approved, you are a member; if the screen does not change, sign out and sign in again.

### Accept an invitation

An Owner or Admin can invite you by email. The email contains a link that opens **Family Invitation** in the app.

1. Create an account with the **same email address the invitation was sent to** and verify it.
2. Sign in, then open the link from the email again. If you open it while signed out, the page asks you to sign in first and does nothing else.
3. The page joins you to the family with the invited role (Admin or Member) and opens **Family Dashboard**.

The page shows the reason when it cannot join you: the link has expired (ask for a new invitation), the invitation was sent to another address (sign in with the invited account), you already belong to a family, or the family no longer exists. Without an invitation, the Owner approves join requests as described above.

### Manage the family (Owner)

Open **Family Dashboard**.

- **Edit Family Info** changes the name and description.
- **Join Requests** lists pending requests with your optional response message; press **Approve** or **Reject**.
- **Family Members** lists everyone with their role; **Remove** asks for confirmation and cannot be undone.

## Purchases

### Add purchases

Open **Add Purchases**. There are three ways to fill the table; all end with **Save**. Rows you save are checked first, and if any item cannot be created nothing is saved and the rows stay on screen.

**By hand.** Fill a row as in the first-use steps. **add** adds an empty row, **copy** duplicates a row, **Remove row** deletes one. **Discount(%)** and **Note** are optional. **Guess Categories** fills empty categories from your earlier purchases of the same name.

**From a CSV file.**

1. In **Select a file type** choose **CSV**.
2. Upload a `.csv` file whose first row is a header and whose columns are, in this order: `name,quantity,unit,price,category,discount,date,note`. Only the first four are required; the date is `YYYY-MM-DD`; a decimal comma needs quotes (`"4,49"`). Example:

```
name,quantity,unit,price,category,discount,date,note
Mleko,2,L,7.98,Dairy,0,2024-03-12,weekly
"Chleb, razowy",1,pcs,"4,49",Bakery,10,2024-03-13,
```

3. The table is replaced by the file's rows. Check and correct them, then **Save**. Lines with fewer than four values are ignored, and an unreadable date becomes today.

**From a receipt photo.**

1. In **Select a file type** choose the shop: **Biedronka**, **Lidl** or **Auchan**.
2. Upload a `.jpg`, `.png` or `.tiff` photo of the receipt: flat, well lit, text sharp. Reading it takes a few seconds and happens in your browser; the photo is not uploaded.
3. The recognised lines fill the table. Always check names, quantities and prices against the receipt, fix mistakes, then **Save**.

Uploading a file replaces what is in the table.

**Add to inventory.** The last column, **Stock**, has **Add to inventory** for each row. When ticked, saving also adds the quantity to the family's stock of that item. If stock for the item already exists, the row's unit must match the stock unit or saving fails.

### View, edit and delete

Open **View Purchases**, choose **Select Date Range**. The list shows name, quantity, unit, price, category, discount, date and note, and the **Sum** of the range. A range that contains more than 20000 purchases is refused; choose a shorter one.

- Row actions: **Edit Purchase** (quantity, unit, price, discount, note) and **Edit Category**.
- Select several rows to **Edit Category** for all of them or **Delete selected**, which asks for confirmation.

## Income

Open **Family Income**. The **Records** tab lists income records for a date range; **Analytics** shows totals, average, count, the top contributor and charts by type and by contributor for a chosen range.

To add a record press **Add Income** and fill in:

- **Date**, **Amount** and **Currency**: pick one or type a code such as `PLN`; a new code is created.
- **Income Type**: pick one or type a new name to create it (for example Salary).
- **Contributor**: the family member who earned it.
- **Periodicity**: One-time, Daily, Weekly, Monthly or Yearly. It describes the record; it does not create repeated records.
- **Note**: optional.

Each record has **Edit** and **Delete** buttons. An income type that records still use cannot be deleted.

## Inventory

Inventory tracks how much of each item the family has at home.

1. Open **Inventory** and press **Add line**.
2. Pick the **Item** (it must exist from an earlier purchase), set the **Unit**, the **Low-stock threshold (min)** and, optionally, the **Current quantity**.
3. The table shows **Qty**, **Unit**, **Min** and a status: **Low stock** when the quantity is at or below the minimum, otherwise **OK**. **Show low stock only** filters the table.

Per row: **Adjust qty** adds or removes stock (a negative **Delta** for use; choose a **Reason**, for example Consumption / use, and an optional note; stock cannot go below zero), **Edit line** changes unit and threshold, and **Movements** shows the history: purchases, manual adjustments, shopping-list check-offs and the initial stock, each with its change and result.

Stock also grows when you save purchases with **Add to inventory** ticked, or tick off a shopping-list line.

## Shopping lists

1. Open **Shopping lists** and press **New list**; give it a name.
2. Open a list with **Open**. Add lines with **Add line**: pick a catalog item (the name is taken from it) or type a **Name on list**, then give **Quantity**, **Unit** and **Priority** (Low, Medium, High).
3. **Fill from low stock** adds a line for every inventory item at or below its minimum, with the missing quantity (at least 1). Tick **Merge with existing lines** to add to lines already on the list instead of skipping those items.
4. In the shop, tick the box on a line when you have bought it. For a line tied to a catalog item the quantity is added to inventory; unticking takes it out again. A line without a catalog item does not change inventory.
5. **Archive** makes a list read-only; **Restore** reopens it. **Delete list** removes the list and its lines after confirmation. **Remove** deletes one line.

## Language

The interface is available in English and Polish. On the sign-in and registration pages use the **Language** selector; when signed in, it is in the profile panel. The choice is saved to your account, so it follows you to other devices. Dates, numbers and amounts follow the language; amounts are in złoty.

## Telegram

The Telegram bot shows your family's spending and income and adds purchases from chat. You need the Telegram app and a family.

**Link your account.**

1. Open the profile panel and find **Telegram**; press **Connect Telegram**.
2. Press **Open Telegram** and start the bot with the link. The bot names the account and asks you to confirm; press the confirm button. Do this within ten minutes. If the message is not from you, ignore it.
3. The profile now says **Connected as @yourname**. **Unlink Telegram** removes the connection; **Cancel linking** withdraws a pending link.

**Use the bot.** Send `/start` to see the totals for today, this month and last month, and buttons:

- **Summary**: recent purchases and top categories.
- **Income**: this month and last month.
- **Add purchase**: choose the date (today, yesterday or a typed `YYYY-MM-DD`), a category, an item (or create one), then send one line with the quantity, unit and the total price of the line, for example `2 pcs 8` or `0.5 kg 12,9`. Optionally add a note, check the summary and press **Create**. **Same day & category** starts the next purchase quickly.

The bot works only in a private chat with you. Purchases made in the bot appear in the web app like any other.

## Problems

| Symptom | What to do |
|---|---|
| "Too many attempts" when signing in | Wait a few minutes and try again |
| "This account needs a new password" | Use **Forgot your password?** to set one |
| "Your email address is not verified yet" when signing in | Open the link in the activation email, or press **Resend verification email** under the message. Setting a new password with **Forgot your password?** also verifies the address |
| No verification or reset email | Check spam; request it again from the sign-in page |
| The invitation link says it cannot join you | Read the reason on the page: expired link, wrong account, already in a family |
| Registration says the email exists | Sign in instead, or reset the password |
| Saving purchases says an item could not be created | Give every row a name; nothing was saved, fix and press **Save** again |
| Saving with **Add to inventory** fails on the unit | Use the unit of the existing stock line, or change that line's unit in **Inventory** |
| Telegram link "expired" | Press **Connect Telegram** again |
| The page keeps returning to sign-in | Your session ended; sign in again |
