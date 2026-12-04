# 🚀 Quick Fix Checklist for Webhook Issues

## 🔴 Your Issue Summary
- ✅ Payment succeeds (confirmed in Stripe UI)
- ❌ Webhook is not updating booking status to "confirmed"
- ❌ Emails are not being sent

## ✅ STEP 1: Check Netlify Environment Variables (5 min)

Go to **Netlify Dashboard → Settings → Environment variables**

### Required Variables Check:

#### 1. Stripe Configuration
```
STRIPE_SECRET_KEY = sk_test_your_actual_key_here
✓ MUST start with "sk_test_" (for test) or "sk_live_" (for production)
✓ NOT a placeholder - must be your actual key from Stripe dashboard
```

**If missing/wrong:**
1. Go to https://dashboard.stripe.com/apikeys
2. Make sure you're in **Test Mode** (toggle in top left)
3. Copy the full **Secret Key** (not the publishable key)
4. Update in Netlify environment variables
5. **Redeploy** (settings automatically trigger rebuild)

---

#### 2. Webhook Configuration
```
STRIPE_WEBHOOK_SECRET = whsec_your_webhook_secret_here
✓ MUST start with "whsec_"
✓ NOT empty or placeholder
```

**If missing/wrong:**
1. Go to Stripe Dashboard → **Developers** → **Webhooks**
2. Find or create webhook endpoint:
   - URL: `https://julieannbrown.com.au/.netlify/functions/stripe-webhook`
   - Events: ✓ checkout.session.completed, ✓ checkout.session.expired
3. Copy the **Signing secret** (starts with `whsec_`)
4. Update in Netlify: `STRIPE_WEBHOOK_SECRET = whsec_...`
5. **Redeploy**

---

#### 3. Email Configuration
```
GODADDY_EMAIL = noreply@julieannbrown.com.au
GODADDY_PASSWORD = your_actual_password
GODADDY_SMTP_HOST = smtp.godaddy.com
GODADDY_SMTP_PORT = 465
✓ Password MUST be correct - this is why emails are failing
✓ Port MUST be 465 (secure connection)
```

**If emails aren't sending:**
1. Test GoDaddy email login manually in an email client
2. Verify password is correct (not changed recently)
3. Confirm email account exists on GoDaddy
4. Update all 4 email variables in Netlify
5. **Redeploy**

---

#### 4. Site URL
```
SITE_URL = https://julieannbrown.com.au
✓ Must match your actual domain
✓ No trailing slash
```

---

### ✅ Checklist:
- [ ] STRIPE_SECRET_KEY is set (not placeholder)
- [ ] STRIPE_WEBHOOK_SECRET is set (not placeholder)
- [ ] GODADDY_EMAIL is correct
- [ ] GODADDY_PASSWORD is correct (test it!)
- [ ] GODADDY_SMTP_HOST is set
- [ ] GODADDY_SMTP_PORT is 465
- [ ] SITE_URL is set
- [ ] After changes, **redeploy** the site

---

## ✅ STEP 2: Verify Stripe Webhook Configuration (5 min)

1. Go to **Stripe Dashboard → Developers → Webhooks**
2. Look for endpoint ending with `stripe-webhook`
3. Check if it shows:
   - ✅ **Sent** (green checkmark on events) → Webhook is reaching Netlify
   - ❌ **Failed** (red X on events) → Netlify is rejecting the webhook

**If webhook shows "Failed":**
1. Click on the failed event
2. Click the **Resend** button
3. Go to **Netlify Dashboard → Functions → stripe-webhook → Logs**
4. Look for error message in the logs
5. Common error: `STRIPE_WEBHOOK_SECRET not configured` → You missed Step 1

**If no events at all:**
1. The webhook endpoint isn't set up yet
2. Click **+ Add endpoint**
3. URL: `https://julieannbrown.com.au/.netlify/functions/stripe-webhook`
4. Events to select:
   - ☑️ `checkout.session.completed`
   - ☑️ `checkout.session.expired`
5. Click **Add endpoint**
6. Copy the **Signing secret**
7. Add to Netlify: `STRIPE_WEBHOOK_SECRET = ...`
8. Redeploy

---

## ✅ STEP 3: Check Netlify Function Logs (3 min)

This tells you EXACTLY what's happening:

