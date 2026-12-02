# "Error processing enrollment" - Quick Fix

## 🎯 Most Common Cause

**You haven't added environment variables to Netlify yet.**

The booking system needs Stripe and email configuration to work.

## ⚡ Quick Fix (5 minutes)

### 1. Get Your Stripe Test Key
- Go to: https://dashboard.stripe.com/apikeys
- Look for "Secret Key" (starts with `sk_test_`)
- Copy it

### 2. Go to Netlify Dashboard
- Click on your site (julieannbrown-website)
- Click "Settings"
- Click "Environment variables"

### 3. Add These 6 Variables
Click "Add variable" for each:

```
STRIPE_SECRET_KEY = sk_test_YOUR_KEY_HERE
SITE_URL = https://julieannbrown.com.au
GODADDY_EMAIL = noreply@julieannbrown.com.au
GODADDY_PASSWORD = your_godaddy_email_password
GODADDY_SMTP_HOST = smtp.godaddy.com
GODADDY_SMTP_PORT = 465
```

### 4. Wait & Deploy
- After adding variables, Netlify will automatically redeploy
- Wait 1-2 minutes
- Try booking again

## ✅ Done!

If you still get the error, see BOOKING_ERROR_TROUBLESHOOTING.md for detailed debugging.

## 🧪 Test It
1. Go to workshops.html
2. Click "Book" on any class
3. Fill in test details
4. Use card: **4242 4242 4242 4242**
5. Any future expiry (12/25)
6. Any CVC (123)
7. Should work now!

## 📊 If It Still Doesn't Work

1. Open Browser Console (F12)
2. Try booking again
3. Look for error message in console
4. Check BOOKING_ERROR_TROUBLESHOOTING.md for that specific error

## 🔍 Check Current Status

Can't remember if you added variables? Visit:
https://your-netlify-domain/diagnostics.html

This will test if everything is configured correctly!

---

**That's it!** Most errors are fixed by adding the 6 environment variables to Netlify.
