# Stripe Webhook Testing Guide

## Quick Start

### 1. Install Stripe CLI

**Mac:**
```bash
brew install stripe/stripe-cli/stripe
```

**Linux:**
```bash
curl https://files.stripe.com/stripe-cli/install.sh -O && bash install.sh
```

**Windows:**
Download from https://github.com/stripe/stripe-cli/releases

### 2. Authenticate Stripe CLI

```bash
stripe login
# Follow the browser prompt to authenticate
```

### 3. Start Local Webhook Listener

```bash
# Terminal 1: Start Netlify dev server
npm run dev

# Terminal 2: Listen for Stripe events
stripe listen --forward-to localhost:8888/.netlify/functions/stripe-webhook
```

This will output your signing secret. Copy it for local testing.

### 4. Test Webhook Events

```bash
# Terminal 3: Trigger test events

# Test successful checkout
stripe trigger checkout.session.completed \
  --override metadata.workshopId=workshop-1 \
  --override metadata.workshopTitle="Advanced Painting" \
  --override metadata.userName="Jane Smith" \
  --override customer_email=jane@example.com \
  --override payment_intent=pi_test123456

# Test expired checkout
stripe trigger checkout.session.expired \
  --override metadata.workshopId=workshop-1
```

## Expected Behavior

### On Successful Payment (checkout.session.completed)

**Console logs should show:**
```
🔔 [WEBHOOK] Request received
🔔 [WEBHOOK] POST request detected
🔔 [WEBHOOK] Checking headers...
   - Signature header: present
   - Secret env var: set
✅ [WEBHOOK] Signature verified
📦 [WEBHOOK] Event type: checkout.session.completed
💳 [WEBHOOK] Payment completed: cs_test_xxx
💳 [WEBHOOK] Workshop: workshop-1
💳 [WEBHOOK] User: Jane Smith <jane@example.com>
💾 [WEBHOOK] Saving to Netlify Database...
✅ [WEBHOOK] Saved to Netlify Database: { ... }
💌 [WEBHOOK] Email send claimed: true
📊 [WEBHOOK] Total confirmed participants: 1
✅ [WEBHOOK] Confirmation email sent to customer
💾 [WEBHOOK] Saving to GitHub...
✅ [WEBHOOK] Booking saved to GitHub
✅ [WEBHOOK] Complete
```

**Files updated:**
- ✅ Netlify Database: New booking record
- ✅ data/bookings.json: New commit on GitHub
- ✅ Email: Sent to customer (logs only in local mode)

### On Expired Checkout

```
📦 [WEBHOOK] Event type: checkout.session.expired
⏱️ [WEBHOOK] Marking booking as expired: cs_test_xxx
✅ [WEBHOOK] Booking marked expired
```

## Detailed Testing Scenarios

### Scenario 1: Basic Booking Flow

```bash
# Simulate user completing checkout
stripe trigger checkout.session.completed \
  --override metadata.workshopId=workshop-painting-101 \
  --override metadata.workshopTitle="Beginner Painting Workshop" \
  --override metadata.userName="John Doe" \
  --override customer_email=john@example.com \
  --override payment_intent=pi_1234567890
```

**Check:**
1. Database logs show: "✅ [WEBHOOK] Saved to Netlify Database"
2. GitHub shows new commit in `data/bookings.json`
3. Email confirmation logged

### Scenario 2: Multiple Bookings

```bash
# First booking
stripe trigger checkout.session.completed \
  --override metadata.workshopId=workshop-1 \
  --override metadata.workshopTitle="Workshop A" \
  --override metadata.userName="User One" \
  --override customer_email=user1@example.com

# Second booking (same workshop)
stripe trigger checkout.session.completed \
  --override metadata.workshopId=workshop-1 \
  --override metadata.workshopTitle="Workshop A" \
  --override metadata.userName="User Two" \
  --override customer_email=user2@example.com
```

**Check:**
- Both bookings appear in database
- data/bookings.json contains both under `workshop-1` key
- Total participants count correctly (should be 2)

### Scenario 3: Duplicate Webhook Delivery

```bash
# Simulate Stripe retrying the same event
WEBHOOK_ID="ch_test_$(date +%s)"

stripe trigger checkout.session.completed \
  --override id="$WEBHOOK_ID" \
  --override metadata.workshopId=workshop-1 \
  --override metadata.workshopTitle="Workshop" \
  --override metadata.userName="Duplicate Test" \
  --override customer_email=duplicate@example.com

# Wait a few seconds, then trigger again with same ID
sleep 2
stripe trigger checkout.session.completed \
  --override id="$WEBHOOK_ID" \
  --override metadata.workshopId=workshop-1
```

**Check:**
- Only ONE email sent (not two)
- Database shows only one confirmed booking
- Logs show: "💌 [WEBHOOK] Email send claimed: true" first time, false on retry