1. Go to **Netlify Dashboard → Your Site**
2. Click **Functions**
3. Click **stripe-webhook**
4. Click **Logs** tab
5. Look for recent entries

### What to look for:

**Good log entries (payment is working):**
```
🔔 Webhook received
✅ Webhook signature verified
📦 Processing Stripe event: checkout.session.completed
💳 Payment completed for session: cs_test_...
✏️ Updated existing booking at index 0
💾 Bookings saved successfully
📧 Attempting to send confirmation emails (1 total confirmed)
✅ Emails sent successfully
✅ Booking workflow completed
```

**Problem log entries (something is wrong):**
```
❌ STRIPE_WEBHOOK_SECRET not configured
   → Fix: Add to Netlify environment variables and redeploy

❌ Invalid Stripe signature
   → Fix: Webhook secret in Netlify doesn't match Stripe dashboard
   
❌ GODADDY_PASSWORD not configured
   → Fix: Add to Netlify environment variables and redeploy

❌ Error sending booking emails
   → Fix: GODADDY_PASSWORD is wrong or email doesn't exist on GoDaddy

❌ Error saving bookings
   → Fix: File system issue - rare, restart Netlify build
```

---

## ✅ STEP 4: Test the Workflow (2 min)

After fixing environment variables and checking logs:

1. Go to **workshops.html**
2. Click **Book** on any class
3. Use test card: **4242 4242 4242 4242**
   - Expiry: 12/25 (any future month/year)
   - CVC: 123 (any 3 digits)
4. Complete payment
5. **Immediately check:**
   - Netlify logs (should show webhook processing)
   - Admin panel → Class Bookings (should show "confirmed")
   - Your email (should have confirmation email)

### Expected Timeline:
- 0 sec: Payment completes → redirected to success page
- 1-5 sec: Webhook fires → logs appear in Netlify
- 5-10 sec: Booking status updates to "confirmed"
- 10-20 sec: Confirmation emails arrive (or spam folder)

---

## 🎯 If Still Not Working After All Steps:

**Check these in order:**

1. **Netlify Logs** (most important!)
   - Go to: Netlify Dashboard → Functions → stripe-webhook → Logs
   - Copy the ERROR message
   - Use the error messages in the WEBHOOK_DEBUG_GUIDE.md to find the fix

2. **Stripe Event Status**
   - Stripe Dashboard → Developers → Webhooks → Your Endpoint
   - Click on a recent payment event
   - Does it show:
     - ✅ **Sent** = Webhook reached Netlify
     - ❌ **Failed** = Netlify rejected it (check env vars)

3. **Booking File Status**
   - Netlify Dashboard → Functions → create-booking → Logs
   - Look for: "Booking created for workshop: w1-..."
   - If this log exists, booking WAS created (issue is in webhook update)

4. **Email Configuration**
   - Try testing GoDaddy email manually
   - Use an email client like Thunderbird
   - If email login fails manually, password is wrong
   - Or email account doesn't exist

---

## 📝 Summary of Changes Made

I've improved the webhook function with:
- ✅ **Better logging** - will show exactly where it fails
- ✅ **Better error handling** - catches missing env vars earlier
- ✅ **Email verification** - tests SMTP connection before sending
- ✅ **Missing booking handling** - creates booking if not found in webhook
- ✅ **Clearer error messages** - tells you which variable to fix

The function now outputs logs like:
```
🔔 Webhook received
✅ Webhook signature verified
📦 Processing Stripe event: checkout.session.completed
💳 Payment completed for session: cs_test_xxx
✏️ Updated existing booking
💾 Bookings saved successfully
📧 Attempting to send confirmation emails
✅ Emails sent successfully
```

This makes it easy to see where the process breaks.

---

## 🚀 Expected Result After Fix

1. ✅ Payments complete successfully
2. ✅ Stripe shows webhook as "Sent"
3. ✅ Netlify logs show successful processing
4. ✅ Booking status changes from "pending_payment" to "confirmed"
5. ✅ Confirmation emails arrive in inbox
6. ✅ Admin dashboard shows booking as confirmed

---

## Need Help?

If you're still stuck after following these steps:
1. Check **Netlify function logs** for the error message
2. Find that error in **WEBHOOK_DEBUG_GUIDE.md**
3. Follow the specific fix for that error

The improved logging should pinpoint the exact issue!
