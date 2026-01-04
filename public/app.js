// Encryption utilities
const ALLOWED_TTLS = [3600, 86400, 604800];
const MAX_SECRET_SIZE = 32768; // 32 KB

/**
 * Base64URL encode
 */
function base64UrlEncode(bytes) {
  const base64 = btoa(String.fromCharCode(...bytes));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/**
 * Base64URL decode
 */
function base64UrlDecode(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padding = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padding);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

/**
 * Generate encryption key (32 random bytes)
 */
async function generateKey() {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  return {
    keyBytes,
    keyBase64Url: base64UrlEncode(keyBytes)
  };
}

/**
 * Encrypt plaintext using AES-256-GCM
 * Returns base64url(version || iv || ciphertext+tag)
 */
async function encrypt(plaintext, keyBytes) {
  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(plaintext);

  // Import key
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  // Generate IV
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // Encrypt
  const ciphertextWithTag = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    plaintextBytes
  );

  // Build payload: version(1 byte) || iv(12 bytes) || ciphertext+tag
  const version = new Uint8Array([1]);
  const payload = new Uint8Array(1 + 12 + ciphertextWithTag.byteLength);
  payload.set(version, 0);
  payload.set(iv, 1);
  payload.set(new Uint8Array(ciphertextWithTag), 13);

  return base64UrlEncode(payload);
}

/**
 * Decrypt ciphertext using AES-256-GCM
 */
async function decrypt(ciphertextBase64Url, keyBytes) {
  const payload = base64UrlDecode(ciphertextBase64Url);

  // Parse payload
  const version = payload[0];
  if (version !== 1) {
    throw new Error('Unsupported ciphertext version');
  }

  const iv = payload.slice(1, 13);
  const ciphertextWithTag = payload.slice(13);

  // Import key
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  // Decrypt
  const plaintextBytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    ciphertextWithTag
  );

  const decoder = new TextDecoder();
  return decoder.decode(plaintextBytes);
}

// UI Elements
const landingView = document.getElementById('landing-view');
const revealView = document.getElementById('reveal-view');
const createForm = document.getElementById('create-form');
const secretInput = document.getElementById('secret-input');
const ttlSelect = document.getElementById('ttl-select');
const charCount = document.getElementById('char-count');
const createError = document.getElementById('create-error');
const resultBox = document.getElementById('result-box');
const secretLink = document.getElementById('secret-link');
const copyLinkBtn = document.getElementById('copy-link-btn');

// Reveal view states
const loadingState = document.getElementById('loading-state');
const notFoundState = document.getElementById('not-found-state');
const successState = document.getElementById('success-state');
const secretText = document.getElementById('secret-text');
const copySecretBtn = document.getElementById('copy-secret-btn');

/**
 * Router - handle hash changes
 */
function router() {
  const hash = window.location.hash;

  if (hash.startsWith('#/s/')) {
    // Reveal route - add noindex meta tag
    updateMetaRobots('noindex, nofollow');
    
    const parts = hash.substring(4).split('/');
    if (parts.length === 2) {
      const [token, key] = parts;
      // Validate both token and key are present and not empty
      if (token && token.trim() !== '' && key && key.trim() !== '') {
        showRevealView(token, key);
        return;
      }
    }
    // Malformed URL - show 404
    showMalformedUrl();
    return;
  }

  // If hash exists but doesn't match any route, show 404
  if (hash) {
    window.location.href = '/';
    return;
  }

  // Default: show landing - ensure indexable
  updateMetaRobots('index, follow');
  showLandingView();
}

/**
 * Update meta robots tag dynamically
 */
function updateMetaRobots(content) {
  let metaRobots = document.querySelector('meta[name="robots"]');
  if (!metaRobots) {
    metaRobots = document.createElement('meta');
    metaRobots.name = 'robots';
    document.head.appendChild(metaRobots);
  }
  metaRobots.content = content;
}

/**
 * Show landing view
 */