### Scenario 4: Missing Metadata

```bash
stripe trigger checkout.session.completed \
  --override customer_email=test@example.com
  # Intentionally missing: workshopId, workshopTitle, userName
```

**Check:**
- Returns 400 error: "Missing metadata"
- No database entry created
- No email sent
- Logs show: "❌ [WEBHOOK] Missing metadata"

### Scenario 5: Missing Signature

```bash
# Manually test without signature
curl -X POST http://localhost:8888/.netlify/functions/stripe-webhook \
  -H "Content-Type: application/json" \
  -d '{"type":"checkout.session.completed"}'
```

**Check:**
- Returns 400 error: "Missing stripe-signature header"
- Logs show: "❌ [WEBHOOK] No stripe-signature header"

## Production Testing

### Before Going Live

1. **Webhook Delivery Test**
   - Go to Stripe Dashboard → Webhooks → stripe-webhook endpoint
   - Click "Send test event" for checkout.session.completed
   - Verify delivery succeeded

2. **Full Integration Test**
   - Make a real test payment using Stripe test card
   - Verify booking appears in database
   - Verify booking.json updated on GitHub
   - Verify email sent to customer

3. **Error Handling**
   - Temporarily break GitHub integration
   - Verify webhook still returns 200 (booking saved to DB)
   - Verify error logged but doesn't block webhook

### Environment Variables

Before deploying to production, verify these are set in Netlify:

```bash
# Check in Netlify Dashboard
Settings → Environment variables

✅ STRIPE_WEBHOOK_SECRET=whsec_live_xxx...
✅ GITHUB_TOKEN=ghp_xxxx...
✅ SITE_URL=https://julieannbrown.com.au
```

## Monitoring in Production

### View Webhook Logs

**Netlify:**
1. Dashboard → Functions → stripe-webhook
2. Click "Logs" tab
3. Filter by emoji prefixes (e.g., "❌" for errors)

**Stripe:**
1. Dashboard → Webhooks → Your endpoint
2. Click "Event deliveries"
3. See which events succeeded/failed
4. Retry failed events manually

### Key Things to Monitor

✅ **Webhook success rate** (should be ~100%)
✅ **Email delivery** (check if customers receiving confirmations)
✅ **Database updates** (verify booking counts increase)
✅ **GitHub commits** (verify bookings.json updates)
✅ **Error rate** (should be < 1%)

## Troubleshooting

### "Signature verification failed"

**Cause:** Wrong webhook secret or corrupted body

**Fix:**
1. Get correct secret from Stripe Dashboard
2. Verify STRIPE_WEBHOOK_SECRET env var is set exactly
3. Check if body is being modified in transit

**Test:**
```bash
stripe trigger checkout.session.completed --override metadata.workshopId=test
# Should show: ✅ [WEBHOOK] Signature verified
```

### "Could not fetch current bookings.json from GitHub"

**Cause:** GitHub token missing or expired

**Fix:**
1. Create new GitHub personal access token
2. Set `GITHUB_TOKEN` env var in Netlify
3. Token needs `repo` scope

**Test:**
```bash
curl -H "Authorization: token YOUR_TOKEN" \
  https://api.github.com/repos/callumbrown01/julieannbrown-website/contents/data/bookings.json
# Should return file contents
```

### "Email send claimed: false" on retry

**This is CORRECT!** It means:
- First webhook call: Email sent ✅
- Retry webhook call: Email NOT sent (prevents duplicates) ✅

This is the idempotency safeguard working as designed.

### No email logs

**Possible causes:**
1. `send-booking-confirmation.js` not deployed
2. Function URL incorrect (check SITE_URL)
3. Network error calling function

**Test:**
```bash
curl -X POST https://julieannbrown.com.au/.netlify/functions/send-booking-confirmation \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "email": "test@example.com",
    "workshopTitle": "Test Workshop",
    "bookingRef": "ref123",
    "totalParticipants": 1
  }'
# Should return: {"success": true, "message": "Confirmation email queued"}
```

## Test Card Numbers

Use these Stripe test cards (require any future expiry + any CVC):

| Card | Use Case |
|------|----------|
| 4242 4242 4242 4242 | Standard success |
| 4000 0000 0000 0002 | Card declined |
| 4000 0000 0000 0069 | Expired card |
| 5555 5555 5555 4444 | Mastercard success |

## Tips

1. **Keep logs open** while testing to see real-time events
2. **Use unique email addresses** for each test to avoid conflicts
3. **Check both sources**: Database AND GitHub to verify sync
4. **Test retries** by running same trigger twice
5. **Rotate tokens** regularly for security

## Questions?

- Stripe Webhook Docs: https://stripe.com/docs/webhooks
- Netlify Functions: https://docs.netlify.com/functions/overview/
- GitHub API: https://docs.github.com/en/rest/repos/contents
