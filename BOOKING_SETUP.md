# Booking System Setup Guide

This guide explains how to set up the workshop booking system with Stripe payment integration and email notifications.

## Overview

The booking system includes:
1. **Booking Form** on the workshops page
2. **Stripe Payment Integration** - users pay via Stripe checkout
3. **Email Notifications** - confirmation emails sent to users and Jules
4. **Admin Bookings Dashboard** - view all bookings in the admin panel
5. **Booking Storage** - JSON-based storage in `data/bookings.json`

## Prerequisites

You need to have:
- A Stripe account (use test mode for development)
- GoDaddy email hosting (or update email configuration)
- Netlify environment variables configured

## Stripe Setup

### 1. Get Stripe API Keys

1. Go to [Stripe Dashboard](https://dashboard.stripe.com/)
2. Navigate to **Developers** → **API Keys**
3. Copy your **Secret Key** (starts with `sk_test_` for test mode)
4. You'll need the **Publishable Key** (starts with `pk_test_`) for the frontend

### 2. Create Stripe Products (Optional for Advanced)

Currently, products are created dynamically. For test mode, use the test keys directly.

### 3. Set Up Webhook

For production, you'll need to set up a webhook:

1. Go to **Developers** → **Webhooks**
2. Click **Add endpoint**
3. Set URL to: `https://your-site.netlify.app/.netlify/functions/stripe-webhook`
4. Select events: `checkout.session.completed`, `checkout.session.expired`
5. Copy the **Signing secret** (starts with `whsec_`)

## Netlify Environment Variables

Add these to your Netlify site settings (Settings → Environment):

```
# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_your_secret_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret
SITE_URL=https://your-site.netlify.app

# Email Configuration (GoDaddy)
GODADDY_EMAIL=noreply@julieannbrown.com.au
GODADDY_PASSWORD=your_godaddy_password
GODADDY_SMTP_HOST=smtp.godaddy.com
GODADDY_SMTP_PORT=465
```

## How the Booking Flow Works

### User Booking Flow:
1. User clicks "Book" on a workshop
2. Fills in name, email, phone
3. Submits form → redirected to Stripe checkout
4. Pays via Stripe
5. Stripe webhook confirms payment
6. Booking marked as "confirmed" in `data/bookings.json`
7. Confirmation email sent to user and Jules

### Admin Flow:
1. Admin logs in to `/admin.html`
2. Views "Class Bookings" section
3. Can filter by workshop
4. Can copy participant emails

## Customizing Workshop Pricing

Edit `data/workshops.json`:

```json
{
  "id": "w1",
  "title": "Introduction to Oil Painting",
  "maxParticipants": 4,
  "priceAUD": 340,
  "stripeProductId": "prod_test_intro_oil",
  "stripePriceId": "price_test_intro_oil",
  "bookings": []
}
```

- **maxParticipants**: Can be changed per workshop
- **priceAUD**: Price in Australian dollars
- **stripeProductId** & **stripePriceId**: Updated dynamically by Stripe

## Testing the Booking System

### Test Mode Cards:
- **Success**: `4242 4242 4242 4242`
- **Decline**: `4000 0000 0000 0002`
- Expiry: Any future date
- CVC: Any 3 digits

### Test Flow:
1. Go to workshops page
2. Click "Book" on any class
3. Fill in test details
4. Use test card `4242 4242 4242 4242`
5. Complete payment
6. Check admin panel for booking confirmation

## Email Customization

Edit the email templates in `netlify/functions/send-booking-email.js`:

The function sends two emails:
1. **To User**: Booking confirmation
2. **To Jules**: New booking notification with participant details

## Troubleshooting

### Bookings not appearing in admin
- Check that `data/bookings.json` exists and is writable
- Verify Stripe webhook is configured correctly
- Check browser console for errors

### Emails not sending
- Verify GoDaddy credentials in Netlify environment
- Check email provider settings
- Review function logs in Netlify

### Payment not confirming
- Verify `STRIPE_SECRET_KEY` is correct
- Check webhook secret matches Stripe dashboard
- Review Stripe webhook logs

### Workshop not in filter dropdown
- Ensure workshop has `isClickable: true` and `maxParticipants` defined
- Exclude special workshops like "Gift a Class" (w6) or "Create Your Own" (w3)

## Security Considerations

1. **Never commit Stripe keys** to GitHub - use Netlify environment variables
2. **Webhook verification** - the stripe-webhook function verifies signatures
3. **Email passwords** - store in Netlify environment, not in code
4. **Admin access** - secure admin.html with proper authentication

## Scaling Considerations

For large numbers of bookings:
- **Current**: JSON file storage (works for ~1000s of bookings)
- **Upgrade to**: Netlify Blobs or external database (PostgreSQL, MongoDB)
- Update booking storage in `netlify/functions/create-booking.js`

## Support Emails

Configure these in the email functions:
- **User Confirmation**: Sent from your noreply@ email
- **Jules Notification**: Sent to `jules@julieannbrown.com.au`

Update email addresses in:
- `netlify/functions/send-booking-email.js` (line ~52)
- Forms in `workshops.html`

## Next Steps

1. Add Stripe keys to Netlify environment
2. Test with test mode cards
3. Verify emails are sending
4. Set up webhook for production
5. Update workshop titles and prices as needed
