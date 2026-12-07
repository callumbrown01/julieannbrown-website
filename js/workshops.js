// ─── CONFIG ───────────────────────────────────────────────────────
const GITHUB_OWNER = 'callumbrown01';
const GITHUB_REPO = 'julieannbrown-website';

// ─── DATA ──────────────────────────────────────────────────────────
let workshopsData = [];
let currentEnrolWorkshop = null;
let currentEnrolClass = null;
let currentGiftCardWorkshop = null;
let classAvailability = {}; // "workshopId:classId" -> { remaining, capacity, started }
let availabilityLoaded = false;
let selectedClassId = null;

// ─── INIT ──────────────────────────────────────────────────────────
async function initWorkshops() {
  try {
    // Fetch from local file (GitHub updates via Netlify Functions)
    const res = await fetch('data/workshops.json');
    if (!res.ok) throw new Error('Failed to fetch');
    workshopsData = await res.json();
  } catch (e) {
    console.error('Failed to load workshops:', e);
    workshopsData = [];
  }
  renderWorkshops();
  loadAvailability();
  showReturnMessage();
}

async function loadAvailability() {
  try {
    const res = await fetch('/.netlify/functions/create-booking', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to load availability');
    classAvailability = (await res.json()).classes || {};
    availabilityLoaded = true;
  } catch (e) {
    console.error('Failed to load class availability:', e);
  }
  renderWorkshops();
  if (typeof refreshCalendarAvailability === 'function') refreshCalendarAvailability();
}

function getClassAvailability(workshop, cls) {
  const key = `${workshop.id}:${cls.id}`;
  const info = classAvailability[key];
  const capacity = workshop.maxParticipants || 4;
  const today = new Date().toISOString().slice(0, 10);
  const started = info ? info.started : cls.dates[0] < today;
  const remaining = info ? info.remaining : capacity;
  return { remaining, capacity, started, full: remaining <= 0, bookable: !started && remaining > 0 };
}

function isWorkshopSoldOut(workshop) {
  if (!availabilityLoaded || !Array.isArray(workshop.sessions) || workshop.sessions.length === 0) return false;
  return workshop.sessions.every(cls => !getClassAvailability(workshop, cls).bookable);
}

function showReturnMessage() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('success') === 'true') {
    alert('Thank you! Your payment was received and your place is booked. A confirmation email is on its way.');
  } else if (params.get('cancelled') === 'true') {
    alert('Your booking was cancelled and you have not been charged.');
  } else {
    return;
  }
  history.replaceState(null, '', window.location.pathname);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ─── RENDER ───────────────────────────────────────────────────────
function renderWorkshops() {
  const container = document.getElementById('workshops-list');
  container.innerHTML = '';

  if (workshopsData.length === 0) {
    container.innerHTML = '<p class="no-workshops">No workshops available at the moment. Check back later!</p>';
    return;
  }

  workshopsData.forEach(workshop => {
    const div = document.createElement('div');
    const soldOut = isWorkshopSoldOut(workshop);
    div.className = 'workshop-card' + (soldOut ? ' sold-out' : '');
    div.onclick = () => openWorkshopInfo(workshop.id);

    const imageHtml = workshop.image ? `<img src="${workshop.image}" alt="${workshop.title}" class="workshop-image">` : '';

    div.innerHTML = `
      ${imageHtml}
      <div class="workshop-overlay">
        <h3>${workshop.title}</h3>
        ${soldOut ? '<span class="workshop-full-badge">Fully booked</span>' : ''}
      </div>
    `;
    container.appendChild(div);
  });
}

