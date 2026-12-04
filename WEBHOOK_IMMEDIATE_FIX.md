# 🎯 Webhook Issue - Root Cause Analysis & Immediate Actions

## Your Symptoms
- ✅ Stripe payment completes (success in Stripe UI)
- ❌ Booking NOT updated to "confirmed"
- ❌ NO confirmation emails received

## Root Causes (in order of likelihood)

### #1: GODADDY_PASSWORD Not Set or Wrong (40% likelihood)
**Why:** When webhook tries to send emails and password is missing/wrong:
- Emails silently fail (function doesn't throw error)
- Booking status MIGHT still update (but no email notification)

**Check:**
```
Netlify Dashboard → Settings → Environment variables

GODADDY_PASSWORD = must_be_actual_password_not_placeholder
```

**Test:**
1. Try logging into noreply@julieannbrown.com.au manually using email client
2. If login fails → password is wrong
3. Update in Netlify → Redeploy

---

### #2: STRIPE_WEBHOOK_SECRET Not Configured (35% likelihood)
**Why:** Stripe webhook verification fails, endpoint returns 403, Stripe marks as "Failed"

**Check:**
```
Netlify Dashboard → Environment variables

STRIPE_WEBHOOK_SECRET = whsec_... (must be set, not empty)
```

**AND in Stripe:**
1. Stripe Dashboard → Developers → Webhooks
2. Find endpoint for `stripe-webhook`
3. If endpoint is red/failed → webhook isn't reaching Netlify
4. Click event → Check response (likely 400 or 403)

**Fix:**
1. Get actual webhook secret from Stripe
2. Add to Netlify environment variables
3. Redeploy
4. Click "Resend" on failed event in Stripe

---

### #3: Webhook URL Wrong in Stripe (15% likelihood)
**Why:** Stripe is sending webhook to wrong URL, Netlify never receives it

**Check in Stripe Dashboard:**
1. Developers → Webhooks
2. Find your endpoint
3. URL should be:
   ```
   https://julieannbrown.com.au/.netlify/functions/stripe-webhook
   ```
   
**If URL is wrong:**
1. Delete endpoint
2. Add new endpoint:
   - URL: `https://julieannbrown.com.au/.netlify/functions/stripe-webhook`
   - Events: ✓ checkout.session.completed, ✓ checkout.session.expired
3. Copy the new Signing secret
4. Update STRIPE_WEBHOOK_SECRET in Netlify
5. Redeploy

---

### #4: STRIPE_SECRET_KEY Wrong or Placeholder (5% likelihood)
**Why:** While this would affect payment creation, if payment succeeded in Stripe, this is likely OK

**But check anyway:**
```
STRIPE_SECRET_KEY = sk_test_... (not placeholder)
```

---

## 🏃 IMMEDIATE ACTION PLAN (Do This Now)

### Action 1: Deploy the Improved Webhook (1 min)
The improved `stripe-webhook.js` has better logging. Just redeploy:
```bash
git push
# Wait 2-3 min for Netlify rebuild
```

---

### Action 2: Verify Netlify Environment Variables (2 min)

Go to: **Netlify Dashboard → Settings → Environment variables**

**Verify these are set (not empty, not placeholder):**

```
✓ STRIPE_SECRET_KEY = sk_test_... (your actual key)
✓ STRIPE_WEBHOOK_SECRET = whsec_... (your actual secret)
✓ SITE_URL = https://julieannbrown.com.au
✓ GODADDY_EMAIL = noreply@julieannbrown.com.au
✓ GODADDY_PASSWORD = your_actual_password
✓ GODADDY_SMTP_HOST = smtp.godaddy.com
✓ GODADDY_SMTP_PORT = 465
```

**If any are placeholder or empty:**
1. Update them with real values
2. Netlify automatically redeploys
3. Wait 2-3 minutes

---

### Action 3: Check Netlify Logs (2 min)

After redeploy, do a test payment:

1. Go to workshops.html
2. Book a class with test card: 4242 4242 4242 4242
3. Complete payment
4. **Immediately** go to:
   - Netlify Dashboard → Functions → stripe-webhook → Logs
5. Look for new log entries

**Copy the logs and read them:**

If you see:
```
🔔 Webhook received
✅ Webhook signature verified
📦 Processing Stripe event: checkout.session.completed
✅ Booking workflow completed
```
→ **Webhook is working! Issue is email config.**

If you see:
```
❌ STRIPE_WEBHOOK_SECRET not configured
```
→ **Environment variable not set. Update in Netlify.**

If you see:
```
❌ GODADDY_PASSWORD not configured
```
→ **Email password not set. Update in Netlify.**

---

### Action 4: Verify Stripe Webhook Status (1 min)

1. Stripe Dashboard → Developers → Webhooks
2. Click your endpoint
3. Look at recent events
4. For your test payment, look for "checkout.session.completed"
5. Click on it
6. Check the status bar:
   - ✅ **Sent** = webhook reached Netlify successfully
   - ❌ **Failed** = Netlify rejected it (error in logs)

If **Failed**:
1. Click the event
2. Scroll down to see the response
3. It will show HTTP status code (400, 403, 500, etc.)
4. Check Netlify logs for the matching error
5. Fix based on the error message

---

### Action 5: Test Email Configuration (3 min)

If webhook is working but emails not sent:

1. Test GoDaddy email login manually:
   - Use Thunderbird or Outlook
   - Email: noreply@julieannbrown.com.au
   - Password: (try your current password)
   - SMTP: smtp.godaddy.com
   - Port: 465
   - If login fails → password is wrong

2. If manual login fails:
   - Reset GoDaddy email password
   - Update GODADDY_PASSWORD in Netlify
   - Redeploy
   - Test payment again

---

## 📊 Diagnostic Flowchart

```
Payment succeeds in Stripe UI?
├─ YES (you confirmed this)
│  │
│  └─ Go to Netlify Logs immediately after test payment
│     │
│     ├─ Logs show "✅ Webhook signature verified"?
│     │  ├─ YES → Webhook is reaching Netlify
│     │  │        Go to ACTION 5 (email issue)
│     │  │
│     │  └─ NO → Webhook not reaching Netlify
│     │          Go to ACTION 3 (env variables)
│     │
│     └─ No logs at all?
│        └─ Webhook URL wrong in Stripe
│           Go to ACTION 2 (Stripe setup)
│
└─ NO
   └─ Payment not completing - different issue
      (But you said it succeeds, so ignore this)
```

---

## 🔍 What The Improved Webhook Now Does

The updated `stripe-webhook.js` logs exactly what's happening:

```javascript
// Now logs:
🔔 Webhook received
✅ Webhook signature verified
📦 Processing Stripe event: checkout.session.completed
💳 Payment completed for session: cs_test_xxx
✏️ Updated existing booking at index 0
💾 Bookings saved successfully
📧 Attempting to send confirmation emails (1 total confirmed)
✅ User confirmation email sent
✅ Jules notification email sent
✅ Booking workflow completed
```

Each emoji/step tells you where it succeeded or failed.

---

## 🎯 Expected Result Timeline

After fixing the issues:

```
0:00 → You click "Complete Payment"
0:05 → You're redirected to success page
0:10 → Stripe sends webhook to Netlify
0:15 → Webhook updates booking to "confirmed"
0:20 → Webhook sends emails
0:30 → Emails appear in inbox (sometimes takes a minute)
```

---

## ⚡ Quick Priority List

Do these in order:

1. **Update Netlify environment variables** (most likely culprit)
   - Especially GODADDY_PASSWORD
   
2. **Check Netlify logs** after a test payment
   - Logs will tell you exactly what's wrong
   
3. **Verify Stripe webhook endpoint exists**
   - And has the right URL
   - And webhook secret is set in Netlify
   
4. **Test email manually** if webhook logs say emails failed
   - Try GoDaddy email login with your password
   
5. **Resend webhook from Stripe** if everything looks right
   - Stripe Dashboard → Webhooks → Click event → Resend

---

## 🚨 After You Fix It

Once everything is working:

1. ✅ Payments complete
2. ✅ Stripe shows webhook as "Sent"
3. ✅ Netlify logs show successful processing
4. ✅ Booking status changes to "confirmed"
5. ✅ Confirmation emails arrive
6. ✅ Admin dashboard updated

Then you're done! The system works.

---

## 📞 Still Stuck?

Share these details:
1. **Error from Netlify logs** (copy the ❌ line)
2. **Stripe webhook event status** (Sent or Failed?)
3. **Which env variables are set** (use checklist above)
4. **Email works manually?** (test GoDaddy login)

That's enough to pinpoint the exact issue.
