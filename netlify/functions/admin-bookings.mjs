import { fromLambda } from '../../lib/lambda-adapter.mjs';
// Returns all bookings for the admin panel. Requires the admin password.
import crypto from 'crypto';
import bookingsDb from '../../lib/bookings-db.mjs';

const ADMIN_PASSWORD_HASH = 'c9374488070ef72bbc2b6a766efe60e2af03f27ac5d09d3e0fee87337a6ef928';

const headers = { 'Content-Type': 'application/json' };

const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const { password, workshopId } = JSON.parse(event.body || '{}');
    const hash = crypto.createHash('sha256').update(password || '').digest('hex');
    if (hash !== ADMIN_PASSWORD_HASH) {
      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Unauthorized' }) };
    }

    const rows = await bookingsDb.listBookings(workshopId);
    // Group by workshop to match the shape the admin panel expects
    const grouped = {};
    for (const b of rows) {
      (grouped[b.workshopId] ||= []).push(b);
    }
    return { statusCode: 200, headers, body: JSON.stringify({ bookings: grouped }) };
  } catch (error) {
    console.error('admin-bookings error:', error);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Could not load bookings' }) };
  }
};

export default fromLambda(handler);