// ─── WORKSHOP INFO MODAL ───────────────────────────────────────────
function openWorkshopInfo(workshopId, preselectClassId) {
  const workshop = workshopsData.find(w => w.id === workshopId);
  if (!workshop || !workshop.modalContent) return;

  // Handle gift card specially
  if (workshop.id === 'w6') {
    openGiftCardForm();
    return;
  }

  const modal = document.getElementById('workshop-info-modal');
  const body = document.getElementById('workshop-info-body');
  const content = workshop.modalContent;

  let html = `<h2>${content.title}</h2>`;

  if (content.dates) {
    html += `<div class="workshop-detail"><strong>Dates:</strong> ${content.dates.split('\n').join('<br>')}</div>`;
  }

  if (content.time) {
    html += `<div class="workshop-detail"><strong>Time:</strong> ${content.time}</div>`;
  }

  if (content.investment) {
    html += `<div class="workshop-detail"><strong>Investment:</strong> ${content.investment}</div>`;
  }

  if (content.location) {
    html += `<div class="workshop-detail"><strong>Location:</strong> ${content.location}</div>`;
  }

  if (content.description) {
    html += `<div class="workshop-description-full">${content.description.split('\n').join('<br>')}</div>`;
  }

  const hasClasses = Array.isArray(workshop.sessions) && workshop.sessions.length > 0;
  selectedClassId = null;

  if (!workshop.isPlaceholder && hasClasses) {
    html += `<div class="class-picker"><h3>Choose your class</h3><div class="class-options">`;
    workshop.sessions.forEach(cls => {
      const a = getClassAvailability(workshop, cls);
      let status;
      if (a.started) status = 'Booking closed';
      else if (a.full) status = 'Full';
      else status = 'Available';
      html += `
        <button type="button" class="class-option${a.bookable ? '' : ' is-full'}" data-class-id="${escapeHtml(cls.id)}"
          ${a.bookable ? '' : 'disabled aria-disabled="true"'} onclick="selectClass('${escapeHtml(cls.id)}')">
          <span class="class-option-label">${escapeHtml(cls.label)}</span>
          <span class="class-option-status">${status}</span>
        </button>`;
    });
    html += `</div></div>`;

    const anyBookable = workshop.sessions.some(cls => getClassAvailability(workshop, cls).bookable);
    html += `
      <div class="workshop-modal-actions">
        <button class="btn-workshop-book" id="workshop-book-btn" disabled onclick="openEnrolForm('${workshop.id}')">${anyBookable ? 'Select a class to book' : 'Fully booked'}</button>
        <button class="btn-workshop-email" onclick="openEmailModal()">Unsure? Email me</button>
      </div>
    `;
  } else {
    html += `
      <div class="workshop-modal-actions">
        <button class="btn-workshop-email" onclick="openEmailModal()">Interested? Email me</button>
      </div>
    `;
  }

  html += `<div class="workshop-modal-terms"><a href="#" onclick="openTermsModal(event)">Terms and Conditions</a></div>`;

  body.innerHTML = html;
  modal.classList.remove('hidden');

  if (preselectClassId) {
    const cls = (workshop.sessions || []).find(c => c.id === preselectClassId);
    if (cls && getClassAvailability(workshop, cls).bookable) selectClass(preselectClassId);
  }
}

function selectClass(classId) {
  selectedClassId = classId;
  document.querySelectorAll('.class-option').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.classId === classId);
  });
  const bookBtn = document.getElementById('workshop-book-btn');
  if (bookBtn) {
    bookBtn.disabled = false;
    bookBtn.textContent = 'Book';
  }
}

function closeWorkshopInfo() {
  document.getElementById('workshop-info-modal').classList.add('hidden');
}

// ─── ENROL FORM ────────────────────────────────────────────────────
function openEnrolForm(workshopId) {
  const workshop = workshopsData.find(w => w.id === workshopId);
  if (!workshop) return;
  const cls = (workshop.sessions || []).find(c => c.id === selectedClassId);
  if (!cls) {
    alert('Please choose a class date first.');
    return;
  }

  currentEnrolWorkshop = workshop;
  currentEnrolClass = cls;

  // Reset form
  document.getElementById('enrol-form').reset();
  document.getElementById('enrol-modal-title').textContent = `Enrol in: ${workshop.title}`;
  const investment = workshop.modalContent && workshop.modalContent.investment;
  document.getElementById('enrol-cost-label').innerHTML =
    `<strong>Class:</strong> ${escapeHtml(cls.label)}` +
    (workshop.modalContent && workshop.modalContent.time ? `<br><strong>Time:</strong> ${escapeHtml(workshop.modalContent.time)}` : '') +
    (investment ? `<br><strong>Investment:</strong> ${escapeHtml(investment)}` : '');

  // Show modal
  document.getElementById('enrol-modal').classList.remove('hidden');
  closeWorkshopInfo();
}

function closeEnrolForm() {
  document.getElementById('enrol-modal').classList.add('hidden');
  currentEnrolWorkshop = null;
  currentEnrolClass = null;
}

