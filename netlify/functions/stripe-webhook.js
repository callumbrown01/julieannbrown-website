const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const BOOKINGS_FILE = path.join(__dirname, '../../data/bookings.json');

// Verify Stripe webhook signature
function verifyStripeWebhook(body, signature, secret) {
  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET not configured');
  }
  
  // Stripe signature format: t=timestamp,v1=signature
  const parts = signature.split(',');
  const timestamp = parts.find(p => p.startsWith('t='))?.substring(2);
  const v1 = parts.find(p => p.startsWith('v1='))?.substring(3);
  
  if (!timestamp || !v1) {
    throw new Error('Invalid Stripe signature format');
  }
  
  // Create signed content: timestamp.body
  const signedContent = `${timestamp}.${body}`;
  
  // Calculate expected signature
  const hash = crypto
    .createHmac('sha256', secret)
    .update(signedContent)
    .digest('hex');
  
  // Compare using timing-safe comparison
  return crypto.timingSafeEqual(
    Buffer.from(v1, 'hex'),
    Buffer.from(hash, 'hex')
  );
}

// Get bookings
function getBookings() {
  try {
    return JSON.parse(fs.readFileSync(BOOKINGS_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

// Save bookings
function saveBookings(bookings) {
  fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), 'utf-8');
}

// Send email directly (call email function inline)
async function sendBookingEmails(userName, userEmail, workshopTitle, workshopId, totalParticipants) {
  const smtpHost = process.env.GODADDY_SMTP_HOST || 'smtp.godaddy.com';
  const smtpPort = parseInt(process.env.GODADDY_SMTP_PORT) || 465;
  const fromEmail = process.env.GODADDY_EMAIL || 'noreply@julieannbrown.com.au';
  const fromPassword = process.env.GODADDY_PASSWORD;

  if (!fromPassword) {
    console.warn('GODADDY_PASSWORD not configured - skipping email');
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: true,
      auth: {
        user: fromEmail,
        pass: fromPassword
      }
    });

    const julesEmail = 'jules@julieannbrown.com.au';

    // Email to user
    const userEmailContent = `
      <h2>Booking Confirmed - ${workshopTitle}</h2>
      <p>Hi ${userName},</p>
      <p>Thank you for booking the ${workshopTitle} workshop with Julie-Ann Brown!</p>
      <p><strong>Workshop Details:</strong></p>
      <ul>
        <li><strong>Title:</strong> ${workshopTitle}</li>
        <li><strong>Booking Reference:</strong> ${workshopId}-${Date.now()}</li>
      </ul>
      <p>We look forward to seeing you in class!</p>
      <p>If you have any questions, please don't hesitate to contact us.</p>
      <p>Best regards,<br>Julie-Ann Brown</p>
    `;

    // Email to Jules with roster update
    const julesEmailContent = `
      <h2>New Booking - ${workshopTitle}</h2>
      <p>A new booking has been received!</p>
      <p><strong>Participant Details:</strong></p>
      <ul>
        <li><strong>Name:</strong> ${userName}</li>
        <li><strong>Email:</strong> ${userEmail}</li>
        <li><strong>Workshop:</strong> ${workshopTitle}</li>
        <li><strong>Booking Time:</strong> ${new Date().toLocaleString('en-AU')}</li>
      </ul>
      <p><strong>Current Class Roster:</strong></p>
      <p>Total confirmed participants: ${totalParticipants}</p>
      <hr>
      <p>Manage bookings at: ${process.env.SITE_URL || 'https://julieannbrown.com.au'}/admin.html</p>
    `;

    // Send email to user
    await transporter.sendMail({
      from: fromEmail,
      to: userEmail,
      subject: `Booking Confirmed - ${workshopTitle}`,
      html: userEmailContent,
      replyTo: julesEmail
    });

    console.log(`Email sent to user: ${userEmail}`);

    // Send email to Jules
    await transporter.sendMail({
      from: fromEmail,
      to: julesEmail,
      subject: `New Booking - ${workshopTitle}`,
      html: julesEmailContent,
      replyTo: userEmail
    });

    console.log(`Email sent to Jules: ${julesEmail}`);
    return true;
  } catch (error) {
    console.error('Error sending booking emails:', error.message);
    return false;
  }
}

exports.handler = async (event) => {
  // Only accept POST requests
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!signature || !secret) {
      console.error('Missing stripe signature or webhook secret');
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing webhook configuration' })
      };
    }

    // Verify webhook signature
    if (!verifyStripeWebhook(event.body, signature, secret)) {
      console.error('Invalid stripe signature');
      return {
        statusCode: 403,
        body: JSON.stringify({ error: 'Invalid signature' })
      };
    }

    const stripeEvent = JSON.parse(event.body);
    const eventType = stripeEvent.type;

    console.log(`Processing Stripe event: ${eventType}`);

    // Handle payment success
    if (eventType === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      const { workshopId, workshopTitle, userName } = session.metadata;
      const userEmail = session.customer_email;

      if (!workshopId) {
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Missing workshop info in metadata' })
        };
      }

      // Update booking status to confirmed
      const bookings = getBookings();
      if (bookings[workshopId]) {
        const bookingIndex = bookings[workshopId].findIndex(
          b => b.stripeSessionId === session.id
        );

        if (bookingIndex !== -1) {
          bookings[workshopId][bookingIndex].status = 'confirmed';
          bookings[workshopId][bookingIndex].confirmedAt = new Date().toISOString();
          bookings[workshopId][bookingIndex].stripePaymentId = session.payment_intent;
          saveBookings(bookings);

          // Send confirmation emails directly
          const totalParticipants = bookings[workshopId].filter(b => b.status === 'confirmed').length;
          const emailSent = await sendBookingEmails(
            userName,
            userEmail,
            workshopTitle,
            workshopId,
            totalParticipants
          );

          if (emailSent) {
            console.log(`✅ Emails sent for booking: ${workshopId} - ${userName}`);
          } else {
            console.warn(`⚠️ Email failed for booking: ${workshopId} - ${userName}`);
          }

          console.log(`Booking confirmed for ${workshopId}: ${userName}`);
        }
      }
    }

    // Handle payment failure
    if (eventType === 'checkout.session.expired') {
      const session = stripeEvent.data.object;
      const { workshopId } = session.metadata;

      if (workshopId) {
        const bookings = getBookings();
        if (bookings[workshopId]) {
          const bookingIndex = bookings[workshopId].findIndex(
            b => b.stripeSessionId === session.id
          );

          if (bookingIndex !== -1) {
            bookings[workshopId][bookingIndex].status = 'payment_expired';
            saveBookings(bookings);
            console.log(`Payment expired for booking: ${workshopId}`);
          }
        }
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ received: true })
    };
  } catch (error) {
    console.error('Webhook error:', error.message);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
};
