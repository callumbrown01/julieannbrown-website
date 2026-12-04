// Booking emails sent through Resend (https://resend.com), which integrates
// with Netlify. The sending domain (julieannbrown.com.au) must be verified in
// Resend for emails to reach customers.
const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'bookings@julieannbrown.com.au';

async function sendEmail(message) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY not configured');

  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    const err = new Error(`Resend ${res.status}: ${detail.slice(0, 300)}`);
    err.responseCode = res.status;
    throw err;
  }
  return res.json();
}

async function sendBookingEmails({ userName, userEmail, workshopTitle, bookingRef, totalParticipants }) {
  const julesEmail = 'jules@julieannbrown.com.au';
  const callumEmail = 'callummacdonaldbrown@gmail.com';
  const siteUrl = process.env.SITE_URL || 'https://julieannbrown.com.au';

  const name = escapeHtml(userName);
  const title = escapeHtml(workshopTitle);

  const fromEmail = process.env.RESEND_FROM_EMAIL || DEFAULT_FROM;

  if (userEmail) {
    await sendEmail({
      from: `Julie-Ann Brown <${fromEmail}>`,
      to: userEmail,
      reply_to: julesEmail,
      subject: `Booking Confirmed - ${workshopTitle}`,
      html: `
        <h2>Booking Confirmed - ${title}</h2>
        <p>Hi ${name},</p>
        <p>Thank you for booking the ${title} workshop with Julie-Ann Brown!</p>
        <p><strong>Workshop Details:</strong></p>
        <ul>
          <li><strong>Title:</strong> ${title}</li>
          <li><strong>Booking Reference:</strong> ${escapeHtml(bookingRef)}</li>
        </ul>
        <p>We look forward to seeing you in class!</p>
        <p>If you have any questions, please don't hesitate to contact us.</p>
        <p>Best regards,<br>Julie-Ann Brown</p>
      `
    });
    console.log('✅ [EMAIL] Customer confirmation sent');
  }

  await sendEmail({
    from: `Julie-Ann Brown Website <${fromEmail}>`,
    to: [julesEmail, callumEmail],
    reply_to: userEmail || undefined,
    subject: `New Booking - ${workshopTitle}`,
    html: `
      <h2>New Booking - ${title}</h2>
      <p>A new booking has been received!</p>
      <ul>
        <li><strong>Name:</strong> ${name}</li>
        <li><strong>Email:</strong> ${escapeHtml(userEmail)}</li>
        <li><strong>Workshop:</strong> ${title}</li>
        <li><strong>Booking Time:</strong> ${new Date().toLocaleString('en-AU')}</li>
      </ul>
      <p>Total confirmed participants: ${totalParticipants}</p>
      <hr>
      <p>Manage bookings at: ${siteUrl}/admin.html</p>
    `
  });
  console.log('✅ [EMAIL] Admin notification sent to Jules and Callum');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

module.exports = { sendBookingEmails };
