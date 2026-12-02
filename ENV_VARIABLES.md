# Environment Variables Configuration

Add these environment variables to your Netlify site:

**Settings → Environment variables** in Netlify dashboard

## Required for Stripe Payments

```
STRIPE_SECRET_KEY=sk_test_your_actual_key_here
SITE_URL=https://julieannbrown.com.au
```

## For Webhook (Production Only)

```
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret_here
```

## Required for Email Notifications

```
GODADDY_EMAIL=noreply@julieannbrown.com.au
GODADDY_PASSWORD=your_godaddy_password
GODADDY_SMTP_HOST=smtp.godaddy.com
GODADDY_SMTP_PORT=465
```

---

## Getting Your Stripe Keys

1. Go to https://dashboard.stripe.com/apikeys
2. Make sure you're in **Test Mode** (toggle in top left)
3. Copy the **Secret Key** (starts with `sk_test_`)

## Getting GoDaddy SMTP Details

1. Log in to GoDaddy account management
2. Find your email account settings
3. Look for SMTP configuration
4. Host: `smtp.godaddy.com`
5. Port: `465`
6. Username: Your full email address
7. Password: Your email account password

## Testing

Use Stripe test card: **4242 4242 4242 4242**
Any future expiry date and any CVC (e.g., 123)

---

## Troubleshooting

If emails aren't sending:
- Verify GODADDY_PASSWORD is correct
- Check GODADDY_EMAIL matches your GoDaddy account
- Make sure SMTP port is 465 (secure connection)

If payments aren't processing:
- Verify STRIPE_SECRET_KEY is copied correctly
- Make sure you're using test keys (sk_test_...) for development
- Check SITE_URL matches your Netlify domain
