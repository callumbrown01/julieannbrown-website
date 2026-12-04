const crypto = require('crypto');
const { confirmBooking, claimEmailSend, releaseEmailSend, markExpired, countConfirmed } = require('../../lib/bookings-db');

console.log('🔔 [WEBHOOK] Module loaded');

// Save booking to GitHub
async function saveBookingToGithub(bookingData) {
  const githubToken = process.env.GITHUB_TOKEN;
  if (!githubToken) {
    console.warn('⚠️ [WEBHOOK] GITHUB_TOKEN not set - skipping GitHub save');
    return;
  }

  try {
    // Get current bookings.json from GitHub
    const getResponse = await fetch(
      'https://api.github.com/repos/callumbrown01/julieannbrown-website/contents/data/bookings.json',
      {
        headers: {
          Authorization: `token ${githubToken}`,
          Accept: 'application/vnd.github.v3+json'
        }
      }
    );

    if (!getResponse.ok) {
      console.error('❌ [WEBHOOK] Could not fetch current bookings.json from GitHub');
      return;
    }

    const currentFile = await getResponse.json();
    const currentBookings = JSON.parse(Buffer.from(currentFile.content, 'base64').toString());
    
    // Merge new booking
    const workshopId = bookingData.workshopId;
    if (!currentBookings[workshopId]) {
      currentBookings[workshopId] = [];
    }
    
    // Add or update booking
    const bookingIndex = currentBookings[workshopId].findIndex(
      b => b.stripeSessionId === bookingData.stripeSessionId
    );
    
    if (bookingIndex !== -1) {
      currentBookings[workshopId][bookingIndex] = bookingData;
    } else {
      currentBookings[workshopId].push(bookingData);
    }

    // Save updated bookings.json
    const saveResponse = await fetch(
      'https://api.github.com/repos/callumbrown01/julieannbrown-website/contents/data/bookings.json',
      {
        method: 'PUT',
        headers: {
          Authorization: `token ${githubToken}`,
          Accept: 'application/vnd.github.v3+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: `Webhook: Booking confirmed for ${bookingData.workshopTitle} - ${bookingData.name}`,
          content: Buffer.from(JSON.stringify(currentBookings, null, 2)).toString('base64'),
          sha: currentFile.sha,
          committer: {
            name: 'Stripe Webhook Bot',
            email: 'noreply@julieannbrown.com.au'
          }
        })
      }
    );

    if (!saveResponse.ok) {
      console.error('❌ [WEBHOOK] Could not save to GitHub:', await saveResponse.text());
      return;
    }

    console.log('✅ [WEBHOOK] Booking saved to GitHub');
  } catch (error) {
    console.error('❌ [WEBHOOK] Error saving to GitHub:', error.message);
  }
}
function verifyStripeSignature(rawBody, header, secret) {
  console.log('🔔 [WEBHOOK] Verifying signature...');
  
  try {
    const parts = header.split(',').map(p => p.trim());
    const timestamp = parts.find(p => p.startsWith('t='))?.slice(2);
    const signatures = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3));
    
    if (!timestamp || signatures.length === 0) {
      console.log('❌ [WEBHOOK] Missing timestamp or signatures in header');
      return false;
    }

    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (!Number.isFinite(age) || age > 300) {
      console.log('❌ [WEBHOOK] Signature too old:', age, 'seconds');
      return false;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest();

    const verified = signatures.some(sig => {
      const given = Buffer.from(sig, 'hex');
      return given.length === expected.length && crypto.timingSafeEqual(given, expected);
    });

    if (verified) {
      console.log('✅ [WEBHOOK] Signature verified');
    } else {
      console.log('❌ [WEBHOOK] Signature mismatch');
    }
    
    return verified;
  } catch (error) {
    console.error('❌ [WEBHOOK] Signature verification error:', error.message);
    return false;
  }
}

