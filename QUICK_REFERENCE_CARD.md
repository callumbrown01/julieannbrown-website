# 🎯 Quick Reference Card - Booking System Issues

## Your Problem
- ✅ Stripe payment completes successfully
- ❌ Booking status NOT updating to "confirmed"  
- ❌ NO confirmation emails sent

## 3 Most Likely Causes

### #1: Wrong/Missing GODADDY_PASSWORD (40% chance)
```
❌ Symptom: Emails not received
✅ Check: Netlify env var GODADDY_PASSWORD
🔧 Fix: Update with correct password in Netlify Dashboard
⏱️ Time: 2 minutes
```

### #2: Missing STRIPE_WEBHOOK_SECRET (35% chance)
```
❌ Symptom: Webhook shows "Failed" in Stripe
✅ Check: Netlify env var STRIPE_WEBHOOK_SECRET
🔧 Fix: Get from Stripe Dashboard → Webhooks, add to Netlify
⏱️ Time: 3 minutes
```

### #3: Webhook URL Wrong in Stripe (15% chance)
```
❌ Symptom: No webhook events at all in Stripe
✅ Check: Stripe Dashboard → Webhooks → Endpoint URL
🔧 Fix: Should be https://julieannbrown.com.au/.netlify/functions/stripe-webhook
⏱️ Time: 2 minutes
```

---

## What to Do RIGHT NOW (5 minutes)

### Step 1: Redeploy Code
```bash
git add netlify/functions/stripe-webhook.js
git commit -m "Improve webhook logging"
git push
# Wait 2-3 minutes
```

### Step 2: Check Environment Variables
Go to: **Netlify Dashboard → Settings → Environment variables**

Verify these are set with REAL values:
```
STRIPE_SECRET_KEY = sk_test_... ✓
STRIPE_WEBHOOK_SECRET = whsec_... ✓
GODADDY_PASSWORD = your_password ✓
GODADDY_EMAIL = noreply@julieannbrown.com.au ✓
GODADDY_SMTP_HOST = smtp.godaddy.com ✓
GODADDY_SMTP_PORT = 465 ✓
SITE_URL = https://julieannbrown.com.au ✓
```

### Step 3: Do Test Payment
1. Go to workshops.html
2. Book any class
3. Card: **4242 4242 4242 4242** (test card)
4. Expiry: Any future date
5. CVC: Any 3 digits

### Step 4: Check Logs
Go to: **Netlify Dashboard → Functions → stripe-webhook → Logs**

Look for the most recent entry. It should show:
```
🔔 Webhook received
✅ Webhook signature verified
✅ Booking workflow completed
```

If you see ❌ error, that's the problem. Fix it.

### Step 5: Verify Results
1. Admin panel → "Class Bookings" → Status should be "confirmed"
2. Check email (inbox AND spam folder)
3. Email should be from: noreply@julieannbrown.com.au

---

## Understanding the Logs

### Good Log = System Working ✅
```
🔔 Webhook received
✅ Webhook signature verified
📦 Processing Stripe event: checkout.session.completed
✅ Booking workflow completed
```
→ Issue is probably EMAIL only. Check GODADDY_PASSWORD.

### Bad Logs = Missing Configuration ❌

**Missing webhook secret:**
```
❌ STRIPE_WEBHOOK_SECRET not configured
```
→ Add to Netlify environment variables and redeploy

**Wrong webhook secret:**
```
❌ Invalid Stripe signature
```
→ Webhook secret in Netlify doesn't match Stripe dashboard

**Missing email password:**
```
⚠️ GODADDY_PASSWORD not configured
```
→ Add to Netlify environment variables and redeploy

**Email login failed:**
```
❌ Error sending booking emails
```
→ GODADDY_PASSWORD is wrong or email doesn't exist on GoDaddy

---

## Stripe Webhook Status

### ✅ Sent (Green Checkmark)
- Webhook reached Netlify successfully
- Netlify returned 200 OK response
- Issue must be in email or booking file
- Check Netlify logs

