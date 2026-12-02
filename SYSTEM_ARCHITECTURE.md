# Booking System Architecture

## User Booking Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     USER BOOKING FLOW                            │
└─────────────────────────────────────────────────────────────────┘

1. BROWSE
   User visits workshops.html
   ↓
   Sees workshop cards with "Book" buttons

2. OPEN FORM
   User clicks "Book" on workshop
   ↓
   Modal opens with booking form
   (Name, Email, Phone required)

3. SUBMIT FORM
   User fills in details & clicks "Complete Enrollment & Pay"
   ↓
   Frontend calls create-booking function
   ↓
   Backend creates Stripe checkout session

4. REDIRECT TO STRIPE
   User sent to Stripe checkout
   ↓
   User enters payment details
   (Test card: 4242 4242 4242 4242)

5. PAYMENT PROCESS
   Stripe processes payment
   ↓
   On success → Stripe calls webhook
   ↓
   Webhook updates booking status to "confirmed"

6. EMAIL NOTIFICATION
   Booking confirmed trigger sends 2 emails:
   ├─ To User: "Your booking is confirmed!"
   └─ To Jules: "New booking + updated roster"

7. CONFIRMATION
   Booking appears in admin panel
   User can view details in "Class Bookings"
```

---

## System Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                      FRONTEND (Browser)                         │
├────────────────────────────────────────────────────────────────┤
│  workshops.html                                                 │
│  ├─ Workshop cards with "Book" buttons                         │
│  ├─ Modal with booking form                                    │
│  └─ Submits to → create-booking function                       │
│                                                                 │
│  admin.html                                                     │
│  ├─ Displays all confirmed bookings                            │
│  ├─ Filter by workshop                                         │
│  └─ Copy participant emails                                    │
└────────────────────────────────────────────────────────────────┘
                            ↓↑
                     (HTTPS API calls)
                            ↓↑
┌────────────────────────────────────────────────────────────────┐
│                NETLIFY FUNCTIONS (Backend)                      │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  create-booking.js                                              │
│  ├─ Receives: name, email, workshopId, price                  │
│  ├─ Creates Stripe checkout session                            │
│  ├─ Stores booking as "pending_payment"                        │
│  └─ Returns checkout URL                                       │
│                              ↓                                  │
│  stripe-webhook.js                                              │
│  ├─ Listens for payment events from Stripe                     │
│  ├─ On checkout.session.completed:                             │
│  │  ├─ Updates booking status → "confirmed"                    │
│  │  └─ Triggers email notification                             │
│  └─ On checkout.session.expired:                               │
│     └─ Updates status → "payment_expired"                      │
│                              ↓                                  │
│  send-booking-email.js                                          │
│  ├─ Sends confirmation to user                                 │
│  └─ Sends notification to jules@julieannbrown.com.au           │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
                            ↓↑
                      (API calls)
                            ↓↑
┌────────────────────────────────────────────────────────────────┐
│                    EXTERNAL SERVICES                            │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  🔵 STRIPE (Payment Processing)                                │
│  ├─ Receives payment from user                                 │
│  ├─ Processes card securely                                    │
│  └─ Sends webhook on success/failure                           │
│                                                                 │
│  📧 GODADDY EMAIL (Email Service)                              │
│  ├─ Sends confirmation email to user                           │
│  └─ Sends notification to Jules                                │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
                            ↓↑
                   (Local storage)
                            ↓↑
┌────────────────────────────────────────────────────────────────┐
│                      DATA STORAGE                               │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  data/workshops.json                                            │
│  ├─ Workshop details                                           │
│  ├─ Pricing ($340, $540, $300)                                 │
│  ├─ Max participants (4)                                       │
│  └─ Stripe product IDs                                         │
│                                                                 │
│  data/bookings.json                                             │
│  ├─ All booking records                                        │
│  ├─ Status: pending_payment, confirmed, payment_expired        │
│  └─ User info: name, email, timestamp                          │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
```

---

## Data Flow: Complete Booking Journey

```
START: User clicks "Book"
  │
  ├─→ fills name, email, phone
  │
  ├─→ clicks "Complete Enrollment & Pay"
  │
  ├─→ Frontend calls create-booking API
  │   │
  │   └─→ Backend receives request
  │       ├─ Validates input
  │       ├─ Calls Stripe API to create checkout session
  │       ├─ Stores booking as "pending_payment"
  │       └─ Returns checkout URL
  │
  ├─→ User redirected to Stripe checkout (Stripe hosts payment)
  │   │
  │   └─→ User enters card: 4242 4242 4242 4242
  │       (In test mode, this always succeeds)
  │
  ├─→ Stripe processes payment
  │   │
  │   └─→ Sends webhook to our stripe-webhook function
  │
  ├─→ Webhook receives "checkout.session.completed" event
  │   │
  │   ├─ Updates bookings.json
  │   │  └─ Booking status: "pending_payment" → "confirmed"
  │   │
  │   └─→ Calls send-booking-email function
  │
  ├─→ Email function sends 2 emails:
  │   │
  │   ├─ Email #1: To user (booking confirmation)
  │   │  Subject: "Booking Confirmed - Introduction to Oil Painting"
  │   │  Body: Workshop details, booking reference
  │   │
  │   └─ Email #2: To Jules (new booking notification)
  │      Subject: "New Booking - Introduction to Oil Painting"
  │      Body: Participant details, updated roster count
  │
  ├─→ Booking now appears in admin panel
  │   │
  │   └─ Admin can:
  │       ├─ View name, email, status
  │       ├─ Filter by workshop
  │       └─ Copy emails for communications
  │
  └─→ END: User bookings is complete and confirmed
```

