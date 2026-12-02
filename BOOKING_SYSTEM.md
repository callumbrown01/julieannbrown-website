# Workshop Booking System - Complete Implementation

## ✅ What's Been Built

A complete booking system for your workshops with:

### 1. **User Booking Flow**
- Booking form in workshop modal
- User enters: Name, Email, Phone
- Redirects to Stripe checkout for payment
- Confirmation after payment

### 2. **Stripe Payment Integration**
- Secure payment processing via Stripe
- Test mode configured (can easily switch to live)
- Webhook handling for payment confirmation
- Automatic booking confirmation on successful payment

### 3. **Email Notifications**
- **To User**: Booking confirmation with workshop details
- **To Jules**: New booking notification with participant info and updated roster
- Sent automatically via GoDaddy email
- Customizable templates in backend

### 4. **Booking Management**
- Admin panel to view all bookings
- Filter by workshop
- Display: Name, Email, Status, Booking Date
- Copy participant emails for group communications

### 5. **Data Persistence**
- Bookings stored in `data/bookings.json`
- Linked to workshop data in `data/workshops.json`
- Tracks booking status: pending_payment → confirmed

---

## 📁 Files Created/Modified

### New Netlify Functions:
- **`netlify/functions/create-booking.js`** - Handles booking creation & Stripe checkout
- **`netlify/functions/send-booking-email.js`** - Sends confirmation emails
- **`netlify/functions/stripe-webhook.js`** - Processes Stripe payment events

### Modified Files:
- **`data/workshops.json`** - Added pricing & Stripe fields to bookable classes
- **`data/bookings.json`** - New file to store bookings (created empty)
- **`js/workshops.js`** - Updated booking form submission to use Stripe
- **`admin.html`** - Added bookings management section
- **`js/admin.js`** - Added bookings display & filtering
- **`package.json`** - Added dependencies: `nodemailer` & `stripe`

### Documentation:
- **`BOOKING_SETUP.md`** - Complete setup guide
- **`ENV_VARIABLES.md`** - Environment configuration reference

---

## 🔧 Configuration Steps

### Step 1: Get Stripe Keys
1. Go to https://dashboard.stripe.com/apikeys
2. Ensure "Test Mode" is active (toggle in top-left)
3. Copy your **Secret Key** (starts with `sk_test_`)

### Step 2: Get GoDaddy Email Settings
1. Log in to GoDaddy account
2. Find email account SMTP settings:
   - Host: `smtp.godaddy.com`
   - Port: `465`
   - Email: Your noreply@ email
   - Password: Your email password

### Step 3: Add Environment Variables to Netlify
In Netlify Dashboard → Settings → Environment variables, add:

```
STRIPE_SECRET_KEY=sk_test_YOUR_KEY_HERE
SITE_URL=https://julieannbrown.com.au
GODADDY_EMAIL=noreply@julieannbrown.com.au
GODADDY_PASSWORD=YOUR_PASSWORD
GODADDY_SMTP_HOST=smtp.godaddy.com
GODADDY_SMTP_PORT=465
```

### Step 4: (Optional) Set Up Webhook for Production
When ready to go live:
1. Get live Stripe keys (starts with `sk_live_`)
2. Create webhook endpoint: `https://your-domain.com/.netlify/functions/stripe-webhook`
3. Add `STRIPE_WEBHOOK_SECRET` to environment

---

## 🧪 Testing

### Test a Booking:
1. Go to `workshops.html`
2. Click "Book" on any class
3. Fill in test details:
   - Name: John Doe
   - Email: test@example.com
   - Phone: 0400 000 000
4. Click "Complete Enrollment & Pay"
5. Use Stripe test card: `4242 4242 4242 4242`
6. Any future expiry (e.g., 12/25)
7. Any CVC (e.g., 123)

### Expected Results:
✅ Redirected to Stripe checkout
✅ Payment processed successfully
✅ Booking appears in admin panel → Class Bookings
✅ Email sent to test@example.com and jules@julieannbrown.com.au

### Admin View:
1. Go to `admin.html`
2. Log in with your admin credentials
3. Scroll to "Class Bookings" section
4. See all confirmed bookings with:
   - Workshop name
   - Participant name
   - Email
   - Booking date

---

## 💰 Pricing Configuration

Each workshop has its own price. To change:

Edit `data/workshops.json`:

```json
{
  "id": "w1",
  "title": "Introduction to Oil Painting",
  "maxParticipants": 4,
  "priceAUD": 340,  ← Change this
  "stripeProductId": "prod_test_intro_oil"
}
```

Prices are in AUD. Users pay via Stripe in AUD.

---

## 👥 Workshop Participant Limits

Each class has `maxParticipants`. Currently all set to 4.

To change:
- Edit `maxParticipants` in `data/workshops.json`
- Or specify per booking class

---

## 📧 Email Customization

### Edit User Confirmation Email:
File: `netlify/functions/send-booking-email.js` (around line 20-35)

### Edit Jules Notification Email:
File: `netlify/functions/send-booking-email.js` (around line 36-50)

### Change Jules Email:
Search for `jules@julieannbrown.com.au` and update in:
- `netlify/functions/send-booking-email.js`
- `worksheets.js` (email link in modal)

---

## 🔐 Security

✅ Stripe payment validated on backend
✅ Webhook signatures verified
✅ Credentials stored in Netlify environment (not in code)
✅ Email passwords never exposed in Git

**Important**: Never commit `GODADDY_PASSWORD` or `STRIPE_SECRET_KEY` to GitHub!

---

## 📊 Monitoring

### Check Bookings:
- Admin panel → Class Bookings
- Filter by workshop
- Export participant list by copying emails

### Check Payments:
- Stripe Dashboard → Payments
- View all transactions and payment status

### Check Emails:
- Netlify Functions logs → `send-booking-email`
- Look for success/failure messages

---

## 🚀 Next Steps (Optional)

### 1. Go Live
- Get Stripe live keys (`sk_live_...`)
- Update environment variables
- Set up webhook with Stripe
- Change `SITE_URL` to production domain

### 2. Database Upgrade
- Currently: JSON file storage
- For 1000+ bookings, upgrade to:
  - Netlify Blobs
  - PostgreSQL
  - MongoDB

### 3. Enhanced Features
- Booking cancellation/refunds
- Waiting list for full classes
- Multi-day class selection
- Gift certificate system

### 4. Analytics
- Track booking trends
- Revenue reporting
- Participant demographics

---

## ❓ Troubleshooting

### Bookings not appearing
- Check `data/bookings.json` exists
- Verify Netlify functions are deployed
- Check browser console for errors

### Emails not sending
- Verify GODADDY_PASSWORD is correct
- Check GODADDY_EMAIL is valid
- Review Netlify function logs

### Payment not processing
- Verify STRIPE_SECRET_KEY in Netlify
- Use test card: 4242 4242 4242 4242
- Check Stripe dashboard for failures

### Workshop not showing in admin filter
- Ensure workshop has `maxParticipants`
- Exclude special workshops (w3, w5, w6)
- Refresh page

---

## 📞 Support

For issues:
1. Check Netlify function logs
2. Review browser console
3. Test with Stripe test keys first
4. Verify all environment variables are set

---

## 📚 Documentation Files

- **BOOKING_SETUP.md** - Detailed setup guide
- **ENV_VARIABLES.md** - Environment configuration
- **This file** - Implementation overview

---

**System Ready!** 🎉

Your booking system is fully implemented and ready to test. Follow the configuration steps above to get started.
