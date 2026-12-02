import { css } from '@rxdi/lit-html';

/**
 * The building blocks every screen is made of. Each component has its own
 * shadow root, so global CSS does not reach inside: components put `theme`
 * first in their `styles`.
 *
 * COLOURS COME ONLY FROM `var(--x)` - the variables of the active theme
 * (core/theme/themes.ts, set on <html data-theme>). Never a hex value in a
 * component: it would not follow the theme.
 */
export const theme = css`
  :host {
    color: var(--text-body);
    font-family: var(--font);
    font-size: 14px;
    line-height: 1.5;
    box-sizing: border-box;
    -webkit-font-smoothing: antialiased;
  }
  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }
  h1,
  h2,
  h3 {
    color: var(--text-main);
    margin: 0;
    letter-spacing: -0.01em;
  }
  h1 {
    font-family: var(--font-display);
    font-size: 30px;
    font-weight: 600;
    line-height: 1.15;
    letter-spacing: -0.02em;
  }
  h2 {
    font-family: var(--font-display);
    font-size: 18px;
    font-weight: 600;
  }
  h3 {
    font-size: 14px;
  }
  p {
    margin: 0;
  }
  a {
    color: var(--primary);
  }
  button,
  input,
  select,
  textarea {
    font: inherit;
    color: inherit;
  }
  .icon {
    flex: none;
  }

  /* --- buttons --- */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 36px;
    padding: 7px 14px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-default);
    background: var(--surface-panel);
    color: var(--text-main);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    transition:
      border-color 0.12s,
      background 0.12s,
      transform 0.06s;
  }
  .btn:active:not(:disabled) {
    transform: translateY(1px);
  }
  .btn:hover:not(:disabled) {
    border-color: var(--border-hover);
    background: var(--surface-mid);
  }
  .btn:focus-visible,
  .input:focus-visible,
  .check:focus-within,
  a:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }
  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .btn.primary {
    background: var(--primary);
    border-color: var(--primary);
    color: var(--text-on-primary);
  }
  .btn.primary:hover:not(:disabled) {
    background: var(--primary-hover);
    border-color: var(--primary-hover);
  }
  .btn.danger {
    color: var(--danger);
  }
  .btn.danger.armed {
    background: var(--danger);
    border-color: var(--danger);
    color: var(--text-on-primary);
  }
  .btn.ghost {
    border-color: transparent;
    background: transparent;
    color: var(--text-body);
  }
  .btn.ghost:hover:not(:disabled) {
    background: var(--nav-hover-bg);
    border-color: transparent;
  }
  .btn.small {
    min-height: 30px;
    padding: 4px 10px;
    font-size: 13px;
    border-radius: var(--radius-sm);
  }
  .btn.icon-only {
    padding: 0;
    width: 36px;
  }
  .btn.small.icon-only {
    width: 30px;
  }

  /* --- forms --- */
  .field {
    display: grid;
    gap: 5px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    min-width: 0;
  }
  .input {
    width: 100%;
    min-height: 36px;
    padding: 7px 10px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-default);
    background: var(--surface-panel);
    color: var(--text-main);
    font-weight: 400;
  }
  .input::placeholder {
    color: var(--text-muted);
    opacity: 0.8;
  }
  .input:hover {
    border-color: var(--border-hover);
  }
  textarea.input {
    min-height: 76px;
    resize: vertical;
  }
  .check {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 10px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-subtle);
    background: var(--surface-panel);
    color: var(--text-main);
    font-weight: 500;
    cursor: pointer;
  }
  .check:hover {
    border-color: var(--border-hover);
  }
  .check input {
    width: 17px;
    height: 17px;
    margin: 1px 0 0;
    accent-color: var(--primary);
    flex: none;
  }
  .check small {
    display: block;
    color: var(--text-muted);
    font-weight: 400;
  }
  .grid {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  }

  /* --- surfaces --- */
  .card {
    background: var(--surface-panel);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    padding: 20px 22px;
  }
  .card.flush {
    padding: 0;
    overflow: hidden;
  }
  .card > h2 {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 14px;
  }
  /* A section's number, the way a ledger numbers its columns: 01, 02... */
  .no {
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: var(--accent);
  }
  /* The small label above a title: where you are. */
  .eyebrow {
    display: block;
    flex-basis: 100%;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--accent);
  }
  .page-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px 14px;
    margin-bottom: 22px;
    padding-bottom: 18px;
    /* the double rule of a ledger page */
    border-bottom: 3px double var(--border-default);
  }
  .page-head h1 {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .page-head .lead {
    flex: 0 0 100%;
    color: var(--text-muted);
    font-size: 15px;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .stack {
    display: grid;
    gap: 16px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .spacer {
    flex: 1;
  }

  /* --- tables (a list on a phone) --- */
  .table {
    width: 100%;
    border-collapse: collapse;
  }
  .table th {
    text-align: left;
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-muted);
    background: var(--table-header-bg);
    padding: 9px 14px;
    border-bottom: 1px solid var(--border-default);
    white-space: nowrap;
  }
  .table td {
    padding: 11px 14px;
    border-bottom: 1px solid var(--border-subtle);
    vertical-align: middle;
    overflow-wrap: anywhere;
  }
  .table tr:last-child td {
    border-bottom: 0;
  }
  .table tbody tr:hover {
    background: var(--table-row-hover);
  }
  .table a.main {
    color: var(--text-main);
    font-weight: 600;
    text-decoration: none;
  }
  .table a.main:hover {
    color: var(--primary);
  }
  @media (max-width: 720px) {
    .table thead {
      display: none;
    }
    .table,
    .table tbody,
    .table tr,
    .table td {
      display: block;
      width: 100%;
    }
    .table tr {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border-subtle);
    }
    .table td {
      padding: 2px 0;
      border: 0;
    }
  }

  /* --- small things --- */
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: var(--radius-full);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    background: var(--surface-mid);
    color: var(--text-body);
  }
  /* A registration, stamped on the card: VAT, OSS... */
  .stamp {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border: 1px solid currentColor;
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
    color: var(--text-muted);
  }
  .stamp.ok {
    color: var(--status-success-fg);
  }
  .stamp.info {
    color: var(--status-info-fg);
  }
  .stamp.warn {
    color: var(--status-warning-fg);
  }
  .stamp.bad {
    color: var(--status-danger-fg);
  }
  /* A name's monogram: its colour comes from the name (--h), its
     lightness from the theme. */
  .avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: var(--radius-md);
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 700;
    background: hsl(var(--h, 170) var(--avatar-sat) var(--avatar-bg-l));
    color: hsl(var(--h, 170) var(--avatar-sat) var(--avatar-fg-l));
  }
  .num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }
  .badge.ok {
    background: var(--status-success-bg);
    color: var(--status-success-fg);
  }
  .badge.warn {
    background: var(--status-warning-bg);
    color: var(--status-warning-fg);
  }
  .badge.bad {
    background: var(--status-danger-bg);
    color: var(--status-danger-fg);
  }
  .badge.info {
    background: var(--status-info-bg);
    color: var(--status-info-fg);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .tabs {
    display: flex;
    gap: 2px;
    border-bottom: 1px solid var(--border-default);
    overflow-x: auto;
  }
  .tab {
    padding: 9px 13px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--text-muted);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    text-decoration: none;
  }
  .tab:hover {
    color: var(--text-main);
  }
  .tab.active {
    color: var(--primary);
    border-bottom-color: var(--primary);
  }
  .muted {
    color: var(--text-muted);
  }
  .small {
    font-size: 12.5px;
  }
  .mono {
    font-family: var(--font-mono);
    font-size: 13px;
  }
  .error,
  .notice {
    padding: 9px 12px;
    border-radius: var(--radius-md);
    font-size: 13.5px;
  }
  .error {
    background: var(--status-danger-bg);
    color: var(--status-danger-fg);
  }
  .notice {
    background: var(--status-info-bg);
    color: var(--status-info-fg);
  }
  .empty {
    padding: 34px 16px;
    text-align: center;
    color: var(--text-muted);
  }
  .progress {
    height: 6px;
    border-radius: var(--radius-full);
    background: var(--surface-mid);
    overflow: hidden;
  }
  .progress > span {
    display: block;
    height: 100%;
    background: var(--primary);
    border-radius: inherit;
  }
`;
