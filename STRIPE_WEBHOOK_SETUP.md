# Stripe Webhook Setup & Configuration

## Overview

The Stripe webhook (`stripe-webhook.js`) now handles the complete booking flow:

1. **Receives payment completion** from Stripe
2. **Saves to Netlify Database** (Postgres) - primary storage
3. **Sends user confirmation email** via `send-booking-confirmation.js`
4. **Saves to GitHub** (`data/bookings.json`) - backup/version control
5. **Marks payments as expired** when checkout session expires

## Architecture

### Database Storage (Primary)
- Uses Netlify's provisioned Postgres database via `@netlify/database`
- Bookings table with full transaction support
- Atomic operations prevent duplicate confirmations

### Backup Storage
- `data/bookings.json` committed to GitHub
- Provides historical record and audit trail
- Synced automatically via webhook

### Email Notifications
- **Customer confirmation**: Via `send-booking-confirmation.js` (new function)
- **Admin notification**: Configure in Netlify UI (email forwarding)

## Environment Variables Required

Set these in your Netlify site's environment variables:

```env
# Stripe Webhook Secret
STRIPE_WEBHOOK_SECRET=whsec_live_xxx...

# GitHub Token (for saving bookings to repo)
GITHUB_TOKEN=ghp_xxxx...

# Site URL (for email confirmations)
SITE_URL=https://julieannbrown.com.au
```

## Stripe Configuration

### 1. Get Your Webhook Secret