async function submitEnrolForm(e) {
  e.preventDefault();

  if (!currentEnrolWorkshop || !currentEnrolClass) return;

  const firstName = document.getElementById('enrol-first-name').value.trim();
  const lastName = document.getElementById('enrol-last-name').value.trim();
  const email = document.getElementById('enrol-email').value.trim();
  const phone = document.getElementById('enrol-phone').value.trim();

  if (!firstName || !lastName || !email || !phone) {
    alert('Please fill in all required fields.');
    return;
  }

  try {
    // Show loading state
    const submitBtn = document.querySelector('.btn-enrol-submit');
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing...';

    // Create booking and get Stripe checkout URL
    const response = await fetch('/.netlify/functions/create-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `${firstName} ${lastName}`,
        email: email,
        phone: phone,
        workshopId: currentEnrolWorkshop.id,
        classId: currentEnrolClass.id
      })
    });

    if (response.status === 409) {
      const data = await response.json().catch(() => ({}));
      alert(data.error || 'Sorry, this class is now full. Please choose another date.');
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
      const workshopId = currentEnrolWorkshop.id;
      closeEnrolForm();
      await loadAvailability();
      openWorkshopInfo(workshopId);
      return;
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Response not OK:', response.status, errorText);
      alert(`Error: ${response.status} - Please check the console for details.`);
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
      return;
    }

    const data = await response.json();

    if (data.success && data.checkoutUrl) {
      // Redirect to Stripe checkout
      window.location.href = data.checkoutUrl;
    } else {
      alert(data.error || 'Error creating booking. Please try again.');
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  } catch (error) {
    console.error('Error submitting enrollment:', error);
    alert('Error processing enrollment. Please try again. Check console for details.');
    const submitBtn = document.querySelector('.btn-enrol-submit');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Complete Enrollment & Pay';
  }
}

// ─── EMAIL MODAL ───────────────────────────────────────────────────
function openEmailModal() {
  // Placeholder for email functionality
  window.location.href = 'mailto:jules@julieannbrown.com.au';
}

// ─── TERMS MODAL ───────────────────────────────────────────────────
function openTermsModal(e) {
  e.preventDefault();
  
  const termsContent = `
    <h2>Terms and Conditions</h2>
    
    <h3>Privacy</h3>
    <p>The information collected for the booking of these workshops is intended only for administration purposes.</p>
    <p>By booking with me I assume you may be interested in similar events and therefore I may contact you regarding future opportunities.</p>
    <p>Photography may be taken during these events that may be used in future promotion.</p>
    <p>Please advise if you wish to opt-out of your image being reproduced.</p>
    <p>Participants must seek permission to take photographs during the workshops.</p>
    <p>Video recording is prohibited for the duration of the workshops.</p>
    
    <h3>Securing Your Place</h3>
    <p>Your place is secured in the selected class or workshop upon full payment.</p>
    <p>You will receive confirmation and further details via email within 24 hours after booking.</p>
    
    <h3>Cancellation Policy</h3>
    <p>My aim is to help you achieve your painting goals so please consider alternative dates prior to cancelling.</p>
    <p>Due to the small group size, advance preparation and purchasing of materials the following applies:</p>
    <ul>
      <li>More than seven days prior will receive a full refund less a $50 administration fee</li>
      <li>Within seven days if your position is filled you will receive a full refund less a $50 administration fee</li>
      <li>No refunds if cancelled within 48 hours of the event</li>
      <li>All funds will be fully refunded in the unlikely event Julie-Ann has to cancel</li>
    </ul>
    
    <h3>Workshop Location</h3>
    <p>Less than 10 minutes drive north-west of Margaret River township between Bussell Highway and Caves Road in the beautiful, forested Burnside community.</p>
    
    <h3>Workshop Environment</h3>
    <p>It is the Participants responsibility to wear workshop appropriate clothing where there is exposure to paints and liquids.</p>
    <ul>
      <li>Closed in shoes are essential</li>
      <li>An apron or old long-sleeved overshirt as a minimum protection for clothing</li>
      <li>Gloves are optional</li>
      <li>Water bottle</li>
      <li>Notepad and pencil</li>
      <li>Tea, coffee, rainwater and access to the biscuit tin provided</li>
      <li>Lunch must be brought with you. Food can be stored in the studio fridge and there is a microwave available for use</li>
    </ul>
    
    <h3>Gift Card Validation</h3>
    <p>Gift cards do not expire and are valid for two years at the purchase price however prices may increase thereafter.</p>
  `;

  // Create and show a modal with terms
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'terms-modal';
  modal.innerHTML = `
    <div class="modal-content terms-modal-content">
      <button class="modal-close" onclick="document.getElementById('terms-modal').remove()">&times;</button>
      <div class="terms-body">${termsContent}</div>
    </div>
  `;
  
  document.body.appendChild(modal);
}

