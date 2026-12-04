const nodemailer = require('nodemailer');

async function sendBookingEmails({ userName, userEmail, workshopTitle, bookingRef, totalParticipants }) {
  const julesEmail = 'jules@julieannbrown.com.au';
  const callumEmail = 'callummacdonaldbrown@gmail.com';
  const siteUrl = process.env.SITE_URL || 'https://julieannbrown.com.au';

  const name = escapeHtml(userName);
  const title = escapeHtml(workshopTitle);

  // Use Netlify's default SMTP (no credentials needed)
  const transporter = nodemailer.createTransport({
    host: 'localhost',
    port: 1025,
    secure: false
  });

  if (userEmail) {
    await transporter.sendMail({
      from: `Julie-Ann Brown <noreply@julieannbrown.com.au>`,
      to: userEmail,
      replyTo: julesEmail,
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

  await transporter.sendMail({
    from: `Julie-Ann Brown Website <noreply@julieannbrown.com.au>`,
    to: `${julesEmail}, ${callumEmail}`,
    replyTo: userEmail || undefined,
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