exports.handler = async (event) => {
  console.log('🔔 [WEBHOOK] Request received');
  
  try {
    if (event.httpMethod !== 'POST') {
      console.log('❌ [WEBHOOK] Wrong method:', event.httpMethod);
      return { 
        statusCode: 405, 
        body: JSON.stringify({ error: 'Method not allowed' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    console.log('🔔 [WEBHOOK] POST request detected');

    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    console.log('🔔 [WEBHOOK] Checking headers...');
    console.log('   - Signature header:', signature ? 'present' : 'MISSING');
    console.log('   - Secret env var:', secret ? 'set' : 'MISSING');

    if (!signature) {
      console.log('❌ [WEBHOOK] No stripe-signature header');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Missing stripe-signature header' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (!secret) {
      console.log('❌ [WEBHOOK] STRIPE_WEBHOOK_SECRET not set in environment');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Webhook secret not configured' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Get raw body for signature verification
    const rawBody = Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8');

    if (!verifyStripeSignature(rawBody, signature, secret)) {
      console.log('❌ [WEBHOOK] Signature verification failed');
      return { 
        statusCode: 403, 
        body: JSON.stringify({ error: 'Invalid signature' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Parse the event
    const stripeEvent = JSON.parse(event.body);
    console.log('📦 [WEBHOOK] Event type:', stripeEvent.type);

    if (stripeEvent.type === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      console.log('💳 [WEBHOOK] Payment completed:', session.id);
      
      const { workshopId, workshopTitle, userName } = session.metadata || {};
      const userEmail = session.customer_email;

      console.log('💳 [WEBHOOK] Workshop:', workshopId);
      console.log('💳 [WEBHOOK] User:', userName, '<' + userEmail + '>');

      if (!workshopId || !userName) {
        console.log('❌ [WEBHOOK] Missing metadata');
        return { 
          statusCode: 400, 
          body: JSON.stringify({ error: 'Missing metadata' }),
          headers: { 'Content-Type': 'application/json' }
        };
      }

      try {
        // 1. Save to Netlify Database
        console.log('💾 [WEBHOOK] Saving to Netlify Database...');
        const dbRow = await confirmBooking({
          sessionId: session.id,
          workshopId: workshopId,
          workshopTitle: workshopTitle,
          name: userName,
          email: userEmail,
          paymentId: session.payment_intent
        });
        console.log('✅ [WEBHOOK] Saved to Netlify Database:', dbRow);

        // 2. Claim email send right (to prevent duplicates from retries)
        const shouldSendEmail = await claimEmailSend(session.id);
        console.log('💌 [WEBHOOK] Email send claimed:', shouldSendEmail);

        if (shouldSendEmail) {
          // 3. Count total confirmed participants
          const totalParticipants = await countConfirmed(workshopId);
          console.log('📊 [WEBHOOK] Total confirmed participants:', totalParticipants);

          // 4. Send confirmation email to customer
          try {
            const siteUrl = process.env.SITE_URL || 'https://julieannbrown.com.au';
            const emailResponse = await fetch(`${siteUrl}/.netlify/functions/send-booking-confirmation`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: userName,
                email: userEmail,
                workshopTitle: workshopTitle,
                bookingRef: session.id,
                totalParticipants: totalParticipants
              })
            });
            if (emailResponse.ok) {
              console.log('✅ [WEBHOOK] Confirmation email sent to customer');
            } else {
              console.error('⚠️ [WEBHOOK] Email send returned:', emailResponse.status);
            }
          } catch (emailError) {
            console.error('⚠️ [WEBHOOK] Error sending confirmation email:', emailError.message);
            // Don't fail the webhook if email fails
          }
        }

        // 5. Save to GitHub (bookings.json backup)
        const bookingData = {
          id: session.id,
          name: userName,
          email: userEmail,
          status: 'confirmed',
          stripeSessionId: session.id,
          createdAt: new Date().toISOString(),
          confirmedAt: new Date().toISOString(),
          stripePaymentId: session.payment_intent,
          workshopTitle: workshopTitle
        };
        
        console.log('💾 [WEBHOOK] Saving to GitHub...');
        await saveBookingToGithub(bookingData);

        console.log('✅ [WEBHOOK] Booking confirmed successfully');
      } catch (processingError) {
        console.error('❌ [WEBHOOK] Error processing booking:', processingError.message);
        console.error('❌ [WEBHOOK] Stack:', processingError.stack);
        // Still return 200 to acknowledge receipt
      }

    } else if (stripeEvent.type === 'checkout.session.expired') {
      const session = stripeEvent.data.object;
      const { workshopId } = session.metadata || {};
      
      if (workshopId) {
        try {
          console.log('⏱️ [WEBHOOK] Marking booking as expired:', session.id);
          await markExpired(session.id);
          console.log('✅ [WEBHOOK] Booking marked expired');
        } catch (error) {
          console.error('⚠️ [WEBHOOK] Error marking expired:', error.message);
        }
      }
    } else {
      console.log('ℹ️ [WEBHOOK] Event ignored (type: ' + stripeEvent.type + ')');
    }

    console.log('✅ [WEBHOOK] Complete');
    return { 
      statusCode: 200, 
      body: JSON.stringify({ received: true }),
      headers: { 'Content-Type': 'application/json' }
    };

  } catch (error) {
    console.error('❌ [WEBHOOK] EXCEPTION:', error.message);
    console.error('❌ [WEBHOOK] Stack:', error.stack);
    return { 
      statusCode: 500, 
      body: JSON.stringify({ error: error.message }),
      headers: { 'Content-Type': 'application/json' }
    };
  }
};
