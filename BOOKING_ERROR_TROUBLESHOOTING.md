# Booking Form Error - Troubleshooting Guide

If you see "Error processing enrollment. Please try again." when trying to book, here's how to fix it:

## 🔍 Check Your Browser Console

1. Open your browser's Developer Tools (F12 or Right-click → Inspect)
2. Go to the **Console** tab
3. Try booking again
4. Look for detailed error messages

## ✅ Common Issues & Fixes

### Issue 1: "STRIPE_SECRET_KEY not configured"

**Problem:** Stripe environment variable isn't set in Netlify

**Fix:**
1. Go to your Netlify Dashboard
2. Click on your site
3. Settings → Environment variables
4. Add: `STRIPE_SECRET_KEY=sk_test_your_key_here`
5. Redeploy or wait for automatic redeploy

### Issue 2: "SITE_URL not set"

**Problem:** Netlify doesn't know your site URL for redirect

**Fix:**
1. Go to Netlify Dashboard → Settings → Environment variables
2. Add: `SITE_URL=https://julieannbrown.com.au`
3. Or use your Netlify preview URL for testing

### Issue 3: "fetch failed" or "Cannot reach function"

**Problem:** The Netlify function isn't deployed or accessible

**Fix:**
1. Make sure you've pushed code to GitHub: `git push origin main`
2. Check Netlify deploy status - should show "Published"
3. Wait 1-2 minutes for the build to complete
4. Try again

### Issue 4: Empty response or JSON parse error

**Problem:** Function returned invalid response

**Fix:**
1. Check Netlify Function logs:
   - Dashboard → Functions → create-booking.js → Logs
2. Look for error messages
3. Ensure all environment variables are set correctly

## 🛠️ Testing Steps

### Step 1: Verify Environment Variables
```
Check in Netlify Dashboard:
Settings → Environment variables

Should have:
✓ STRIPE_SECRET_KEY (starts with sk_test_ or sk_live_)
✓ SITE_URL (your domain)
✓ GODADDY_EMAIL
✓ GODADDY_PASSWORD
✓ GODADDY_SMTP_HOST
✓ GODADDY_SMTP_PORT
```

### Step 2: Verify Deployment
```
1. Go to Netlify Dashboard
2. Click "Deploys"
3. Latest deploy should show "Published"
4. If not, trigger a new deploy:
   - Settings → Build & deploy → Trigger deploy
```

### Step 3: Test the Function Directly
```
In browser console, run:
fetch('/.netlify/functions/create-booking', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'Test User',
    email: 'test@example.com',
    phone: '0400000000',
    workshopId: 'w1',
    workshopTitle: 'Test Workshop',
    price: 340
  })
})
.then(r => r.json())
.then(d => console.log(d))
.catch(e => console.error(e))
```

This will show the exact error response.

### Step 4: Check Netlify Logs
1. Netlify Dashboard → Functions
2. Click on "create-booking"
3. Look at recent logs
4. See what error was returned

## 📋 Full Configuration Checklist

- [ ] Stripe key obtained (https://dashboard.stripe.com/apikeys)
- [ ] Stripe key copied (sk_test_...)
- [ ] STRIPE_SECRET_KEY added to Netlify
- [ ] SITE_URL added to Netlify
- [ ] GODADDY_EMAIL added to Netlify
- [ ] GODADDY_PASSWORD added to Netlify
- [ ] GODADDY_SMTP_HOST added to Netlify
- [ ] GODADDY_SMTP_PORT added to Netlify
- [ ] Code pushed to GitHub
- [ ] Netlify build shows "Published"
- [ ] At least 1-2 minutes passed since deploy

## 🔧 Manual Testing Without Full Setup

If you just want to test without all variables set:

1. Create a `.env.example` file for reference
2. Each variable will show which one is missing
3. Add variables one by one and redeploy
4. Test after each variable

## 📞 Getting More Details

**To see the exact error:**

1. Open Browser Console (F12)
2. Go to workshops page
3. Click Book
4. Fill form and submit
5. Look for console error message
6. Copy the full error
7. Check above for the matching issue

**Check Function Logs:**
1. Netlify Dashboard → Your Site
2. Functions → create-booking
3. Logs tab
4. See recent execution logs

## ✨ Common Error Messages & Solutions

| Error | Cause | Solution |
|-------|-------|----------|
| STRIPE_SECRET_KEY not configured | Env var missing | Add to Netlify env vars |
| SITE_URL not set | Env var missing | Add SITE_URL to env vars |
| fetch failed | Netlify function error | Check function logs |
| Unexpected end of JSON | Invalid response | Check all env vars set |
| 404 Not Found | Function not deployed | Push code & wait for deploy |
| 500 Error | Server error | Check Netlify function logs |
| Cannot reach function | Build not complete | Wait 1-2 mins, refresh page |

## 🚀 Quick Fix Summary

1. **Get Stripe key**: https://dashboard.stripe.com/apikeys (copy sk_test_...)
2. **Add to Netlify**: Settings → Environment variables
3. **Add all 6 variables** (see QUICK_START.md)
4. **Push code**: `git add . && git commit -m "fix" && git push`
5. **Wait 2 minutes** for build
6. **Test again** with test card

## 📖 Still Stuck?

- Read QUICK_START.md checklist
- Read ENV_VARIABLES.md for config
- Check BOOKING_SETUP.md for detailed setup
- Review Netlify function logs
- Ensure test card: 4242 4242 4242 4242

---

**The error message should help you identify which step is missing!**
