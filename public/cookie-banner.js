/**
 * Simple Cookie Banner
 * Only show if cookies are actually used
 * No dark patterns - single "OK" button
 */

(function() {
  'use strict';

  // Configuration: Set to true if you use cookies
  const USE_COOKIES = true;

  // Don't show banner if cookies aren't used
  if (!USE_COOKIES) {
    return;
  }

  // Check if user has already accepted
  const STORAGE_KEY = 'cookie_consent';
  if (localStorage.getItem(STORAGE_KEY) === 'accepted') {
    return;
  }

  // Create banner
  const banner = document.createElement('div');
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', 'Cookie consent');
  banner.className = 'cookie-banner';
  banner.innerHTML = `
    <div class="cookie-banner-content">
      <p>We use cookies to improve your experience. By continuing to use this site, you accept our use of cookies.</p>
      <button id="cookie-accept" class="cookie-btn">OK</button>
    </div>
  `;

  // Add styles
  const style = document.createElement('style');
  style.textContent = `
    .cookie-banner {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      background: var(--surface-elevated, #252525);
      border-top: 1px solid var(--border, #333);
      padding: 1rem;
      z-index: 9999;
      box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.3);
    }
    .cookie-banner-content {
      max-width: 900px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .cookie-banner p {
      margin: 0;
      color: var(--text, #e0e0e0);
      font-size: 0.9rem;
    }
    .cookie-btn {
      background: var(--accent, #00b4d8);
      color: #fff;
      border: none;
      padding: 0.5rem 1.5rem;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.9rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .cookie-btn:hover {
      background: var(--accent-hover, #0096c7);
    }
    @media (max-width: 640px) {
      .cookie-banner-content {
        flex-direction: column;
        text-align: center;
      }
      .cookie-btn {
        width: 100%;
      }
    }
  `;

  // Add to page
  document.head.appendChild(style);
  document.body.appendChild(banner);

  // Handle acceptance
  document.getElementById('cookie-accept').addEventListener('click', function() {
    localStorage.setItem(STORAGE_KEY, 'accepted');
    banner.remove();
  });
})();
