/**
 * Inbox Triage — background.js (Service Worker)
 *
 * Handles all inter-component communication and contains the full
 * local classification engine. No network requests are made.
 *
 * Messages handled:
 *  GET_EMAILS   → scrape Gmail DOM + classify → return to popup
 *  FEEDBACK     → update learned patterns in chrome.storage.local
 *  GET_PATTERNS → return current learned patterns (for debugging)
 */

// ─── Default learned patterns ────────────────────────────────────────────────
const DEFAULT_PATTERNS = {
  trustedSenders: [],     // e.g. ["jane@acmecorp.com"]
  ignoredSenders: [],     // e.g. ["alerts@indeed.com"]
  importantKeywords: [],  // e.g. ["interview", "offer"]
  noiseKeywords: [],      // e.g. ["job alert", "newsletter"]
  feedbackLog: []         // history of manual overrides
};

// ─── Classification signals ───────────────────────────────────────────────────
const IMPORTANT_SIGNALS = [
  {
    patterns: ['interview', 'onsite', 'on-site', 'virtual interview',
               'video call', 'phone screen', 'technical round', 'hiring round',
               'in-person', 'panel interview', 'meet the team'],
    score: 45,
    label: '🗓 Interview Invite'
  },
  {
    patterns: ['offer letter', 'job offer', 'offer of employment',
               'we are pleased to offer', 'compensation package', 'formal offer',
               'signing bonus', 'start date'],
    score: 50,
    label: '🎉 Offer Letter'
  },
  {
    patterns: ['otp', 'verification code', 'one-time password', 'your code is',
               'security code', 'login code', 'authentication code',
               'two-factor', '2fa', 'confirm your', 'confirm your email'],
    score: 40,
    label: '🔐 OTP / Verification'
  },
  {
    patterns: ['we reviewed your application', 'application status update',
               'update on your application', 'we received your application',
               'next steps', 'moving forward with your application',
               'shortlisted', 'selected for', 'unfortunately', 'not moving forward',
               'rejection', 'regret to inform', 'thank you for applying'],
    score: 30,
    label: '📋 Application Update'
  },
  {
    patterns: ['action required', 'response needed', 'please reply',
               'your immediate attention', 'deadline', 'expires today',
               'expiring soon', 'time sensitive', 'urgent'],
    score: 38,
    label: '⚡ Action Required'
  },
  {
    patterns: ['re: ', 'fwd: '],
    score: 18,
    label: '💬 Recruiter Reply'
  },
  {
    patterns: ['background check', 'reference check', 'document verification',
               'onboarding', 'joining date', 'appointment letter', 'salary discussion'],
    score: 35,
    label: '📄 Hiring Process'
  }
];

const NOISE_SIGNALS = [
  {
    patterns: ['job alert', 'jobs matching', 'jobs you may like', 'new jobs for you',
               'recommended jobs', 'similar jobs', 'top jobs', 'jobs near you',
               'daily job picks', 'weekly job digest'],
    score: -35
  },
  {
    patterns: ['unsubscribe', 'newsletter', 'digest', 'weekly update',
               'monthly roundup', 'roundup', 'curated for you'],
    score: -25
  },
  {
    patterns: ['promotion', 'sale ends', 'discount', '% off', 'special deal',
               'offer expires', 'limited time', 'exclusive offer', 'flash sale',
               'coupon', 'promo code'],
    score: -32
  },
  {
    patterns: ['noreply', 'no-reply', 'donotreply', 'do-not-reply',
               'do not reply', 'notifications@', 'alerts@'],
    score: -12
  },
  {
    patterns: ['your glassdoor alert', 'linkedin job', 'indeed apply',
               'monster alert', 'naukri', 'ziprecruiter', 'careerbuilder'],
    score: -20
  },
  {
    patterns: ['invoice', 'receipt', 'purchase confirmation', 'order confirmed',
               'your order has shipped', 'tracking number', 'delivery update'],
    score: -18
  }
];

// ─── Classifier ───────────────────────────────────────────────────────────────
function classifyEmail(email, patterns) {
  const textLower = (email.subject + ' ' + email.snippet).toLowerCase();
  const senderLower = ((email.senderName || '') + ' ' + (email.senderEmail || '')).toLowerCase();
  const subjectLower = (email.subject || '').toLowerCase();

  let score = 0;
  let primaryLabel = '';

  // ── Learned sender signals (highest priority) ─────────────────────────────
  const isTrusted = patterns.trustedSenders.some(s =>
    s && (email.senderEmail.includes(s.toLowerCase()) ||
          email.senderName.toLowerCase().includes(s.toLowerCase()))
  );
  const isIgnored = patterns.ignoredSenders.some(s =>
    s && (email.senderEmail.includes(s.toLowerCase()) ||
          email.senderName.toLowerCase().includes(s.toLowerCase()))
  );

  if (isTrusted) { score += 55; primaryLabel = '⭐ Trusted Sender'; }
  if (isIgnored) { score -= 55; }

  // ── Learned keyword signals ───────────────────────────────────────────────
  patterns.importantKeywords.forEach(k => {
    if (k && textLower.includes(k.toLowerCase())) score += 30;
  });
  patterns.noiseKeywords.forEach(k => {
    if (k && textLower.includes(k.toLowerCase())) score -= 30;
  });

  // ── Base signals ──────────────────────────────────────────────────────────
  for (const sig of IMPORTANT_SIGNALS) {
    if (sig.patterns.some(p => textLower.includes(p) || subjectLower.startsWith(p))) {
      score += sig.score;
      if (!primaryLabel) primaryLabel = sig.label;
    }
  }

  for (const sig of NOISE_SIGNALS) {
    if (sig.patterns.some(p => textLower.includes(p) || senderLower.includes(p))) {
      score += sig.score; // score is negative
    }
  }

  // ── Unread bonus (slight bump) ────────────────────────────────────────────
  if (email.isUnread) score += 5;

  const isImportant = score >= 25;

  // Assign a clean label for display
  if (!primaryLabel) {
    primaryLabel = isImportant ? '💬 Recruiter / Company' : '📣 General Noise';
  }

  return {
    ...email,
    score,
    isImportant,
    label: primaryLabel
  };
}