// ─── GIFT CARD FORM ────────────────────────────────────────────────
function openGiftCardForm() {
  // Reset form
  document.getElementById('giftcard-form').reset();
  document.getElementById('giftcard-class-info').style.display = 'none';
  currentGiftCardWorkshop = null;

  // Populate class dropdown with all bookable classes (exclude gift card and create your own)
  const classSelect = document.getElementById('giftcard-class');
  classSelect.innerHTML = '<option value="">Choose a class...</option>';

  workshopsData.forEach(workshop => {
    // Skip gift card itself and "Create Your Own" (no specific dates)
    if (Array.isArray(workshop.sessions) && workshop.sessions.length > 0) {
      const option = document.createElement('option');
      option.value = workshop.id;
      option.textContent = workshop.title;
      classSelect.appendChild(option);
    }
  });

  // Show modal
  document.getElementById('giftcard-modal').classList.remove('hidden');
}

function closeGiftCardForm() {
  document.getElementById('giftcard-modal').classList.add('hidden');
  currentGiftCardWorkshop = null;
}

document.addEventListener('DOMContentLoaded', () => {
  // Add event listener for class selection in gift card form
  const classSelect = document.getElementById('giftcard-class');
  if (classSelect) {
    classSelect.addEventListener('change', (e) => {
      const workshopId = e.target.value;
      const infoDiv = document.getElementById('giftcard-class-info');

      if (workshopId) {
        const workshop = workshopsData.find(w => w.id === workshopId);
        if (workshop && workshop.modalContent) {
          currentGiftCardWorkshop = workshop;
          const content = workshop.modalContent;
          
          let infoHtml = `<strong>${content.title}</strong>`;
          if (content.dates) {
            infoHtml += `<br>Dates: ${content.dates.split('\n').join(' ')}`;
          }
          if (content.time) {
            infoHtml += `<br>Time: ${content.time}`;
          }
          if (content.investment) {
            infoHtml += `<br>Investment: ${content.investment}`;
          }
          
          infoDiv.innerHTML = infoHtml;
          infoDiv.style.display = 'block';
        }
      } else {
        infoDiv.style.display = 'none';
        currentGiftCardWorkshop = null;
      }
    });
  }
}, { once: true });

async function submitGiftCardForm(e) {
  e.preventDefault();

  if (!currentGiftCardWorkshop) {
    alert('Please select a class.');
    return;
  }

  const holderFirstName = document.getElementById('giftcard-holder-first-name').value.trim();
  const holderLastName = document.getElementById('giftcard-holder-last-name').value.trim();
  const holderEmail = document.getElementById('giftcard-holder-email').value.trim();
  const holderPhone = document.getElementById('giftcard-holder-phone').value.trim();

  const recipientFirstName = document.getElementById('giftcard-recipient-first-name').value.trim();
  const recipientLastName = document.getElementById('giftcard-recipient-last-name').value.trim();
  const recipientEmail = document.getElementById('giftcard-recipient-email').value.trim();

  if (!holderFirstName || !holderLastName || !holderEmail || !holderPhone) {
    alert('Please fill in all booking holder details.');
    return;
  }

  if (!recipientFirstName || !recipientLastName) {
    alert('Please fill in recipient name.');
    return;
  }

  // Create gift card purchase object
  const giftCardPurchase = {
    id: 'gc' + Date.now(),
    workshopId: currentGiftCardWorkshop.id,
    workshopTitle: currentGiftCardWorkshop.title,
    bookingHolder: {
      firstName: holderFirstName,
      lastName: holderLastName,
      email: holderEmail,
      phone: holderPhone
    },
    recipient: {
      firstName: recipientFirstName,
      lastName: recipientLastName,
      email: recipientEmail
    },
    timestamp: new Date().toISOString(),
    status: 'pending'
  };

  // Store in localStorage
  let giftCards = JSON.parse(localStorage.getItem('giftCardPurchases') || '[]');
  giftCards.push(giftCardPurchase);
  localStorage.setItem('giftCardPurchases', JSON.stringify(giftCards));

  alert(`Thank you for the gift! We will email a gift certificate to ${holderEmail} for ${recipientFirstName} ${recipientLastName}.`);
  closeGiftCardForm();
  renderWorkshops();
}

// ─── UTILITIES ─────────────────────────────────────────────────────
function formatDate(dateString) {
  const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  return new Date(dateString).toLocaleDateString('en-AU', options);
}

// ─── INIT ON PAGE LOAD ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', initWorkshops);

// Close modal on outside click
document.addEventListener('click', (e) => {
  const infoModal = document.getElementById('workshop-info-modal');
  const enrolModal = document.getElementById('enrol-modal');
  const giftCardModal = document.getElementById('giftcard-modal');
  
  if (e.target === infoModal) {
    closeWorkshopInfo();
  }
  if (e.target === enrolModal) {
    closeEnrolForm();
  }
  if (e.target === giftCardModal) {
    closeGiftCardForm();
  }
});
