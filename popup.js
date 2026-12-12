/**
 * Inbox Triage — popup.js
 * Handles all popup UI logic: scanning, rendering, toggle, feedback, click-to-open.
 */

// ─── State ─────────────────────────────────────────────────────────────────
let allEmails = [];      // full classified list from last scan
let showAllMode = false;  // false = Important Only, true = All Emails

// ─── DOM refs ──────────────────────────────────────────────────────────────
const scanBtn       = document.getElementById('scanBtn');
const scanIcon      = document.getElementById('scanIcon');
const viewToggle    = document.getElementById('viewToggle');
const emailList     = document.getElementById('emailList');
const emptyState    = document.getElementById('emptyState');
const statusBar     = document.getElementById('statusBar');
const statusText    = document.getElementById('statusText');
const countBadge    = document.getElementById('countBadge');
const learnedCount  = document.getElementById('learnedCount');
const resetBtn      = document.getElementById('resetBtn');
const toggleLeft    = document.getElementById('toggleLabelLeft');
const toggleRight   = document.getElementById('toggleLabelRight');

// ─── Init ──────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Restore last scan from sessionStorage so toggle works without re-scan
  const cached = sessionStorage.getItem('lastScan');
  if (cached) {
    try {
      allEmails = JSON.parse(cached);
      renderEmailList();
    } catch { /* ignore */ }
  }

  // Load and display learned pattern count
  refreshLearnedCount();

  // Auto-scan on open for a fresh experience
  scan();
});

// ─── Scan ──────────────────────────────────────────────────────────────────
scanBtn.addEventListener('click', scan);

function scan() {
  setScanningState(true);
  chrome.runtime.sendMessage({ type: 'GET_EMAILS' }, response => {
    setScanningState(false);

    if (chrome.runtime.lastError || !response) {
      setStatus('error', 'Extension error. Try reloading Gmail.');
      return;
    }

    if (response.error) {
      setStatus('error', response.error);
      return;
    }

    allEmails = response.emails || [];
    sessionStorage.setItem('lastScan', JSON.stringify(allEmails));

    const importantCount = allEmails.filter(e => e.isImportant).length;
    setStatus('done', `Found ${allEmails.length} emails · ${importantCount} need your attention`);
    showCount(importantCount);
    renderEmailList();
    refreshLearnedCount();
  });
}

function setScanningState(scanning) {
  scanBtn.disabled = scanning;
  if (scanning) {
    scanBtn.classList.add('scanning');
    scanBtn.textContent = '';
    scanBtn.appendChild(scanIcon);
    scanBtn.append(' Scanning…');
    setStatus('scanning', 'Reading Gmail inbox…');
  } else {
    scanBtn.classList.remove('scanning');
    scanBtn.textContent = '';
    scanBtn.appendChild(scanIcon);
    scanBtn.append(' Scan');
  }
}

function setStatus(type, text) {
  statusBar.className = `status-bar status-${type}`;
  statusText.textContent = text;
}

function showCount(n) {
  if (n > 0) {
    countBadge.textContent = `${n} important`;
    countBadge.classList.remove('hidden');
  } else {
    countBadge.classList.add('hidden');
  }
}

// ─── Toggle ─────────────────────────────────────────────────────────────────
viewToggle.addEventListener('change', () => {
  showAllMode = viewToggle.checked;

  // Update label highlight
  if (showAllMode) {
    toggleLeft.style.color  = 'var(--text-muted)';
    toggleRight.style.color = 'var(--accent)';
  } else {
    toggleLeft.style.color  = 'var(--accent)';
    toggleRight.style.color = 'var(--text-muted)';
  }

  renderEmailList();
});

// ─── Render ──────────────────────────────────────────────────────────────────
function renderEmailList() {
  const filtered = showAllMode
    ? allEmails
    : allEmails.filter(e => e.isImportant);

  // Clear existing cards (keep emptyState template)
  emailList.innerHTML = '';

  if (filtered.length === 0) {
    const es = emptyState.cloneNode(true);
    es.style.display = 'flex';
    if (allEmails.length > 0 && !showAllMode) {
      es.querySelector('p').textContent = 'No important emails found.';
      es.querySelector('.empty-hint').innerHTML = 'Toggle to <strong>All Emails</strong> to see everything.';
    }
    emailList.appendChild(es);
    return;
  }

  // Render cards with staggered animation
  filtered.forEach((email, idx) => {
    const card = buildCard(email);
    card.style.animationDelay = `${idx * 25}ms`;
    emailList.appendChild(card);
  });
}

