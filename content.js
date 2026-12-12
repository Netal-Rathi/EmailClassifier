/**
 * Inbox Triage — content.js
 * Injected into https://mail.google.com/* to read and navigate Gmail's DOM.
 * No email data is sent anywhere external — it only goes to the background service worker
 * running in the same browser extension context.
 */

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'SCRAPE_EMAILS') {
    // Gmail may not be fully loaded yet — retry if rows are empty
    let emails = scrapeInbox();
    if (emails.length === 0) {
      setTimeout(() => {
        emails = scrapeInbox();
        sendResponse({ emails });
      }, 1500);
    } else {
      sendResponse({ emails });
    }
    return true; // keep the message channel open for async sendResponse
  }

  if (msg.type === 'OPEN_EMAIL') {
    openThread(msg.threadId);
    sendResponse({ ok: true });
    return true;
  }
});

/**
 * Reads Gmail's thread list rows and extracts email metadata.
 * Uses stable Gmail CSS classes (.zA for rows, .zF for sender, etc.)
 * All data is text-only — no email body content is read.
 */
function scrapeInbox() {
  const rows = document.querySelectorAll('tr.zA');
  const emails = [];

  rows.forEach((row, idx) => {
    if (idx >= 60) return; // cap at 60 most recent

    const threadId = row.getAttribute('data-legacy-thread-id') || generateFallbackId(row);

    // ── Sender ───────────────────────────────────────────────────────────────
    const senderEl = row.querySelector('span.zF');
    const senderName = senderEl
      ? (senderEl.getAttribute('name') || senderEl.textContent || '').trim()
      : '';
    const senderEmail = senderEl
      ? (senderEl.getAttribute('email') || '').trim().toLowerCase()
      : '';

    // ── Subject ──────────────────────────────────────────────────────────────
    // .bog holds the bold subject span; fall back to .y6
    const subjectEl = row.querySelector('span.bog') || row.querySelector('.y6 span');
    const subject = subjectEl ? subjectEl.textContent.trim() : '';

    // ── Snippet ──────────────────────────────────────────────────────────────
    const snippetEl = row.querySelector('.y2');
    const snippet = snippetEl ? snippetEl.textContent.trim() : '';

    // ── Date ─────────────────────────────────────────────────────────────────
    // Gmail shows relative date (.xW) or full timestamp (.xY span[title])
    const dateEl = row.querySelector('.xW > span') || row.querySelector('.xY > span');
    const date = dateEl
      ? (dateEl.getAttribute('title') || dateEl.textContent || '').trim()
      : '';

    // ── Unread flag ───────────────────────────────────────────────────────────
    const isUnread = row.classList.contains('zE');

    if (senderName || subject) {
      emails.push({ threadId, senderName, senderEmail, subject, snippet, date, isUnread });
    }
  });

  return emails;
}

/**
 * Navigate Gmail to a specific thread using the URL hash.
 * Gmail listens to hash changes and loads the thread without a full page reload.
 */
function openThread(threadId) {
  if (!threadId) return;
  // Try the standard hash navigation first
  window.location.hash = `inbox/${threadId}`;
}

function generateFallbackId(row) {
  // If Gmail doesn't expose a thread ID attribute, create a stable key from position
  return `fallback-${row.rowIndex}`;
}
