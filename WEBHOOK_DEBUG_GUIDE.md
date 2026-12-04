# 🔧 Webhook Debugging Guide - Booking System Issues

## Current Problem
✗ Stripe payment is confirmed (you see success in Stripe UI)
✗ Booking status is NOT updating to "confirmed"
✗ Confirmation emails are NOT being sent

## Root Causes to Check

### 1. ❌ Webhook Endpoint Not Receiving Events

**Check if Stripe is sending webhooks:**
1. Go to Stripe Dashboard → Developers → Webhooks
2. Find your endpoint (should be `https://your-site.netlify.app/.netlify/functions/stripe-webhook`)
3. Click on it → **Events**
4. Look for `checkout.session.completed` events
5. Check if they show:
   - ✅ **Sent** (green checkmark) - good!
   - ❌ **Failed** (red X) - bad! The endpoint isn't responding correctly

**If Failed:**
- Stripe couldn't reach your webhook endpoint
- The webhook URL might be wrong
- Or the function is returning an error

**If No Events at All:**
- Stripe webhook might not be configured
- Or the payment succeeded before webhook was set up

---

### 2. ❌ Webhook URL Not Configured in Stripe

**You may need to add or verify the webhook:**

1. Go to Stripe Dashboard → Developers → Webhooks
2. Click **Add endpoint**
3. Endpoint URL should be:
   ```
   https://julieannbrown.com.au/.netlify/functions/stripe-webhook
   ```
   OR if using Netlify domain:
   ```
   https://your-netlify-site-name.netlify.app/.netlify/functions/stripe-webhook
   ```
4. Events to select:
   - ☑️ `checkout.session.completed` (REQUIRED)
   - ☑️ `checkout.session.expired` (optional)
5. Click **Add endpoint**
6. Copy the **Signing secret** (starts with `whsec_`)
7. Add to Netlify environment variables:
   ```
   STRIPE_WEBHOOK_SECRET = whsec_your_secret_here
   ```

---

### 3. ❌ Email Configuration Missing

The webhook function tries to send emails but silently fails if credentials are missing.

**Check these Netlify environment variables are set:**
```
GODADDY_EMAIL = noreply@julieannbrown.com.au
GODADDY_PASSWORD = your_actual_password (not a placeholder)
GODADDY_SMTP_HOST = smtp.godaddy.com
GODADDY_SMTP_PORT = 465
```

**Common mistakes:**
- Password is wrong or placeholder
- Email address doesn't exist on GoDaddy
- SMTP port is wrong (should be 465, not 587)

---

## Step-by-Step Debugging

### Step 1: Check Netlify Function Logs

This will show you EXACTLY what's happening:

1. Go to **Netlify Dashboard**
2. Click your site
3. Go to **Functions**
4. Click **stripe-webhook**
5. Click **Logs** tab
6. Look for recent webhook executions
7. Copy any error messages

**What to look for:**
- `STRIPE_WEBHOOK_SECRET not configured` → Missing env var
- `Invalid stripe signature` → Webhook URL wrong
- `GODADDY_PASSWORD not configured` → Email env var missing
- `Error sending booking emails` → Email credentials wrong

---

### Step 2: Manually Test Webhook Verification

Add this test webhook to Stripe to verify signature verification works:

1. In Netlify functions logs, run a manual test with curl:
```bash
# This simulates a Stripe webhook
curl -X POST https://your-site.netlify.app/.netlify/functions/stripe-webhook \
  -H "Content-Type: application/json" \
  -H "Stripe-Signature: test_signature" \
  -d '{"type":"test"}'
```

Expected response:
- ✅ 400 (Bad Request) with "Invalid Stripe signature" - CORRECT!
- ❌ 500 (Server Error) - Function is broken
- ❌ 403 (Forbidden) with "Missing webhook secret" - Env var not set

---

### Step 3: Verify Bookings Are Being Created

Even if webhook fails, the booking should exist in `data/bookings.json`:

1. In Netlify Functions, go to **create-booking** → **Logs**
2. Look for logs after each test payment
3. Should show:
   ```
   Booking created for workshop: w1-student-painting
   ```

If you see these logs, the payment created the initial booking. The issue is in the webhook update.

---

### Step 4: Check Stripe Test Payment Status

1. Go to Stripe Dashboard → Payments
2. Find your test payment
3. Click on it
4. Scroll down to **Events**
5. Look for:
   - ✅ `payment_intent.succeeded` - payment processed
   - ✅ `checkout.session.completed` - checkout finished
   - ⚠️ Check if webhook was attempted for each

---

## Quick Fixes

### Fix 1: Ensure All Environment Variables Are Set

```bash
# In Netlify Dashboard → Settings → Environment variables

# REQUIRED:
STRIPE_SECRET_KEY = sk_test_your_actual_key
STRIPE_WEBHOOK_SECRET = whsec_your_webhook_secret
SITE_URL = https://julieannbrown.com.au

# FOR EMAILS:
GODADDY_EMAIL = noreply@julieannbrown.com.au
GODADDY_PASSWORD = your_actual_password
GODADDY_SMTP_HOST = smtp.godaddy.com
GODADDY_SMTP_PORT = 465
```

**After setting, REDEPLOY:**
```bash
git add .
git commit -m "environment variables updated"
git push
# Wait 2-3 minutes for Netlify rebuild
```

---

### Fix 2: Update Stripe Webhook URL

If you've never set the webhook or it's pointing to the wrong URL:

1. Stripe Dashboard → Developers → Webhooks
2. If existing webhook shows failed events:
   - Click on it → **Delete endpoint**
3. Click **Add endpoint** (or **+ Add endpoint**)
4. Set URL to:
   ```
   https://julieannbrown.com.au/.netlify/functions/stripe-webhook
   ```
   (Use your actual domain, not netlify.app subdomain)
5. Select events:
   - ☑️ `checkout.session.completed`
   - ☑️ `checkout.session.expired`
6. Click **Add endpoint**
7. Click on the endpoint → Copy **Signing secret**
8. Add to Netlify:
   ```
   STRIPE_WEBHOOK_SECRET = whsec_...
   ```
9. Redeploy your site

---

### Fix 3: Verify Webhook Endpoint Route in Netlify

Your `netlify.toml` has:
```toml
[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/:splat"
  status = 200
```

This means:
- `/api/stripe-webhook` → `/.netlify/functions/stripe-webhook`

**But Stripe expects:**
- `/.netlify/functions/stripe-webhook` (direct, not via /api/)

**Fix: Update netlify.toml**

Add this redirect BEFORE the existing one:
```toml
[[redirects]]
  from = "/.netlify/functions/*"
  to = "/.netlify/functions/:splat"
  status = 200

[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/:splat"
  status = 200
```

---

## Testing Checklist

After making fixes, test in this order:

### Test 1: Webhook Endpoint Responds
```bash
# Should return 400 (invalid signature) if STRIPE_WEBHOOK_SECRET is set
curl -v https://julieannbrown.com.au/.netlify/functions/stripe-webhook \
  -X POST \
  -H "Stripe-Signature: invalid"
```

Expected: `400` or `403` error (NOT 500 or 404)

### Test 2: Create a Test Payment
1. Go to workshops page
2. Click Book on any class
3. Use test card: **4242 4242 4242 4242**
4. Complete payment
5. Check these in order:

**Check A: Booking Created?**
- Go to admin.html
- Look in Class Bookings
- Should show your test payment as "pending_payment" or "confirmed"

**Check B: Webhook Triggered?**
- Netlify Dashboard → Functions → stripe-webhook → Logs
- Should show new log entry within 10 seconds
- Should say "Processing Stripe event: checkout.session.completed"

**Check C: Booking Updated?**
- Refresh admin.html
- Booking should now show "confirmed" (not "pending_payment")

**Check D: Email Received?**
- Check your email inbox
- Should have confirmation from noreply@julieannbrown.com.au
- Also check spam folder

---

## Common Issues & Solutions

### ❌ Webhook shows "Failed" in Stripe

**Problem:** Stripe tried to send webhook but got an error response

**Solutions:**
1. Check function logs for error messages
2. Verify STRIPE_WEBHOOK_SECRET is set correctly (must match Stripe dashboard)
3. Verify endpoint URL is exactly: `https://julieannbrown.com.au/.netlify/functions/stripe-webhook`
4. Wait 5 minutes and retry from Stripe dashboard (use the "Resend" button on the event)

---

### ❌ No webhook events at all in Stripe

**Problem:** Stripe thinks the webhook endpoint doesn't exist

**Solutions:**
1. Verify webhook is added in Stripe dashboard
2. Check the endpoint URL is correct (no typos)
3. Try a test webhook from Stripe dashboard (look for "Send test event" button)
4. If test webhook fails, the endpoint URL is wrong

---

### ❌ Booking status stays "pending_payment"

**Problem:** Webhook processed but didn't update the booking

**Solutions:**
1. Check function logs for errors
2. Verify booking was actually created (check bookings.json structure)
3. Look for "Booking confirmed for w1-..." in logs
4. If you see this log but status didn't change, the JSON save might be failing

---

### ❌ Emails aren't sent

**Problem:** Webhook runs but emails silently fail

**Solutions:**
1. Check Netlify logs for "Error sending booking emails:"
2. Verify GODADDY_PASSWORD is set (not empty or placeholder)
3. Test GoDaddy email login manually in an email client
4. Verify GODADDY_EMAIL exists and can send mail
5. Try testing with a simple test card to trigger webhook multiple times

---

## Advanced Debugging

### View Function Logs in Real-Time
```bash
# Using Netlify CLI (if installed)
netlify functions:invoke stripe-webhook --payload '{"type":"test"}'
```

### Manually Resend a Webhook from Stripe
1. Stripe Dashboard → Developers → Webhooks
2. Click your endpoint
3. Find the failed event
4. Click the event to view details
5. Click **Resend** button at top
6. Watch Netlify logs immediately after

### Check bookings.json File Status
The file should exist at: `/data/bookings.json`

Expected structure:
```json
{
  "w1-student-painting": [
    {
      "id": "cs_test_...",
      "name": "Test User",
      "email": "user@example.com",
      "status": "confirmed",
      "stripeSessionId": "cs_test_...",
      "createdAt": "2024-01-01T12:00:00.000Z",
      "confirmedAt": "2024-01-01T12:00:05.000Z",
      "workshopTitle": "Student Painting Class"
    }
  ]
}
```

If status shows "pending_payment", the webhook didn't update it.

---

## Next Steps

1. **Check Netlify function logs** - look for error messages
2. **Verify all environment variables** are set correctly
3. **Confirm Stripe webhook** is added with correct URL
4. **Test with test card** again after fixes
5. **Monitor logs** as payment processes

If you still have issues after these steps, provide:
- Error message from Netlify function logs
- Stripe webhook endpoint URL
- Confirmation that environment variables are set
