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
    console.warn('⚠️ GODADDY_PASSWORD not configured - skipping email (ADD to Netlify environment variables)');
    return false;
  }

  if (!fromEmail) {
    console.error('❌ GODADDY_EMAIL not configured');
    return false;
  }

  try {
    console.log(`📧 Creating email transporter for: ${fromEmail} (host: ${smtpHost}:${smtpPort})`);
    
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: true,
      auth: {
        user: fromEmail,
        pass: fromPassword
      }
    });

    // Verify connection
    console.log(`🔗 Verifying SMTP connection...`);
    await transporter.verify();
    console.log(`✅ SMTP connection verified`);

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
    console.log(`📮 Sending confirmation email to user: ${userEmail}`);
    await transporter.sendMail({
      from: fromEmail,
      to: userEmail,
      subject: `Booking Confirmed - ${workshopTitle}`,
      html: userEmailContent,
      replyTo: julesEmail
    });
    console.log(`✅ User confirmation email sent`);

    // Send email to Jules
    console.log(`📮 Sending notification email to Jules: ${julesEmail}`);
    await transporter.sendMail({
      from: fromEmail,
      to: julesEmail,
      subject: `New Booking - ${workshopTitle}`,
      html: julesEmailContent,
      replyTo: userEmail
    });
    console.log(`✅ Jules notification email sent`);
    
    return true;
  } catch (error) {
    console.error(`❌ Error sending booking emails: ${error.message}`);
    console.error(`   Full error: ${JSON.stringify(error)}`);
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

    console.log(`🔔 Webhook received. Signature present: ${!!signature}, Secret configured: ${!!secret}`);

    if (!signature) {
      console.error('❌ Missing Stripe signature header');
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing stripe-signature header' })
      };
    }

    if (!secret) {
      console.error('❌ STRIPE_WEBHOOK_SECRET not configured in Netlify environment variables');
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Webhook secret not configured. Add STRIPE_WEBHOOK_SECRET to Netlify environment variables.' })
      };
    }

    // Verify webhook signature
    if (!verifyStripeWebhook(event.body, signature, secret)) {
      console.error('❌ Invalid Stripe signature - webhook verification failed');
      return {
        statusCode: 403,
        body: JSON.stringify({ error: 'Invalid signature' })
      };
    }

    console.log('✅ Webhook signature verified');

    const stripeEvent = JSON.parse(event.body);
    const eventType = stripeEvent.type;

    console.log(`📦 Processing Stripe event: ${eventType}`);

    // Handle payment success
    if (eventType === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      const { workshopId, workshopTitle, userName } = session.metadata || {};
      const userEmail = session.customer_email;

      console.log(`💳 Payment completed for session: ${session.id}`);
      console.log(`   Workshop ID: ${workshopId}, User: ${userName}, Email: ${userEmail}`);

      if (!workshopId || !userName) {
        console.error('❌ Missing required metadata - workshopId or userName not in session metadata');
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Missing workshop info in metadata' })
        };
      }

      // Update booking status to confirmed
      const bookings = getBookings();
      
      if (!bookings[workshopId]) {
        console.warn(`⚠️ Workshop ID ${workshopId} not found in bookings`);
        // Create the workshop booking array if it doesn't exist
        bookings[workshopId] = [];
      }

      const bookingIndex = bookings[workshopId].findIndex(
        b => b.stripeSessionId === session.id
      );

      if (bookingIndex === -1) {
        console.warn(`⚠️ Stripe session ${session.id} not found in existing bookings for ${workshopId}`);
        console.log(`   Creating new booking entry for this session`);
        
        // Create a new booking entry if the session wasn't found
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
        // Update existing booking
        bookings[workshopId][bookingIndex].status = 'confirmed';
        bookings[workshopId][bookingIndex].confirmedAt = new Date().toISOString();
        bookings[workshopId][bookingIndex].stripePaymentId = session.payment_intent;
        
        console.log(`✏️ Updated existing booking at index ${bookingIndex}`);
      }

      // Save bookings to file
      try {
        saveBookings(bookings);
        console.log(`💾 Bookings saved successfully`);
      } catch (saveError) {
        console.error(`❌ Error saving bookings: ${saveError.message}`);
        throw saveError;
      }

      // Send confirmation emails directly
      const totalParticipants = bookings[workshopId].filter(b => b.status === 'confirmed').length;
      
      console.log(`📧 Attempting to send confirmation emails (${totalParticipants} total confirmed)`);
      
      const emailSent = await sendBookingEmails(
        userName,
        userEmail,
        workshopTitle,
        workshopId,
        totalParticipants
      );

      if (emailSent) {
        console.log(`✅ Emails sent successfully for booking: ${workshopId} - ${userName}`);
      } else {
        console.warn(`⚠️ Email sending failed or was skipped for booking: ${workshopId} - ${userName}`);
        console.warn(`   This may be because GODADDY_PASSWORD is not configured`);
      }

      console.log(`✅ Booking workflow completed for ${workshopId}: ${userName}`);
    }

    // Handle payment failure
    if (eventType === 'checkout.session.expired') {
      const session = stripeEvent.data.object;
      const { workshopId } = session.metadata || {};

      console.log(`⏱️ Checkout session expired: ${session.id} for workshop ${workshopId}`);

      if (workshopId) {
        const bookings = getBookings();
        if (bookings[workshopId]) {
          const bookingIndex = bookings[workshopId].findIndex(
            b => b.stripeSessionId === session.id
          );

          if (bookingIndex !== -1) {
            bookings[workshopId][bookingIndex].status = 'payment_expired';
            saveBookings(bookings);
            console.log(`✅ Payment expired status saved for booking: ${workshopId}`);
          }
        }
      }
    }

    console.log(`✅ Webhook processed successfully`);
    return {
      statusCode: 200,
      body: JSON.stringify({ received: true })
    };
  } catch (error) {
    console.error(`❌ Webhook error: ${error.message}`);
    console.error(`   Stack: ${error.stack}`);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
};