function showLandingView() {
  landingView.classList.remove('hidden');
  revealView.classList.add('hidden');
  resultBox.classList.add('hidden');
  createError.classList.add('hidden');
  secretInput.value = '';
}

/**
 * Show malformed URL (404)
 */
function showMalformedUrl() {
  landingView.classList.add('hidden');
  revealView.classList.remove('hidden');
  showNotFound();
}

/**
 * Show reveal view and fetch secret
 */
async function showRevealView(token, keyBase64Url) {
  landingView.classList.add('hidden');
  revealView.classList.remove('hidden');

  // Show loading state
  loadingState.classList.remove('hidden');
  notFoundState.classList.add('hidden');
  successState.classList.add('hidden');

  try {
    // Fetch secret from API
    const response = await fetch(`/api/secrets/${token}`);

    if (!response.ok) {
      // Not found or error
      showNotFound();
      return;
    }

    const data = await response.json();

    // Decrypt
    const keyBytes = base64UrlDecode(keyBase64Url);
    const plaintext = await decrypt(data.ciphertext, keyBytes);

    // Show success state
    loadingState.classList.add('hidden');
    successState.classList.remove('hidden');
    secretText.textContent = plaintext;
  } catch (err) {
    console.error('Reveal error:', err);
    showNotFound();
  }
}

/**
 * Show not found state
 */
function showNotFound() {
  loadingState.classList.add('hidden');
  notFoundState.classList.remove('hidden');
  successState.classList.add('hidden');
}

/**
 * Handle create form submission
 */
createForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const plaintext = secretInput.value;
  const ttlSeconds = parseInt(ttlSelect.value, 10);

  // Clear previous state
  createError.classList.add('hidden');
  resultBox.classList.add('hidden');

  // Validate
  if (!plaintext || plaintext.length === 0) {
    createError.textContent = 'Secret cannot be empty';
    createError.classList.remove('hidden');
    return;
  }

  const plaintextBytes = new TextEncoder().encode(plaintext);
  if (plaintextBytes.length > MAX_SECRET_SIZE) {
    createError.textContent = 'Secret is too large (max 32 KB)';
    createError.classList.remove('hidden');
    return;
  }

  if (!ALLOWED_TTLS.includes(ttlSeconds)) {
    createError.textContent = 'Invalid expiration time';
    createError.classList.remove('hidden');
    return;
  }

  try {
    // Generate key and encrypt
    const { keyBytes, keyBase64Url } = await generateKey();
    const ciphertext = await encrypt(plaintext, keyBytes);

    // Send to server
    const response = await fetch('/api/secrets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ciphertext, ttlSeconds })
    });

    if (!response.ok) {
      const errorData = await response.json();
      createError.textContent = errorData.error || 'Failed to create secret';
      createError.classList.remove('hidden');
      return;
    }

    const data = await response.json();

    // Build secret link
    const link = `${window.location.origin}/#/s/${data.token}/${keyBase64Url}`;
    secretLink.value = link;
    resultBox.classList.remove('hidden');

    // Scroll to result box
    resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    // Clear input
    secretInput.value = '';
    updateCharCount();
  } catch (err) {
    console.error('Create error:', err);
    createError.textContent = 'An error occurred. Please try again.';
    createError.classList.remove('hidden');
  }
});

/**
 * Update character count
 */
function updateCharCount() {
  const length = new TextEncoder().encode(secretInput.value).length;
  charCount.textContent = length;
}

secretInput.addEventListener('input', updateCharCount);

/**
 * Copy link button
 */
copyLinkBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(secretLink.value);
    copyLinkBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyLinkBtn.textContent = 'Copy';
    }, 2000);
  } catch (err) {
    console.error('Copy failed:', err);
  }
});

/**
 * Copy secret button
 */
copySecretBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(secretText.textContent);
    copySecretBtn.textContent = 'Copied!';
    setTimeout(() => {
      copySecretBtn.textContent = 'Copy Secret';
    }, 2000);
  } catch (err) {
    console.error('Copy failed:', err);
  }
});

// Initialize
window.addEventListener('hashchange', router);
window.addEventListener('load', router);
