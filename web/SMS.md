# Payments from bank SMS, on an iPhone

Your iPhone's own **Shortcuts** app passes each bank message to Site Money. No other app is needed. Works with the laptop app and the online one.

**Before you start:** in **Setup**, the bank account's name must end with its last digits, for example `HDFC 4321`.

## 1. Get the address and the code

In Site Money, open **Bank emails**.

- **Connect bank SMS** shows the address to send to.
- **Connect bank emails > Make code** shows the private code. The same code works for emails and SMS. Making a new one stops the old one, so change it everywhere you used it.

For the laptop app, the iPhone and the laptop must be on the same Wi-Fi, and the app must be running. If your laptop asks whether Node may accept incoming connections, allow it on private networks.

## 2. Make the automation on the iPhone

1. Open **Shortcuts > Automation > +** and choose **Message**.
2. For **Message Contains**, type `Rs`. Leave the sender empty.
3. Choose **Run Immediately**, then **Next**.
4. Choose **New Blank Automation** and add the action **Get Contents of URL**.
5. Put in the address. Open the arrow for more options and set:
   - **Method:** `POST`
   - **Headers:** add one called `Authorization`, with the text `Bearer ` followed by your code
   - **Request Body:** `JSON`. Add a **Text** field called `text`. For its value, choose **Shortcut Input** (the message)
6. To see what happened while testing, add **Show Notification** and choose **Contents of URL**.
7. Save. The first time, the iPhone may ask to allow the local network or the address. Allow it.

Names can differ a little between iOS versions. Some banks write `INR` instead of `Rs`: make a second automation for that word.

## 3. Test it without spending money

Ask someone to text you this, with your own last 4 digits and today's date:

> Sent Rs.10.00 From HDFC Bank A/C *4321 To TEST SHOP On 28/12/26 Ref 612345678901

It should appear under **Payments** in a few seconds. Afterwards, mark it **Personal**.

## Good to know

- **Money out** is added at once. **Money in** waits for you to check it in your bank app, because anyone can send a fake "credited" message. If the bank's email or statement shows it, it is confirmed by itself.
- If the bank sends both an email and an SMS, the payment counts once.
- Messages that are not about a bank account are not kept. They do reach Site Money if they contain the word you chose, so use only your own Wi-Fi with the laptop app: there the message is not encrypted on the way.
- Banks may not send an SMS for small UPI payments. Email covers those.
- When the phone cannot reach the app, that message is missed. The email or the statement brings the payment in later.
