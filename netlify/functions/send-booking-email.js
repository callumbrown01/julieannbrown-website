const https = require('https');
const nodemailer = require('nodemailer');

// Initialize email transporter with GoDaddy SMTP
function createEmailTransporter() {
  const smtpHost = process.env.GODADDY_SMTP_HOST || 'smtp.godaddy.com';
  const smtpPort = parseInt(process.env.GODADDY_SMTP_PORT) || 465;
  const fromEmail = process.env.GODADDY_EMAIL || 'noreply@julieannbrown.com.au';
  const fromPassword = process.env.GODADDY_PASSWORD;

  if (!fromPassword) {
    console.error('GODADDY_PASSWORD not configured');
    return null;
  }

  return nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: true,
    auth: {
      user: fromEmail,
      pass: fromPassword
    }
  });
}

// Send booking confirmation email
async function sendBookingEmail(userName, userEmail, workshopTitle, workshopId, totalParticipants) {
  const transporter = createEmailTransporter();
  if (!transporter) {
    throw new Error('Email transporter not configured');
  }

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

  try {
    // Send email to user
    await transporter.sendMail({
      from: process.env.GODADDY_EMAIL,
      to: userEmail,
      subject: `Booking Confirmed - ${workshopTitle}`,
      html: userEmailContent,
      replyTo: julesEmail
    });

    // Send email to Jules
    await transporter.sendMail({
      from: process.env.GODADDY_EMAIL,
      to: julesEmail,
      subject: `New Booking - ${workshopTitle}`,
      html: julesEmailContent,
      replyTo: userEmail
    });

    console.log('Booking emails sent successfully');
    return true;
  } catch (error) {
    console.error('Error sending booking emails:', error);
    throw error;
  }
}

exports.handler = async (event) => {
  // Handle CORS preflight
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
    const { userName, userEmail, workshopTitle, workshopId, totalParticipants } = JSON.parse(event.body);

    if (!userName || !userEmail || !workshopTitle || !workshopId) {
      return {
        statusCode: 400,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ error: 'Missing required fields' })
      };
    }

    await sendBookingEmail(userName, userEmail, workshopTitle, workshopId, totalParticipants || 1);

    return {
      statusCode: 200,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        success: true,
        message: 'Booking confirmation email sent'
      })
    };
  } catch (error) {
    console.error('Error in send-booking-email:', error);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        success: false,
        error: error.message || 'Error sending email'
      })
    };
  }
};