// ─── Card builder ─────────────────────────────────────────────────────────────
function buildCard(email) {
  const card = document.createElement('div');
  card.className = `email-card ${email.isImportant ? 'important' : 'noise'} ${email.isUnread ? 'unread' : ''}`;
  card.dataset.threadId = email.threadId;

  // Avatar colour from sender initial
  const initial = (email.senderName || email.senderEmail || '?')[0].toUpperCase();
  const avatarColor = stringToColor(email.senderEmail || email.senderName || '');

  // Label CSS class
  const labelClass = getLabelClass(email.label);

  card.innerHTML = `
    <div class="card-top">
      <div class="card-avatar" style="background:${avatarColor}20; color:${avatarColor}; border: 1px solid ${avatarColor}40;">${initial}</div>
      <div class="card-meta">
        <div class="card-header-row">
          <span class="card-sender">${escHtml(email.senderName || email.senderEmail || 'Unknown')}</span>
          <span class="card-date">${escHtml(email.date || '')}</span>
        </div>
        <div class="card-subject">${escHtml(email.subject || '(no subject)')}</div>
        <div class="card-snippet">${escHtml(email.snippet || '')}</div>
      </div>
    </div>
    <div class="card-bottom">
      <span class="card-label ${labelClass}">${escHtml(email.label || '')}</span>
      <div class="card-actions">
        ${email.isImportant
          ? `<button class="feedback-btn btn-not-important" data-thread="${escHtml(email.threadId)}" title="Mark as not important">✕ Not Important</button>`
          : `<button class="feedback-btn btn-mark-important" data-thread="${escHtml(email.threadId)}" title="Mark as important">✓ Important</button>`
        }
      </div>
    </div>
  `;

  // ── Click card body → open email in Gmail ──────────────────────────────
  card.addEventListener('click', e => {
    // Don't open if clicking a feedback button
    if (e.target.closest('.feedback-btn')) return;
    openEmail(email.threadId);
  });

  // ── Feedback buttons ────────────────────────────────────────────────────
  const feedbackBtn = card.querySelector('.feedback-btn');
  if (feedbackBtn) {
    feedbackBtn.addEventListener('click', e => {
      e.stopPropagation();
      const markImportant = feedbackBtn.classList.contains('btn-mark-important');
      submitFeedback(email, markImportant, feedbackBtn, card);
    });
  }

  return card;
}

// ─── Feedback ─────────────────────────────────────────────────────────────────
function submitFeedback(email, isImportant, btn, card) {
  btn.disabled = true;
  btn.textContent = '…';

  chrome.runtime.sendMessage({
    type: 'FEEDBACK',
    isImportant,
    senderEmail: email.senderEmail,
    senderName: email.senderName,
    subject: email.subject
  }, response => {
    if (response && response.ok) {
      // Update local state so toggle re-render reflects change
      const idx = allEmails.findIndex(e => e.threadId === email.threadId);
      if (idx !== -1) {
        allEmails[idx].isImportant = isImportant;
        allEmails[idx].label = isImportant ? '⭐ Marked Important' : '🚫 Marked as Noise';
        sessionStorage.setItem('lastScan', JSON.stringify(allEmails));
      }

      // Animate card out, then re-render
      card.style.transition = 'opacity 0.25s, transform 0.25s';
      card.style.opacity = '0';
      card.style.transform = 'translateX(8px)';
      setTimeout(() => {
        renderEmailList();
        refreshLearnedCount();
        showToast(isImportant ? '✓ Marked as Important — will remember!' : '✕ Got it — won\'t flag this sender again.');
      }, 250);
    } else {
      btn.disabled = false;
      btn.textContent = 'Retry';
    }
  });
}

// ─── Open email ───────────────────────────────────────────────────────────────
function openEmail(threadId) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, { type: 'OPEN_EMAIL', threadId });
    // Close popup so Gmail is immediately visible
    window.close();
  });
}

// ─── Reset ────────────────────────────────────────────────────────────────────
resetBtn.addEventListener('click', () => {
  if (!confirm('Reset all learned patterns? This cannot be undone.')) return;
  chrome.runtime.sendMessage({ type: 'RESET_PATTERNS' }, () => {
    allEmails = [];
    sessionStorage.removeItem('lastScan');
    renderEmailList();
    refreshLearnedCount();
    setStatus('idle', 'Patterns reset. Click Scan to start fresh.');
    countBadge.classList.add('hidden');
    showToast('All learned patterns cleared.');
  });
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
function refreshLearnedCount() {
  chrome.runtime.sendMessage({ type: 'GET_PATTERNS' }, response => {
    if (!response || !response.patterns) return;
    const p = response.patterns;
    const total = p.trustedSenders.length + p.ignoredSenders.length +
                  p.importantKeywords.length + p.noiseKeywords.length;
    learnedCount.textContent = `${total} pattern${total !== 1 ? 's' : ''} learned`;
  });
}

function getLabelClass(label) {
  if (!label) return 'label-noise';
  const l = label.toLowerCase();
  if (l.includes('otp') || l.includes('verif') || l.includes('code'))  return 'label-otp';
  if (l.includes('offer'))                                               return 'label-offer';
  if (l.includes('action') || l.includes('urgent') || l.includes('deadline')) return 'label-action';
  if (l.includes('noise') || l.includes('marked as noise'))             return 'label-noise';
  return 'label-important';
}

/**
 * Deterministic pastel colour from a string (for sender avatars).
 * Returns a CSS hex colour.
 */
function stringToColor(str) {
  if (!str) return '#64748b';
  let hash = 0;
  for (const ch of str) hash = ch.charCodeAt(0) + ((hash << 5) - hash);
  const PALETTE = [
    '#14b8a6', '#3b82f6', '#8b5cf6', '#f59e0b',
    '#10b981', '#ec4899', '#06b6d4', '#f97316'
  ];
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer;
function showToast(msg) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  clearTimeout(toastTimer);
  toast.classList.remove('show');
  void toast.offsetWidth; // reflow to restart animation
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}
