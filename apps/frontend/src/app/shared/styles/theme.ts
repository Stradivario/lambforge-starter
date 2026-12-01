import { css } from '@rxdi/lit-html';

/**
 * The look of the app in one place. Every component has its own shadow root,
 * so global CSS does not reach inside: components put `theme` first in their
 * `styles` and use ONLY `var(--x)` for colours, radii and fonts. A new theme
 * (or a brand) changes this file, nothing else.
 */
export const theme = css`
  :host {
    --bg: #f6f7f9;
    --surface: #ffffff;
    --surface-2: #f1f3f6;
    --border: #dfe3e8;
    --text: #111827;
    --muted: #6b7280;
    --primary: #2563eb;
    --primary-text: #ffffff;
    --danger: #dc2626;
    --danger-bg: #fef2f2;
    --radius: 12px;
    --shadow:
      0 1px 2px rgba(16, 24, 40, 0.06), 0 8px 24px rgba(16, 24, 40, 0.06);
    --font: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;

    color: var(--text);
    font-family: var(--font);
    font-size: 15px;
    line-height: 1.5;
    box-sizing: border-box;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --bg: #0b1020;
      --surface: #131a2e;
      --surface-2: #1a2238;
      --border: #27314d;
      --text: #e8ecf6;
      --muted: #94a0bb;
      --primary: #5b8cff;
      --primary-text: #0b1020;
      --danger: #ff6b6b;
      --danger-bg: #2a1620;
      --shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 10px 30px rgba(0, 0, 0, 0.35);
    }
  }
  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }
  button,
  input,
  textarea {
    font: inherit;
    color: inherit;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 9px 16px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    cursor: pointer;
    text-decoration: none;
    color: var(--text);
    font-weight: 600;
  }
  .btn:hover:not(:disabled) {
    border-color: var(--primary);
  }
  .btn:disabled {
    opacity: 0.6;
    cursor: wait;
  }
  .btn.primary {
    background: var(--primary);
    border-color: var(--primary);
    color: var(--primary-text);
  }
  .btn.danger {
    color: var(--danger);
  }
  .btn.danger.armed {
    background: var(--danger);
    border-color: var(--danger);
    color: #fff;
  }
  .btn.small {
    padding: 5px 10px;
    font-size: 13px;
  }
  .field {
    display: grid;
    gap: 6px;
    font-size: 13px;
    color: var(--muted);
  }
  .field input,
  .field textarea {
    width: 100%;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    outline: none;
  }
  .field input:focus,
  .field textarea:focus {
    border-color: var(--primary);
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 20px;
  }
  .error {
    margin: 0;
    padding: 9px 12px;
    border-radius: 10px;
    background: var(--danger-bg);
    border: 1px solid var(--danger);
    color: var(--danger);
    font-size: 14px;
  }
  .muted {
    color: var(--muted);
  }
`;