// ─── Storage helpers ──────────────────────────────────────────────────────────
async function getPatterns() {
  return new Promise(resolve => {
    chrome.storage.local.get('patterns', ({ patterns }) => {
      resolve(patterns || DEFAULT_PATTERNS);
    });
  });
}

async function savePatterns(patterns) {
  return new Promise(resolve => {
    chrome.storage.local.set({ patterns }, resolve);
  });
}

// ─── Message handler ──────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

  // ── GET_EMAILS: scrape Gmail → classify → return ──────────────────────────
  if (msg.type === 'GET_EMAILS') {
    (async () => {
      try {
        // Find active Gmail tab
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.url || !tab.url.includes('mail.google.com')) {
          sendResponse({ error: 'Please open Gmail first.' });
          return;
        }

        // Ask content.js to scrape the inbox
        const response = await new Promise((resolve, reject) => {
          chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_EMAILS' }, resp => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(resp);
            }
          });
        });

        if (!response || !response.emails) {
          sendResponse({ error: 'Could not read Gmail inbox. Make sure Gmail is fully loaded.' });
          return;
        }

        // Classify each email with local engine
        const patterns = await getPatterns();
        const classified = response.emails.map(e => classifyEmail(e, patterns));

        // Sort: important first, then by score desc
        classified.sort((a, b) => {
          if (a.isImportant !== b.isImportant) return a.isImportant ? -1 : 1;
          return b.score - a.score;
        });

        sendResponse({ emails: classified, count: classified.length });

      } catch (err) {
        sendResponse({ error: err.message || 'An unexpected error occurred.' });
      }
    })();
    return true; // async sendResponse
  }

  // ── FEEDBACK: user manually marks email as important/noise ───────────────
  if (msg.type === 'FEEDBACK') {
    (async () => {
      const patterns = await getPatterns();
      const { isImportant, senderEmail, senderName, subject } = msg;

      if (isImportant) {
        // Trust this sender
        if (senderEmail && !patterns.trustedSenders.includes(senderEmail)) {
          patterns.trustedSenders.push(senderEmail);
        }
        // Remove from ignored if present
        patterns.ignoredSenders = patterns.ignoredSenders.filter(s => s !== senderEmail);

        // Extract meaningful subject keywords (words 4+ chars, not common stopwords)
        const STOPWORDS = new Set(['your', 'from', 'with', 'this', 'that', 'have', 'just', 'been', 'will', 'about']);
        const keywords = (subject || '').toLowerCase()
          .split(/\W+/)
          .filter(w => w.length >= 4 && !STOPWORDS.has(w))
          .slice(0, 3);
        keywords.forEach(k => {
          if (!patterns.importantKeywords.includes(k)) {
            patterns.importantKeywords.push(k);
          }
        });

      } else {
        // Ignore this sender
        if (senderEmail && !patterns.ignoredSenders.includes(senderEmail)) {
          patterns.ignoredSenders.push(senderEmail);
        }
        // Remove from trusted if present
        patterns.trustedSenders = patterns.trustedSenders.filter(s => s !== senderEmail);

        // Extract noise keywords
        const keywords = (subject || '').toLowerCase()
          .split(/\W+/)
          .filter(w => w.length >= 4)
          .slice(0, 3);
        keywords.forEach(k => {
          if (!patterns.noiseKeywords.includes(k)) {
            patterns.noiseKeywords.push(k);
          }
        });
      }

      // Keep log for transparency
      patterns.feedbackLog.push({
        ts: Date.now(),
        isImportant,
        senderEmail,
        senderName,
        subject: (subject || '').slice(0, 80)
      });
      // Trim log to last 200 entries
      if (patterns.feedbackLog.length > 200) {
        patterns.feedbackLog = patterns.feedbackLog.slice(-200);
      }

      await savePatterns(patterns);
      sendResponse({ ok: true });
    })();
    return true;
  }

  // ── GET_PATTERNS: return learned patterns (for debugging) ─────────────────
  if (msg.type === 'GET_PATTERNS') {
    getPatterns().then(p => sendResponse({ patterns: p }));
    return true;
  }

  // ── RESET_PATTERNS: clear all learned data ────────────────────────────────
  if (msg.type === 'RESET_PATTERNS') {
    savePatterns({ ...DEFAULT_PATTERNS }).then(() => sendResponse({ ok: true }));
    return true;
  }
});
