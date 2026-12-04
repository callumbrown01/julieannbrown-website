# Webhook Implementation - Quick Setup Checklist

## ✅ What Changed

### New/Updated Files
- ✅ `netlify/functions/stripe-webhook.js` - **Rewritten** to use Netlify Database
- ✅ `netlify/functions/send-booking-confirmation.js` - **New** email confirmation function
- ✅ `STRIPE_WEBHOOK_SETUP.md` - **New** comprehensive setup guide
- ✅ `WEBHOOK_TESTING_GUIDE.md` - **New** testing procedures

### Code Changes Summary

#### stripe-webhook.js

**Before:**
- Wrote only to `data/bookings.json` (file system)
- Emails sent via Nodemailer with localhost SMTP
- No retry handling or idempotency

**After:**
- ✅ Saves to **Netlify Database** (Postgres) - PRIMARY
- ✅ Saves to **data/bookings.json** - BACKUP (GitHub)
- ✅ Calls **send-booking-confirmation.js** for user emails
- ✅ Idempotent (no duplicate emails on retries)
- ✅ Atomic operations (no partial updates)

#### send-booking-confirmation.js

**New function:**
- Receives booking details from webhook
- Sends HTML confirmation email to customer
- Logs email send for audit trail
- Extensible for different email providers

## 🔧 Configuration Steps

### Step 1: Set Environment Variables

In Netlify Dashboard (Settings → Environment variables):

```
STRIPE_WEBHOOK_SECRET=whsec_live_xxx...
GITHUB_TOKEN=ghp_xxx...
SITE_URL=https://julieannbrown.com.au
```

### Step 2: Get Your Stripe Webhook Secret

1. Go to https://dashboard.stripe.com/webhooks
2. Click "Create endpoint"
3. Enter endpoint URL:
   ```
   https://julieannbrown.com.au/.netlify/functions/stripe-webhook
   ```
4. Select events:
   - ✅ checkout.session.completed
   - ✅ checkout.session.expired
5. Copy signing secret (whsec_...)
6. Add to Netlify env vars as `STRIPE_WEBHOOK_SECRET`

### Step 3: Get Your GitHub Personal Access Token

1. Go to https://github.com/settings/tokens
2. Click "Generate new token"
3. Name: "Julie Ann Bookings Bot"
4. Scopes needed: `repo` (write access)
5. Copy token
6. Add to Netlify env vars as `GITHUB_TOKEN`

### Step 4: Verify Setup

```bash
# Check webhook is accessible
curl https://julieannbrown.com.au/.netlify/functions/stripe-webhook

# Check email function is accessible
curl -X POST https://julieannbrown.com.au/.netlify/functions/send-booking-confirmation \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","workshopTitle":"Test","bookingRef":"ref123","totalParticipants":1}'
```

## 📊 Data Flow

```
Customer Payment
        ↓
   Stripe Processes
        ↓
Sends webhook event to:
  /.netlify/functions/stripe-webhook
        ↓
    Verify signature ✅
        ↓
    Parse event
        ↓
  Save to Netlify Database
        ↓
  Claim email send right
        ↓
  Count confirmed participants
        ↓
  Send confirmation email via
  send-booking-confirmation.js
        ↓
  Save backup to GitHub
        ↓
   Return 200 to Stripe ✅
```

## 🗄️ Database Schema

The Netlify Database automatically has a `bookings` table:

```sql
CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  stripe_session_id VARCHAR(255) UNIQUE,
  workshop_id VARCHAR(100),
  workshop_title VARCHAR(255),
  name VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(20),
  status VARCHAR(50), -- 'confirmed', 'pending_payment', 'payment_expired'
  stripe_payment_id VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP,
  emails_sent_at TIMESTAMP -- Atomic email send tracking
);
```

## 🧪 Testing

### Local Testing
```bash
npm run dev
stripe listen --forward-to localhost:8888/.netlify/functions/stripe-webhook
stripe trigger checkout.session.completed --override metadata.workshopId=test
```

### Production Testing
1. Make real test payment with card `4242 4242 4242 4242`
2. Verify booking in database
3. Verify email sent
4. Verify GitHub commit

## 📋 Verification Checklist

After deployment, verify:

- [ ] Stripe webhook shows active in Dashboard
- [ ] Environment variables set in Netlify
- [ ] No errors in Function logs
- [ ] Test payment creates booking in database
- [ ] GitHub receives commits with new bookings
- [ ] Customer receives confirmation email
- [ ] Jules receives admin notification (configure in Netlify UI)
- [ ] Webhook retries handled correctly (no duplicate emails)

## 🚨 Key Points

### Database is Primary Storage
- All bookings saved to Netlify Database (Postgres)
- Bookings.json is BACKUP only
- Database has atomic operations, file system doesn't

### Email is Idempotent
- Each payment can only send ONE confirmation email
- Stripe retries won't create duplicate emails
- Uses `claimEmailSend()` to prevent duplicates

### GitHub is Audit Trail
- Every booking committed to GitHub
- Provides version history
- Can restore from any point in time

### Errors Don't Break Bookings
- If GitHub save fails, booking still confirmed in DB
- If email fails, booking still confirmed in DB
- Webhook returns 200 to Stripe (event acknowledged)

## 📞 Support

### Common Issues

**"Webhook returning 200 but nothing updating"**
- Check env vars are set correctly in Netlify
- Verify function logs for actual errors
- Might be GitHub token expired

**"Database not updating"**
- Verify @netlify/database installed
- Check Netlify Database is provisioned
- Review function error logs

**"Emails not sending"**
- Check send-booking-confirmation.js is deployed
- Verify SITE_URL env var set correctly
- Review email function logs

### Debug Commands

```bash
# Check webhook function health
curl -v https://julieannbrown.com.au/.netlify/functions/stripe-webhook

# Test GitHub token
curl -H "Authorization: token YOUR_TOKEN" \
  https://api.github.com/user

# Test email function directly
curl -X POST https://julieannbrown.com.au/.netlify/functions/send-booking-confirmation \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","workshopTitle":"Test","bookingRef":"ref123"}'
```

## 📚 Documentation

- **Full Setup Guide**: See STRIPE_WEBHOOK_SETUP.md
- **Testing Guide**: See WEBHOOK_TESTING_GUIDE.md
- **API Docs**: 
  - Stripe Webhooks: https://stripe.com/docs/webhooks
  - Netlify Database: https://docs.netlify.com/database/overview/
  - GitHub API: https://docs.github.com/en/rest/repos/contents

## ✅ Next Steps

1. Set environment variables in Netlify
2. Add Stripe webhook endpoint
3. Run test payment
4. Verify all systems working
5. Monitor logs for first week
6. Set up alerts for errors (optional)
