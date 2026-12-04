// Server-side source of truth for bookable classes, prices and capacity.
// Prices and dates come from data/workshops.json (bundled at deploy time),
// never from the browser.
import workshops from '../data/workshops.json';

export function findClass(workshopId, classId) {
  const workshop = workshops.find(w => w.id === workshopId);
  if (!workshop || !Array.isArray(workshop.sessions)) return null;
  const session = workshop.sessions.find(s => s.id === classId);
  if (!session) return null;
  return {
    workshop,
    session,
    capacity: workshop.maxParticipants || 4,
    price: workshop.priceAUD
  };
}

// Every bookable class with its studio days, e.g. for availability lookups.
export function listClasses() {
  const out = [];
  for (const workshop of workshops) {
    for (const session of workshop.sessions || []) {
      out.push({
        workshopId: workshop.id,
        classId: session.id,
        dates: session.dates,
        capacity: workshop.maxParticipants || 4
      });
    }
  }
  return out;
}

export default { findClass, listClasses };
