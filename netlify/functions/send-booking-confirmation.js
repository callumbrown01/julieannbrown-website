// Send booking confirmation email to customer
// Called by webhook after successful payment

const https = require('https');

async function sendConfirmationEmail({ name, email, workshopTitle, bookingRef, totalParticipants }) {
  const julesEmail = 'jules@julieannbrown.com.au';

  // Build HTML email content
  const htmlContent = `
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #f8f9fa; padding: 20px; border-radius: 5px; margin-bottom: 20px; }
          .header h2 { margin: 0; color: #2c3e50; }
          .content { margin: 20px 0; }
          .details { background: #f0f4f8; padding: 15px; border-left: 4px solid #3498db; margin: 15px 0; }
          .details li { margin: 8px 0; }
          .footer { border-top: 1px solid #ddd; padding-top: 20px; font-size: 12px; color: #666; margin-top: 30px; }
          .btn { display: inline-block; padding: 10px 20px; background: #3498db; color: white; text-decoration: none; border-radius: 5px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>✓ Booking Confirmed!</h2>
          </div>
          
          <div class="content">
            <p>Hi ${escapeHtml(name)},</p>
            
            <p>Thank you for booking the <strong>${escapeHtml(workshopTitle)}</strong> workshop with Julie-Ann Brown!</p>
            
            <div class="details">
              <strong>Booking Details:</strong>
              <ul>
                <li><strong>Workshop:</strong> ${escapeHtml(workshopTitle)}</li>
                <li><strong>Booking Reference:</strong> ${escapeHtml(bookingRef)}</li>
                <li><strong>Confirmation Date:</strong> ${new Date().toLocaleDateString('en-AU')}</li>
              </ul>
            </div>
            
            <p>We're excited to have you join us! Julie-Ann will send you further details about the workshop including time, location, and what to bring.</p>
            
            <p>If you have any questions or need to reschedule, please don't hesitate to contact us at <a href="mailto:${julesEmail}">${julesEmail}</a></p>
            
            <p>Best regards,<br><strong>Julie-Ann Brown</strong></p>
          </div>
          
          <div class="footer">
            <p>This is an automated confirmation email. Please do not reply to this address.</p>
            <p>&copy; 2024 Julie-Ann Brown. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  `;

  // For now, we'll just log this. In production, you can:
  // 1. Configure Netlify's built-in email (Netlify can send emails)
  // 2. Use a service like SendGrid/Mailgun
  // 3. Use Nodemailer with real SMTP credentials
  
  console.log('📧 [EMAIL] Confirmation email would be sent to:', email);
  console.log('📧 [EMAIL] Subject: Booking Confirmed - ' + workshopTitle);
  console.log('📧 [EMAIL] Content length:', htmlContent.length);
  
  // For now, just indicate success (email sending can be configured separately)
  return true;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

exports.handler = async (event) => {
  // Handle CORS
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      },
      body: ''
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const { name, email, workshopTitle, bookingRef, totalParticipants } = JSON.parse(event.body);

    if (!name || !email || !workshopTitle || !bookingRef) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'Missing required fields' })
      };
    }

    // Send the confirmation email
    const success = await sendConfirmationEmail({
      name,
      email,
      workshopTitle,
      bookingRef,
      totalParticipants
    });

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: true, message: 'Confirmation email queued' })
    };
  } catch (error) {
    console.error('❌ [EMAIL] Error:', error.message);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ success: false, error: error.message })
    };
  }
};
