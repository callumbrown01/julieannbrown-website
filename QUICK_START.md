# 🚀 Booking System - Quick Start Checklist

## ✅ Implementation Complete

Your booking system has been built with:
- ✅ Booking form integrated into workshop modal
- ✅ Stripe payment processing
- ✅ Email notifications (user + Jules)
- ✅ Admin booking management
- ✅ Booking storage
- ✅ Webhook handling
- ✅ All dependencies installed

---

## 📋 Configuration Checklist

### Before Testing (5-10 minutes)

- [ ] **Get Stripe Test Keys**
  - Go to: https://dashboard.stripe.com/apikeys
  - Toggle "Test Mode" (top-left)
  - Copy "Secret Key" (starts with `sk_test_`)

- [ ] **Get GoDaddy Email Details**
  - Log in to GoDaddy account
  - Find your noreply@ email account password
  - SMTP: smtp.godaddy.com, Port: 465

- [ ] **Add Environment Variables to Netlify**
  - Open: Netlify Dashboard → Your Site → Settings → Environment variables
  - Add these 6 variables:
    ```
    STRIPE_SECRET_KEY = sk_test_YOUR_KEY
    SITE_URL = https://julieannbrown.com.au
    GODADDY_EMAIL = noreply@julieannbrown.com.au
    GODADDY_PASSWORD = your_password
    GODADDY_SMTP_HOST = smtp.godaddy.com
    GODADDY_SMTP_PORT = 465
    ```

---

## 🧪 Testing Checklist

### Quick Test (3-5 minutes)

1. [ ] Deploy to Netlify (git push)
2. [ ] Go to workshops page: `https://your-site/workshops.html`
3. [ ] Click "Book" on any class
4. [ ] Fill in test details:
   - Name: John Test
   - Email: your-email@example.com
   - Phone: 0400 000 000
5. [ ] Click "Complete Enrollment & Pay"
6. [ ] Enter Stripe test card:
   ```
   Card: 4242 4242 4242 4242
   Expiry: 12/25 (any future date)
   CVC: 123 (any 3 digits)
   ```
7. [ ] Check you got redirected
8. [ ] Check admin panel → "Class Bookings"
9. [ ] Verify booking appears there
10. [ ] Check email inbox for confirmation

---

## 🎯 Key Files to Know

| File | Purpose |
|------|---------|
| `netlify/functions/create-booking.js` | Handles booking & Stripe checkout |
| `netlify/functions/send-booking-email.js` | Sends confirmation emails |
| `netlify/functions/stripe-webhook.js` | Processes payment confirmations |
| `data/workshops.json` | Workshop data + pricing |
| `data/bookings.json` | Stores all bookings |
| `js/workshops.js` | Frontend booking form |
| `admin.html` | Admin booking dashboard |

---

## 🔧 Troubleshooting Quick Fixes

| Problem | Solution |
|---------|----------|
| "Payment failed" | Use test card: 4242 4242 4242 4242 |
| Booking not in admin | Refresh page, check Netlify logs |
| No confirmation email | Check GODADDY_PASSWORD is correct |
| Workshop not in filter | Ensure workshop has `maxParticipants` |
| Redirect loop | Check SITE_URL matches your domain |

---

## 📊 Testing Cards

Use these for different test scenarios:

| Scenario | Card |
|----------|------|
| **Success** | 4242 4242 4242 4242 |
| **Decline** | 4000 0000 0000 0002 |
| **Insufficient Funds** | 4000 0000 0000 9995 |
| **Lost Card** | 4000 0000 0000 9979 |

Expiry: Any future date | CVC: Any 3 digits

---

## 🎓 After Testing

### If Test Works:
1. ✅ Celebrate! System is working
2. 📝 Document any customizations
3. 🚀 Plan for going live with real Stripe keys
4. 📧 Update email templates if desired

### If Test Fails:
1. Check Netlify function logs (Netlify Dashboard → Functions)
2. Verify all 6 environment variables are set
3. Try a different test card
4. Clear browser cache and try again

---

## 🌐 Going Live (Later)

When ready for production:
1. Get Stripe live keys (`sk_live_...`)
2. Update STRIPE_SECRET_KEY to live key
3. Set up webhook at: `https://your-domain/.netlify/functions/stripe-webhook`
4. Add STRIPE_WEBHOOK_SECRET from webhook setup
5. Test with $1 real payment
6. Enable "Live Mode" in workshop settings

---

## 📞 Help & Support

### Admin Access
Login to `/admin.html` to view all bookings

### Useful Links
- **Stripe Dashboard**: https://dashboard.stripe.com
- **Netlify Dashboard**: https://app.netlify.com
- **Full Setup Guide**: See `BOOKING_SETUP.md`

### Common Issues
- See `ENV_VARIABLES.md` for detailed config
- See `BOOKING_SYSTEM.md` for complete info
- Check Netlify function logs for errors

---

## ✨ You're All Set!

Your booking system is ready to use. Follow the **Configuration Checklist** above and you'll be live in minutes.

**Questions?** Check the documentation files or Netlify logs.

**Happy bookings!** 🎨
