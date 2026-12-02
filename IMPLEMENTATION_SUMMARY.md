# Workshop Booking System - Implementation Summary

## 🎯 What's Been Built

Your complete workshop booking system with Stripe payment integration and email notifications.

### Core Features:
✅ **Booking Form** - Users book directly from workshop modal  
✅ **Stripe Payments** - Secure payment processing  
✅ **Email Notifications** - Confirmation to users + roster update to Jules  
✅ **Admin Dashboard** - View & manage all bookings  
✅ **Data Persistence** - JSON-based booking storage  

---

## 📦 What You Get

### 3 New Netlify Functions (Backend)
1. **create-booking.js** - Creates booking & Stripe checkout session
2. **send-booking-email.js** - Sends confirmation emails
3. **stripe-webhook.js** - Processes payment events

### Updated Data Files
1. **workshops.json** - Added pricing ($340, $540, $300), max participants (4), Stripe IDs
2. **bookings.json** - New file to store all bookings

### Frontend Updates
1. **workshops.js** - Booking form now uses Stripe checkout
2. **admin.html** - New "Class Bookings" section in admin panel
3. **admin.js** - Booking management & filtering

### Documentation (4 Files)
- **QUICK_START.md** - 5-minute setup checklist ⭐ START HERE
- **BOOKING_SYSTEM.md** - Complete implementation overview
- **BOOKING_SETUP.md** - Detailed technical setup
- **ENV_VARIABLES.md** - Environment config reference

---

## 🚀 To Get Started

### 1️⃣ **Get Stripe Test Key** (2 min)
   - Visit: https://dashboard.stripe.com/apikeys
   - Toggle "Test Mode" (top-left)
   - Copy "Secret Key" (starts with `sk_test_`)

### 2️⃣ **Get GoDaddy Email Details** (2 min)
   - Log in to GoDaddy account
   - Find noreply@julieannbrown.com.au password
   - Note: SMTP = smtp.godaddy.com, Port = 465

### 3️⃣ **Add Environment Variables** (3 min)
   In Netlify Dashboard:
   - Settings → Environment variables
   - Add these 6 variables:
   ```
   STRIPE_SECRET_KEY=sk_test_YOUR_KEY
   SITE_URL=https://julieannbrown.com.au
   GODADDY_EMAIL=noreply@julieannbrown.com.au
   GODADDY_PASSWORD=your_password
   GODADDY_SMTP_HOST=smtp.godaddy.com
   GODADDY_SMTP_PORT=465
   ```

### 4️⃣ **Test It** (3 min)
   - Deploy to Netlify (git push)
   - Go to workshops page
   - Click "Book" on any class
   - Use test card: 4242 4242 4242 4242
   - Check admin panel for booking

---

## 💰 Pricing Structure

Each class has its own price (all in AUD):
- Introduction to Oil Painting: **$340**
- Still Life Oil Painting: **$540**
- Portrait Painting: **$300**

**To change prices:**
Edit `data/workshops.json` → change `priceAUD` value

---

## 📧 Workflow

### When User Books:
1. Clicks "Book" on workshop
2. Fills in name, email, phone
3. Sent to Stripe checkout
4. Pays via Stripe
5. ✅ Booking confirmed
6. ✅ Email sent to user
7. ✅ Email sent to Jules (jules@julieannbrown.com.au)
8. ✅ Booking appears in admin panel

### Admin Can:
- View all confirmed bookings
- Filter by workshop
- See participant names & emails
- Copy emails for group communications

---

## 🔐 Security

✅ Stripe payment validated on backend  
✅ Webhook signatures verified  
✅ Credentials in Netlify environment (not in Git)  
✅ Email passwords never exposed  

---

## 🧪 Test Credentials

**Test Card:** 4242 4242 4242 4242  
**Expiry:** Any future date (e.g., 12/25)  
**CVC:** Any 3 digits (e.g., 123)  

---

## 📊 Booking Storage

Bookings stored in `data/bookings.json`:
```json
{
  "w1": [
    {
      "name": "John Doe",
      "email": "john@example.com",
      "status": "confirmed",
      "confirmedAt": "2026-01-15T10:30:00Z"
    }
  ]
}
```

---

## 🎓 Key Files

| File | Purpose |
|------|---------|
| `netlify/functions/create-booking.js` | Booking + Stripe checkout |
| `netlify/functions/send-booking-email.js` | Email notifications |
| `netlify/functions/stripe-webhook.js` | Payment confirmation |
| `data/workshops.json` | Workshop data + pricing |
| `data/bookings.json` | Booking records |
| `js/workshops.js` | Booking form UI |
| `admin.html` | Admin booking dashboard |

---

## ❓ Common Questions

**Q: How do I change workshop prices?**  
A: Edit `data/workshops.json` → change `priceAUD` value

**Q: Can I limit bookings per class?**  
A: Yes, adjust `maxParticipants` in `data/workshops.json`

**Q: How do I go live with real payments?**  
A: Get Stripe live keys (sk_live_...) and update STRIPE_SECRET_KEY

**Q: Who gets the booking emails?**  
A: User gets confirmation, Jules gets notification at jules@julieannbrown.com.au

**Q: Where are bookings stored?**  
A: In `data/bookings.json` (JSON file, can upgrade to database later)

---

## 🔗 Important Links

- **Stripe Dashboard:** https://dashboard.stripe.com
- **Netlify Dashboard:** https://app.netlify.com
- **Full Setup:** See BOOKING_SETUP.md
- **Quick Start:** See QUICK_START.md

---

## ✨ What's Next?

1. ✅ Follow QUICK_START.md (5-10 minutes)
2. ✅ Test with test card
3. ✅ Verify bookings appear in admin
4. ✅ Check emails are sending
5. 🚀 Go live when ready!

---

## 📝 Notes

- System is in **test mode** by default (uses sk_test_... keys)
- All bookings are stored locally in JSON
- Emails use GoDaddy SMTP
- Stripe handles all payment security
- Admin access via admin.html with password

---

**You're all set!** 🎉

Your booking system is fully implemented and ready to test. 
Follow the Quick Start checklist in QUICK_START.md to get running in minutes.