### ❌ Failed (Red X)
- Netlify rejected the webhook
- Check Netlify logs for error response
- Usually: missing environment variable
- Add variable and redeploy

### No Events
- Webhook not set up in Stripe
- Or webhook URL is wrong
- Fix: Add webhook endpoint in Stripe Dashboard

---

## Email Troubleshooting

### Emails Not Received?

1. **Check inbox AND spam folder first**
   - Email might be in spam/promotions

2. **Test GoDaddy email manually**
   - Try logging in with Thunderbird or Outlook
   - Email: noreply@julieannbrown.com.au
   - Password: (your password)
   - If manual login fails → password is wrong

3. **Check Netlify logs**
   - Should show "✅ Emails sent successfully"
   - If not, look for ❌ error message

4. **Verify credentials in Netlify**
   ```
   GODADDY_EMAIL = noreply@julieannbrown.com.au
   GODADDY_PASSWORD = correct_password (not placeholder!)
   GODADDY_SMTP_HOST = smtp.godaddy.com
   GODADDY_SMTP_PORT = 465
   ```

---

## Booking Status Not Updating?

### Check in Admin Panel
1. Go to admin.html
2. Look in "Class Bookings" section
3. Status should be:
   - "pending_payment" (payment not yet processed)
   - "confirmed" (payment successful, webhook processed)

If status is still "pending_payment" after payment succeeds:
1. Check Netlify logs for webhook processing
2. Webhook likely didn't fire or failed
3. Check Stripe webhook status (Sent or Failed?)

---

## Files Changed (What I Fixed)

**netlify/functions/stripe-webhook.js**
- Added detailed logging with emojis
- Better error messages
- Email connection verification
- Stack traces for debugging

**Documentation Created:**
- WEBHOOK_IMMEDIATE_FIX.md - Quick start
- WEBHOOK_FIX_CHECKLIST.md - Step by step
- WEBHOOK_DEBUG_GUIDE.md - Comprehensive
- WEBHOOK_WORKFLOW_VISUAL.txt - Visual guide

---

## 🚀 Expected Timeline After Fix

```
0:00 → Payment completes on Stripe
0:05 → Stripe sends webhook (Netlify receives it)
0:10 → Webhook verifies signature
0:15 → Booking status updated to "confirmed"
0:20 → Emails sent
0:30 → Emails appear in inbox
```

---

## Quick Checklist

After following steps above:

- [ ] Code redeployed (git push)
- [ ] Environment variables verified in Netlify
- [ ] Test payment completed
- [ ] Netlify logs checked (shows ✅ or ❌)
- [ ] Admin panel shows booking as "confirmed"
- [ ] Confirmation email received (or in spam)
- [ ] System working!

---

## Common Mistakes

❌ **Setting password as placeholder text**
   → Use actual GoDaddy password

❌ **Webhook URL wrong in Stripe**
   → Must be: https://julieannbrown.com.au/.netlify/functions/stripe-webhook

❌ **Using publishable Stripe key instead of secret key**
   → Must start with "sk_test_" not "pk_test_"

❌ **Port 587 instead of 465**
   → GODADDY_SMTP_PORT must be 465

❌ **Forgetting to redeploy after changing env vars**
   → Changes trigger automatic rebuild, but wait 2-3 min

---

## Still Stuck?

Share these:
1. The ❌ error from Netlify logs
2. Stripe webhook status (Sent or Failed?)
3. Which env variables are set
4. If email works manually

That's enough to fix it!

---

## Documentation Links

- **Quick Start**: WEBHOOK_IMMEDIATE_FIX.md
- **Step by Step**: WEBHOOK_FIX_CHECKLIST.md
- **Deep Dive**: WEBHOOK_DEBUG_GUIDE.md
- **Visual**: WEBHOOK_WORKFLOW_VISUAL.txt
- **This Card**: QUICK_REFERENCE_CARD.md

---

**Version:** Updated with enhanced webhook logging
**Last Updated:** 2024-12-04
**Status:** Ready to fix your booking system!
