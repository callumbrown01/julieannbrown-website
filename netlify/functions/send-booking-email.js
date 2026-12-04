const { sendBookingEmails } = require('../../lib/mailer');

async function sendBookingEmail(userName, userEmail, workshopTitle, workshopId, totalParticipants) {
  await sendBookingEmails({
    userName,
    userEmail,
    workshopTitle,
    bookingRef: `${workshopId}-${Date.now()}`,
    totalParticipants
  });
  return true;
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
