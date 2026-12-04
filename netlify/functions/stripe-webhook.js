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

async function sendBookingEmails(userName, userEmail, workshopTitle, workshopId, totalParticipants) {
  const smtpHost = process.env.GODADDY_SMTP_HOST || 'smtp.godaddy.com';
  const smtpPort = parseInt(process.env.GODADDY_SMTP_PORT) || 465;
  const fromEmail = process.env.GODADDY_EMAIL || 'noreply@julieannbrown.com.au';
  const fromPassword = process.env.GODADDY_PASSWORD;

  if (!fromPassword) {
    console.log('⚠️ [EMAIL] GODADDY_PASSWORD not configured - skipping emails');
    return false;
  }

  if (!fromEmail) {
    console.error('❌ [EMAIL] GODADDY_EMAIL not configured');
    return false;
  }

  try {
    console.log(`📧 [EMAIL] Setting up transporter for ${fromEmail}`);
    
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: true,
      auth: {
        user: fromEmail,
        pass: fromPassword
      }
    });

    console.log(`📧 [EMAIL] Transporter created`);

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
    console.log(`📮 [EMAIL] Sending to user: ${userEmail}`);
    await transporter.sendMail({
      from: fromEmail,
      to: userEmail,
      subject: `Booking Confirmed - ${workshopTitle}`,
      html: userEmailContent,
      replyTo: julesEmail
    });
    console.log(`✅ [EMAIL] User email sent`);

    // Send email to Jules
    console.log(`📮 [EMAIL] Sending to Jules: ${julesEmail}`);
    await transporter.sendMail({
      from: fromEmail,
      to: julesEmail,
      subject: `New Booking - ${workshopTitle}`,
      html: julesEmailContent,
      replyTo: userEmail
    });
    console.log(`✅ [EMAIL] Jules email sent`);
    
    return true;
  } catch (error) {
    console.error(`❌ [EMAIL] Error: ${error.message}`);
    return false;
  }
}

exports.handler = async (event) => {
  console.log('🔔 [WEBHOOK] Request received');
  
  // Only accept POST requests
  if (event.httpMethod !== 'POST') {
    console.log(`🔔 [WEBHOOK] Wrong method: ${event.httpMethod}`);
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    console.log('🔔 [WEBHOOK] Starting webhook processing');
    
    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    console.log(`🔔 [WEBHOOK] Signature header present: ${!!signature}`);
    console.log(`🔔 [WEBHOOK] STRIPE_WEBHOOK_SECRET configured: ${!!secret}`);

    if (!signature) {
      console.error('❌ [WEBHOOK] Missing Stripe signature header');
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing stripe-signature header' })
      };
    }

    if (!secret) {
      console.error('❌ [WEBHOOK] STRIPE_WEBHOOK_SECRET not configured');
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Webhook secret not configured' })
      };
    }

    console.log('🔔 [WEBHOOK] Verifying signature...');
    // Verify webhook signature
    if (!verifyStripeWebhook(event.body, signature, secret)) {
      console.error('❌ [WEBHOOK] Signature verification failed');
      return {
        statusCode: 403,
        body: JSON.stringify({ error: 'Invalid signature' })
      };
    }

    console.log('✅ [WEBHOOK] Signature verified');

    const stripeEvent = JSON.parse(event.body);
    const eventType = stripeEvent.type;

    console.log(`📦 [WEBHOOK] Processing event type: ${eventType}`);

    // Handle payment success
    if (eventType === 'checkout.session.completed') {
      console.log('💳 [WEBHOOK] Payment completed event detected');
      
      const session = stripeEvent.data.object;
      const { workshopId, workshopTitle, userName } = session.metadata || {};
      const userEmail = session.customer_email;

      console.log(`💳 [WEBHOOK] Session: ${session.id}`);
      console.log(`💳 [WEBHOOK] Workshop: ${workshopId}, User: ${userName}`);

      if (!workshopId || !userName) {
        console.error('❌ [WEBHOOK] Missing metadata - workshopId or userName');
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Missing metadata' })
        };
      }

      // Update booking status to confirmed
      console.log('💾 [WEBHOOK] Loading bookings...');
      const bookings = getBookings();
      
      if (!bookings[workshopId]) {
        console.log(`💾 [WEBHOOK] Creating new workshop entry: ${workshopId}`);
        bookings[workshopId] = [];
      }

      const bookingIndex = bookings[workshopId].findIndex(
        b => b.stripeSessionId === session.id
      );

      console.log(`💾 [WEBHOOK] Found booking at index: ${bookingIndex}`);

      if (bookingIndex === -1) {
        console.log(`💾 [WEBHOOK] Creating new booking entry`);
        
        bookings[workshopId].push({
          id: session.id,
          name: userName,
          email: userEmail,
          status: 'confirmed',
          stripeSessionId: session.id,
          createdAt: new Date().toISOString(),
          confirmedAt: new Date().toISOString(),
          stripePaymentId: session.payment_intent,
          workshopTitle: workshopTitle
        });
      } else {
        console.log(`💾 [WEBHOOK] Updating existing booking at index ${bookingIndex}`);
        bookings[workshopId][bookingIndex].status = 'confirmed';
        bookings[workshopId][bookingIndex].confirmedAt = new Date().toISOString();
        bookings[workshopId][bookingIndex].stripePaymentId = session.payment_intent;
      }

      // Save bookings to file
      console.log('💾 [WEBHOOK] Saving bookings...');
      saveBookings(bookings);
      console.log('✅ [WEBHOOK] Bookings saved');

      // Send confirmation emails - but don't crash if it fails
      const totalParticipants = bookings[workshopId].filter(b => b.status === 'confirmed').length;
      
      console.log(`📧 [WEBHOOK] Sending emails (${totalParticipants} confirmed)`);
      
      try {
        const emailSent = await sendBookingEmails(
          userName,
          userEmail,
          workshopTitle,
          workshopId,
          totalParticipants
        );

        if (emailSent) {
          console.log(`✅ [WEBHOOK] Emails sent`);
        } else {
          console.log(`⚠️ [WEBHOOK] Email skipped - credentials missing`);
        }
      } catch (emailError) {
        console.error(`⚠️ [WEBHOOK] Email error (continuing anyway): ${emailError.message}`);
      }

      console.log(`✅ [WEBHOOK] Webhook completed successfully`);
    }

    // Handle payment failure
    if (eventType === 'checkout.session.expired') {
      console.log('⏱️ [WEBHOOK] Session expired event');
      
      const session = stripeEvent.data.object;
      const { workshopId } = session.metadata || {};

      if (workshopId) {
        const bookings = getBookings();
        if (bookings[workshopId]) {
          const bookingIndex = bookings[workshopId].findIndex(
            b => b.stripeSessionId === session.id
          );

          if (bookingIndex !== -1) {
            bookings[workshopId][bookingIndex].status = 'payment_expired';
            saveBookings(bookings);
            console.log(`✅ [WEBHOOK] Marked as expired`);
          }
        }
      }
    }

    console.log('✅ [WEBHOOK] Done');
    return {
      statusCode: 200,
      body: JSON.stringify({ received: true })
    };
  } catch (error) {
    console.error(`❌ [WEBHOOK] ERROR: ${error.message}`);
    console.error(`❌ [WEBHOOK] Stack: ${error.stack}`);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
};
