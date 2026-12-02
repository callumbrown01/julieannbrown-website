# Workshop Booking System

Complete booking system for Julie-Ann Brown's workshops with Stripe payment integration and email notifications.

## 🎯 Features

✅ **User Booking Form** - Direct booking from workshop modal
✅ **Stripe Payments** - Secure payment processing (test + live modes)
✅ **Email Notifications** - Confirmation to user + notification to Jules
✅ **Admin Dashboard** - View, filter, and manage all bookings
✅ **Automatic Status Updates** - Bookings update on payment confirmation
✅ **Data Persistence** - JSON-based booking storage

## 🚀 Quick Start

### 1. Get Configuration Details (5 minutes)

**Stripe Test Key:**
- Go to: https://dashboard.stripe.com/apikeys
- Toggle "Test Mode"
- Copy "Secret Key" (starts with `sk_test_`)

**GoDaddy Email:**
- Login to GoDaddy account
- Get email password for: noreply@julieannbrown.com.au
- Note SMTP: smtp.godaddy.com, Port: 465

### 2. Configure Environment Variables (3 minutes)

In Netlify Dashboard → Settings → Environment variables, add:

```
STRIPE_SECRET_KEY=sk_test_YOUR_KEY
SITE_URL=https://julieannbrown.com.au
GODADDY_EMAIL=noreply@julieannbrown.com.au
GODADDY_PASSWORD=your_password
GODADDY_SMTP_HOST=smtp.godaddy.com
GODADDY_SMTP_PORT=465
```

### 3. Deploy & Test (5 minutes)

```bash
git add .
git commit -m "Add booking system"
git push origin main
```

Then test:
1. Go to workshops.html
2. Click "Book" on any class
3. Use test card: 4242 4242 4242 4242
4. Check admin.html for booking

## 📊 System Overview

```
User Books → Stripe Checkout → Payment Processed → Email Sent → Admin Panel
```

**Booking Flow:**
1. User fills booking form (name, email, phone)
2. Frontend creates Stripe checkout session
3. User pays via Stripe
4. Webhook confirms payment
5. Booking status → "confirmed"
6. 2 emails sent (user + Jules)
7. Booking appears in admin panel

## 📁 Key Files

| File | Purpose |
|------|---------|
| `netlify/functions/create-booking.js` | Booking creation & Stripe session |
| `netlify/functions/send-booking-email.js` | Email notifications |
| `netlify/functions/stripe-webhook.js` | Payment confirmation |
| `data/workshops.json` | Workshop data + pricing |
| `data/bookings.json` | Booking records |
| `js/workshops.js` | Booking form logic |
| `admin.html` | Booking admin dashboard |

## 💰 Pricing

Each workshop has its own price (AUD):
- **Introduction to Oil Painting**: $340
- **Still Life Oil Painting**: $540
- **Portrait Painting**: $300

Change prices in `data/workshops.json`.

## 🧪 Test Credentials

| Field | Value |
|-------|-------|
| Card Number | 4242 4242 4242 4242 |
| Expiry | Any future date (e.g., 12/25) |
| CVC | Any 3 digits (e.g., 123) |

## 📧 Email Recipients

- **User Confirmation**: Sent to user's email
- **Jules Notification**: Sent to jules@julieannbrown.com.au

Edit templates in `netlify/functions/send-booking-email.js`.

## 🔧 Customization

### Change Workshop Price
Edit `data/workshops.json`:
```json
{
  "id": "w1",
  "priceAUD": 340  // ← Change this
}
```

### Change Max Participants
Edit `data/workshops.json`:
```json
{
  "id": "w1",
  "maxParticipants": 4  // ← Change this
}
```

### Edit Email Template
Edit `netlify/functions/send-booking-email.js` (line 20-50)

## 👥 Admin Usage

1. Go to `admin.html`
2. Login with admin credentials
3. Scroll to "Class Bookings" section
4. View all confirmed bookings
5. Filter by workshop
6. Copy participant emails

## 🔐 Security

✅ Credentials stored in Netlify environment (not in code)
✅ Stripe handles all payment security
✅ Webhook signatures verified
✅ Email passwords never exposed

## ❓ Troubleshooting

### Booking not appearing
- Verify STRIPE_SECRET_KEY is set
- Check data/bookings.json is writable
- Reload admin page

### Payment declined
- Use test card: 4242 4242 4242 4242
- Check expiry date is in future
- Verify CVC is 3 digits

### Email not sent
- Verify GODADDY_PASSWORD is correct
- Check GODADDY_EMAIL is valid
- Review Netlify function logs

## 📚 Documentation

- **[QUICK_START.md](QUICK_START.md)** - 5-minute setup checklist
- **[BOOKING_SYSTEM.md](BOOKING_SYSTEM.md)** - Complete implementation guide
- **[BOOKING_SETUP.md](BOOKING_SETUP.md)** - Detailed technical setup
- **[SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md)** - System diagrams
- **[ENV_VARIABLES.md](ENV_VARIABLES.md)** - Environment configuration
- **[IMPLEMENTATION_SUMMARY.md](IMPLEMENTATION_SUMMARY.md)** - Feature overview

## 🚀 Going Live

When ready for production:
1. Get Stripe live keys (`sk_live_...`)
2. Update STRIPE_SECRET_KEY to live key
3. Set up webhook endpoint in Stripe dashboard
4. Add STRIPE_WEBHOOK_SECRET from webhook setup
5. Test with $1 real payment
6. Update SITE_URL to production domain

## 📞 Support

- Check Netlify function logs for errors
- Review browser console
- Verify all environment variables are set
- See documentation files for detailed troubleshooting

## 📝 Notes

- System uses test mode by default
- Bookings stored in JSON (can upgrade to database)
- Emails sent via GoDaddy SMTP
- Stripe handles all payment PCI compliance

---

**Ready to book!** 🎨

Your booking system is fully implemented and ready to test. Follow QUICK_START.md to get running in minutes.
