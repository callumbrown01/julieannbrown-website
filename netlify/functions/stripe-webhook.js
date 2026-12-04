const crypto = require('crypto');
const https = require('https');

// Helper function for better logging
function logEvent(level, message, data = '') {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] [${level}] ${message} ${data}`;
  console.log(logEntry);
  
  // Also attempt to write to a temporary log file for debugging
  if (level === 'ERROR') {
    console.error(logEntry);
  }
}

logEvent('INFO', '🔔 [WEBHOOK] Module loaded');

// Verify the Stripe-Signature header
function verifyStripeSignature(rawBody, header, secret) {
  logEvent('INFO', '🔔 [WEBHOOK] Verifying signature...');
  
  try {
    const parts = header.split(',').map(p => p.trim());
    const timestamp = parts.find(p => p.startsWith('t='))?.slice(2);
    const signatures = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3));
    
    if (!timestamp || signatures.length === 0) {
      logEvent('WARN', '❌ [WEBHOOK] Missing timestamp or signatures in header');
      return false;
    }

    const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
    if (!Number.isFinite(age) || age > 300) {
      logEvent('WARN', '❌ [WEBHOOK] Signature too old:', age + ' seconds');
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
      logEvent('INFO', '✅ [WEBHOOK] Signature verified');
    } else {
      logEvent('WARN', '❌ [WEBHOOK] Signature mismatch');
    }
    
    return verified;
  } catch (error) {
    logEvent('ERROR', '❌ [WEBHOOK] Signature verification error:', error.message);
    return false;
  }
}

// Process enrollment - placeholder for next steps
async function processEnrollment(bookingData) {
  logEvent('INFO', '🎓 [ENROLLMENT] Starting enrollment process');
  logEvent('INFO', '🎓 [ENROLLMENT] Booking data received:', JSON.stringify(bookingData));
  
  try {
    // TODO: Add enrollment processing steps here
    // This could include:
    // - Sending confirmation email
    // - Creating user account
    // - Updating class roster
    // - Sending calendar invite
    // - Other business logic
    
    logEvent('INFO', '✅ [ENROLLMENT] Placeholder function called successfully');
    return true;
  } catch (error) {
    logEvent('ERROR', '❌ [ENROLLMENT] Error in enrollment process:', error.message);
    throw error;
  }
}

// Save booking via admin API (same method used by admin.js)
async function saveBookingToGithub(bookingData) {
  const githubToken = process.env.GITHUB_TOKEN;
  if (!githubToken) {
    logEvent('WARN', '⚠️ [WEBHOOK] GITHUB_TOKEN not set - skipping GitHub save');
    return;
  }

  try {
    // Set a timeout for GitHub operations
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    // Get current bookings.json from GitHub
    const getResponse = await fetch(
      'https://api.github.com/repos/callumbrown01/julieannbrown-website/contents/data/bookings.json',
      {
        signal: controller.signal,
        headers: {
          'Authorization': `token ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      }
    );

    if (!getResponse.ok) {
      logEvent('ERROR', '❌ [WEBHOOK] GitHub fetch failed:', getResponse.status);
      clearTimeout(timeoutId);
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
      logEvent('INFO', '💾 [WEBHOOK] Updated existing booking');
    } else {
      currentBookings[workshopId].push(bookingData);
      logEvent('INFO', '💾 [WEBHOOK] Added new booking');
    }

    // Save updated bookings.json
    const saveResponse = await fetch(
      'https://api.github.com/repos/callumbrown01/julieannbrown-website/contents/data/bookings.json',
      {
        method: 'PUT',
        signal: controller.signal,
        headers: {
          'Authorization': `token ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json',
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

    clearTimeout(timeoutId);

    if (!saveResponse.ok) {
      const errorText = await saveResponse.text();
      logEvent('ERROR', '❌ [WEBHOOK] GitHub save failed:', saveResponse.status + ' ' + errorText);
      return;
    }

    logEvent('INFO', '✅ [WEBHOOK] Booking saved to GitHub');
  } catch (error) {
    if (error.name === 'AbortError') {
      logEvent('ERROR', '❌ [WEBHOOK] GitHub operation timeout');
    } else {
      logEvent('ERROR', '❌ [WEBHOOK] Error saving to GitHub:', error.message);
    }
  }
}

exports.handler = async (event) => {
  logEvent('INFO', '🔔 [WEBHOOK] Request received');
  
  try {
    if (event.httpMethod !== 'POST') {
      logEvent('WARN', '❌ [WEBHOOK] Wrong method:', event.httpMethod);
      return { 
        statusCode: 405, 
        body: JSON.stringify({ error: 'Method not allowed' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    const signature = event.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    logEvent('INFO', '🔔 [WEBHOOK] Checking headers...');
    logEvent('INFO', '   - Signature header: ' + (signature ? 'present' : 'MISSING'));
    logEvent('INFO', '   - Secret env var: ' + (secret ? 'set' : 'MISSING'));

    if (!signature) {
      logEvent('WARN', '❌ [WEBHOOK] No stripe-signature header');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Missing stripe-signature header' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    if (!secret) {
      logEvent('WARN', '❌ [WEBHOOK] STRIPE_WEBHOOK_SECRET not set');
      return { 
        statusCode: 400, 
        body: JSON.stringify({ error: 'Webhook secret not configured' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Get raw body for signature verification
    const rawBody = Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8');

    if (!verifyStripeSignature(rawBody, signature, secret)) {
      logEvent('WARN', '❌ [WEBHOOK] Signature verification failed');
      return { 
        statusCode: 403, 
        body: JSON.stringify({ error: 'Invalid signature' }),
        headers: { 'Content-Type': 'application/json' }
      };
    }

    // Parse the event
    const stripeEvent = JSON.parse(event.body);
    logEvent('INFO', '📦 [WEBHOOK] Event type:', stripeEvent.type);

    if (stripeEvent.type === 'checkout.session.completed') {
      const session = stripeEvent.data.object;
      logEvent('INFO', '💳 [WEBHOOK] Payment completed:', session.id);
      
      const { workshopId, workshopTitle, userName } = session.metadata || {};
      const userEmail = session.customer_email;

      logEvent('INFO', '💳 [WEBHOOK] Workshop:', workshopId);
      logEvent('INFO', '💳 [WEBHOOK] User:', userName + ' <' + userEmail + '>');

      if (!workshopId || !userName) {
        logEvent('WARN', '❌ [WEBHOOK] Missing metadata');
        return { 
          statusCode: 400, 
          body: JSON.stringify({ error: 'Missing metadata' }),
          headers: { 'Content-Type': 'application/json' }
        };
      }

      // Create booking data
      const bookingData = {
        id: session.id,
        name: userName,
        email: userEmail,
        status: 'confirmed',
        stripeSessionId: session.id,
        createdAt: new Date().toISOString(),
        confirmedAt: new Date().toISOString(),
        stripePaymentId: session.payment_intent,
        workshopTitle: workshopTitle,
        workshopId: workshopId
      };
      
      // Call enrollment function
      try {
        await processEnrollment(bookingData);
        logEvent('INFO', '✅ [WEBHOOK] Enrollment initiated');
      } catch (error) {
        logEvent('ERROR', '⚠️ [WEBHOOK] Enrollment failed:', error.message);
      }
      
      // Save booking to GitHub (fire and forget - don't block webhook response)
      saveBookingToGithub(bookingData).catch(err => {
        logEvent('WARN', '⚠️ [WEBHOOK] Background save failed:', err.message);
      });

      logEvent('INFO', '✅ [WEBHOOK] Webhook processed successfully');
    } else if (stripeEvent.type === 'checkout.session.expired') {
      logEvent('INFO', '⏱️ [WEBHOOK] Session expired:', stripeEvent.data.object.id);
    } else {
      logEvent('INFO', 'ℹ️ [WEBHOOK] Event ignored (type: ' + stripeEvent.type + ')');
    }

    logEvent('INFO', '✅ [WEBHOOK] Complete');
    return { 
      statusCode: 200, 
      body: JSON.stringify({ received: true }),
      headers: { 'Content-Type': 'application/json' }
    };

  } catch (error) {
    logEvent('ERROR', '❌ [WEBHOOK] EXCEPTION:', error.message);
    logEvent('ERROR', '❌ [WEBHOOK] Stack:', error.stack);
    return { 
      statusCode: 500, 
      body: JSON.stringify({ error: error.message }),
      headers: { 'Content-Type': 'application/json' }
    };
  }
};