---

## Booking Status Lifecycle

```
                    ┌──────────────────┐
                    │   User Submits   │
                    │   Booking Form   │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────────┐
                    │  PENDING_PAYMENT     │
                    │                      │
                    │ Stored in bookings   │
                    │ Awaiting Stripe pay  │
                    └────────┬─────────────┘
                             │
                 ┌───────────┴───────────┐
                 │                       │
                 ▼                       ▼
        ┌──────────────────┐    ┌──────────────────┐
        │   CONFIRMED      │    │  PAYMENT_EXPIRED │
        │                  │    │                  │
        │ Payment success  │    │ User didn't pay  │
        │ Email sent       │    │ within 24 hours  │
        │ Ready for class  │    │ Booking removed  │
        └──────────────────┘    └──────────────────┘
```

---

## Configuration Checklist

```
Prerequisites Setup:
├─ ✅ Create Stripe account
├─ ✅ Get test API key (sk_test_...)
├─ ✅ Have GoDaddy email account
├─ ✅ Have Netlify access
└─ ✅ Have domain configured

Netlify Configuration:
├─ ✅ Add STRIPE_SECRET_KEY
├─ ✅ Add SITE_URL
├─ ✅ Add GODADDY_EMAIL
├─ ✅ Add GODADDY_PASSWORD
├─ ✅ Add GODADDY_SMTP_HOST
└─ ✅ Add GODADDY_SMTP_PORT

Testing:
├─ ✅ Deploy code to Netlify
├─ ✅ Test booking with test card
├─ ✅ Verify email received
├─ ✅ Check admin panel
└─ ✅ Check bookings.json updated

Going Live:
├─ Get Stripe live keys (sk_live_...)
├─ Update STRIPE_SECRET_KEY
├─ Set up webhook with Stripe
├─ Test with $1 real payment
└─ Update SITE_URL to production
```

---

## Security Considerations

```
Data in Transit:
  ✅ All API calls over HTTPS
  ✅ Stripe handles card details (PCI compliant)
  ✅ Webhook signatures verified

Credentials:
  ✅ Stored in Netlify environment (not in code)
  ✅ Email password in environment only
  ✅ Stripe keys never exposed to frontend

Payment:
  ✅ Card details never touch our server
  ✅ Only token exchanged with backend
  ✅ Stripe webhook signature verified
  ✅ Double-check payment on webhook

Admin:
  ✅ Login required for admin.html
  ✅ Bookings not exposed publicly
  ✅ Only admin sees participant emails
```

---

## File Structure

```
julieannbrown-website/
├── netlify/functions/
│   ├── create-booking.js         ← User submits booking
│   ├── send-booking-email.js     ← Send confirmation emails
│   ├── stripe-webhook.js         ← Handle payment events
│   └── [other functions...]
│
├── data/
│   ├── workshops.json            ← Workshop details + pricing
│   ├── bookings.json             ← All booking records
│   └── [other data...]
│
├── js/
│   ├── workshops.js              ← Booking form logic
│   ├── admin.js                  ← Admin dashboard
│   └── [other scripts...]
│
├── BOOKING_SYSTEM.md             ← Implementation guide
├── BOOKING_SETUP.md              ← Detailed setup
├── QUICK_START.md                ← 5-min checklist
├── ENV_VARIABLES.md              ← Config reference
├── IMPLEMENTATION_SUMMARY.md     ← This overview
└── SYSTEM_ARCHITECTURE.md        ← You are here
```

---

## Key Endpoints

```
Frontend → Backend API Calls:

POST /.netlify/functions/create-booking
  Request: {name, email, phone, workshopId, workshopTitle, price}
  Response: {success, checkoutUrl}

GET /.netlify/functions/create-booking?workshop=w1
  Request: Query param workshopId
  Response: {bookings: [...]}

POST /.netlify/functions/send-booking-email
  Request: {userName, userEmail, workshopTitle, workshopId}
  Response: {success, message}

POST /.netlify/functions/stripe-webhook
  Request: Stripe event (from Stripe servers)
  Response: {received: true}
```

---

## Scaling Paths

**Current (up to 10,000 bookings):**
- JSON file storage
- Single Netlify instance
- Suitable for small to medium volume

**Medium Scale (10,000-100,000 bookings):**
- Upgrade to Netlify Blobs or MongoDB
- Add booking database
- Optimize queries

**Enterprise Scale (100,000+ bookings):**
- Full database (PostgreSQL/MySQL)
- Dedicated backend server
- API rate limiting
- Advanced analytics

---

## Troubleshooting Guide

```
Booking not appearing:
  ├─ Check Netlify function logs
  ├─ Verify STRIPE_SECRET_KEY set
  ├─ Check data/bookings.json permissions
  └─ Reload admin page

Payment declined:
  ├─ Use test card: 4242 4242 4242 4242
  ├─ Check expiry date in future
  ├─ Verify CVC is 3 digits
  └─ Check Stripe dashboard for errors

Email not sent:
  ├─ Verify GODADDY_PASSWORD correct
  ├─ Check GODADDY_EMAIL is valid
  ├─ Verify SMTP_HOST and PORT
  ├─ Check Netlify function logs
  └─ Verify inbox not in spam

Admin dashboard empty:
  ├─ Confirm bookings in bookings.json
  ├─ Check filter not excluding bookings
  ├─ Refresh page
  ├─ Clear browser cache
  └─ Check admin.js loaded
```

---

**System ready for use!** 🎉