1. Go to [Stripe Dashboard](https://dashboard.stripe.com/webhooks)
2. Click on "Create endpoint"
3. Enter your webhook URL:
   ```
   https://julieannbrown.com.au/.netlify/functions/stripe-webhook
   ```
4. Select these events:
   - `checkout.session.completed`
   - `checkout.session.expired`
5. Copy the signing secret (starts with `whsec_`)
6. Add to Netlify environment variables as `STRIPE_WEBHOOK_SECRET`

### 2. Test the Webhook

Using Stripe CLI (local testing):

```bash
# Install Stripe CLI
# Then:
stripe listen --forward-to localhost:8888/.netlify/functions/stripe-webhook
stripe trigger checkout.session.completed
```

## Netlify Configuration

### Database Setup

The database is automatically provisioned by Netlify. The bookings table is created by the database initialization code.

### Environment Variables

In your Netlify site settings (Settings → Environment variables):

```env
STRIPE_WEBHOOK_SECRET=whsec_live_xxx...
GITHUB_TOKEN=ghp_xxxx...
SITE_URL=https://julieannbrown.com.au
```

### Email Configuration

For Jules' admin notification:

1. Go to Netlify Site Settings
2. Configure email notifications to `jules@julieannbrown.com.au`
3. Test by making a booking

## How It Works

### Payment Received → Webhook Triggered

```
User pays via Stripe checkout
    ↓
Stripe webhook sends event to your endpoint
    ↓
stripe-webhook.js verifies signature
    ↓
confirmBooking() saves to Netlify Database
    ↓
claimEmailSend() ensures single email send
    ↓
send-booking-confirmation.js email to user
    ↓
saveBookingToGithub() commits to bookings.json
    ↓
✓ 200 response to Stripe
```

### Webhook Handler Flow

```javascript
// 1. Verify Stripe signature
verifyStripeSignature(rawBody, signature, secret)
  ↓
// 2. Parse event
const stripeEvent = JSON.parse(event.body)
  ↓
// 3. Handle checkout.session.completed
if (stripeEvent.type === 'checkout.session.completed') {
  
  // 4. Save to Netlify Database
  await confirmBooking({
    sessionId: session.id,
    workshopId,
    workshopTitle,
    name: userName,
    email: userEmail,
    paymentId: session.payment_intent
  });
  
  // 5. Claim email send right (prevent duplicates)
  const shouldSendEmail = await claimEmailSend(session.id);
  
  if (shouldSendEmail) {
    // 6. Count confirmed participants
    const totalParticipants = await countConfirmed(workshopId);
    
    // 7. Send user confirmation email
    await fetch('/.netlify/functions/send-booking-confirmation', {
      method: 'POST',
      body: JSON.stringify({
        name: userName,
        email: userEmail,
        workshopTitle,
        bookingRef: session.id,
        totalParticipants
      })
    });
  }
  
  // 8. Save to GitHub backup
  await saveBookingToGithub({
    id: session.id,
    name: userName,
    email: userEmail,
    status: 'confirmed',
    workshopTitle
  });
}
```

## Logging

The webhook uses structured logging with emoji prefixes:

```
🔔 [WEBHOOK] - Main flow
💳 [WEBHOOK] - Payment processing
💾 [WEBHOOK] - Database/file operations
💌 [WEBHOOK] - Email operations
📊 [WEBHOOK] - Analytics/counting
✅ [WEBHOOK] - Success
❌ [WEBHOOK] - Errors
⚠️ [WEBHOOK] - Warnings
```

View logs in Netlify:
- Dashboard → Functions → stripe-webhook → Logs

## Testing

### Local Testing

1. Start dev server:
   ```bash
   npm run dev
   ```

2. Use Stripe CLI to trigger test events:
   ```bash
   stripe listen --forward-to localhost:8888/.netlify/functions/stripe-webhook
   stripe trigger checkout.session.completed --override metadata.workshopId=workshop-1,metadata.workshopTitle=test,metadata.userName=Test\ User customer_email=test@example.com
   ```

### Production Testing

1. Create a test payment in Stripe Dashboard
2. Use Stripe test card: `4242 4242 4242 4242`
3. Any future date, any CVC
4. Verify:
   - Database updated: Check Netlify Database UI
   - GitHub updated: Check `data/bookings.json` commit history
   - Email sent: Check customer's email

## Troubleshooting

### Webhook not firing
- Check Stripe webhook endpoint is active
- Verify webhook URL is correct
- Check Stripe Dashboard → Webhooks → Event deliveries

### Database not updating
- Verify `GITHUB_TOKEN` is set
- Check Netlify Functions logs for database errors
- Ensure `@netlify/database` is in dependencies

### Email not sending
- Check `send-booking-confirmation.js` logs
- Verify `SITE_URL` environment variable is set
- Ensure function is accessible at `/.netlify/functions/send-booking-confirmation`

### GitHub save failing
- Verify `GITHUB_TOKEN` has repo write access
- Check token hasn't expired
- Verify `data/bookings.json` exists in repo

## Security

### Signature Verification
- All Stripe events verified with HMAC-SHA256
- Signature must be < 5 minutes old
- Protects against forged requests

### Email Protection
- Email send is atomic (can only send once per payment)
- Uses `claimEmailSend()` to prevent duplicate emails
- Failures don't break booking confirmation

### GitHub Authentication
- Uses personal access token (PAT)
- Token should have minimal permissions (repo:status, repo_deployment)
- Tokens can be rotated without downtime

## Webhook Events

### checkout.session.completed
- Triggered when payment succeeds
- Updates database to 'confirmed'
- Sends user confirmation email
- Saves to GitHub

### checkout.session.expired
- Triggered when checkout expires
- Updates database to 'payment_expired'
- No email sent

## Idempotency

The webhook is designed to be idempotent:

- Stripe may retry failed events (up to 72 hours)
- Multiple calls with same event ID are safe
- Database upserts prevent duplicate records
- Email send is atomic (marked after sent)

## Extending

### Adding New Event Types

```javascript
if (stripeEvent.type === 'payment_intent.succeeded') {
  // Handle new event type
}
```

### Custom Email Template

Edit `netlify/functions/send-booking-confirmation.js`:

```javascript
const htmlContent = `
  <html>
    <!-- Your HTML email template -->
  </html>
`;
```

### Custom GitHub Commit Message

In `saveBookingToGithub()`:

```javascript
message: `Custom message: ${bookingData.name} booked ${bookingData.workshopTitle}`
```

## Monitoring

### Key Metrics to Track

- **Webhook delivery rate**: Check Stripe Dashboard
- **Database writes**: Monitor Netlify Database
- **Email delivery**: Check send-booking-confirmation logs
- **GitHub commits**: Check repository activity
- **Error rate**: Monitor stripe-webhook function errors

### Alerting

Set up Netlify Function error alerts:
- Dashboard → Site settings → Notifications
- Create alerts for functions with error rate > 1%
