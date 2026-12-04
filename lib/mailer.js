// SMTP mailer using the site's GoDaddy / Microsoft 365 mailbox.
// Netlify has no built-in SMTP server, so real credentials are required.
const nodemailer = require('nodemailer');

const DEFAULT_HOST = 'smtp.office365.com';
// GoDaddy mailboxes are hosted on Microsoft 365; smtp.godaddy.com does not
// accept these logins, so treat it as unset.
const INVALID_HOSTS = ['smtp.godaddy.com'];

function createTransporter() {
  const user = process.env.GODADDY_EMAIL;
  const pass = process.env.GODADDY_PASSWORD;
  if (!user || !pass) {
    throw new Error('GODADDY_EMAIL / GODADDY_PASSWORD not configured');
  }

  let host = (process.env.GODADDY_SMTP_HOST || '').trim();
  let port = parseInt(process.env.GODADDY_SMTP_PORT, 10);
  if (!host || INVALID_HOSTS.includes(host.toLowerCase())) {
    host = DEFAULT_HOST;
    port = 587;
  }
  // Microsoft 365 only accepts STARTTLS on 587
  if (!port || (host.toLowerCase() === DEFAULT_HOST && port === 465)) port = 587;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user, pass },
    tls: { minVersion: 'TLSv1.2' },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
}

async function sendBookingEmails({ userName, userEmail, workshopTitle, bookingRef, totalParticipants }) {
  const julesEmail = 'jules@julieannbrown.com.au';
  const callumEmail = 'callummacdonaldbrown@gmail.com';
  const siteUrl = process.env.SITE_URL || 'https://julieannbrown.com.au';

  const name = escapeHtml(userName);
  const title = escapeHtml(workshopTitle);

  const transporter = createTransporter();
  const fromEmail = process.env.GODADDY_EMAIL;

  if (userEmail) {
    await transporter.sendMail({
      from: `Julie-Ann Brown <${fromEmail}>`,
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
    from: `Julie-Ann Brown Website <${fromEmail}>`,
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
