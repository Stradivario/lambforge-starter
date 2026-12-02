import { Component } from '@rhtml/component';
import {
  css,
  html,
  LitElement,
  property,
  TemplateResult,
} from '@rxdi/lit-html';
import { FormErrors, FormValues, isVisible } from '@starter/shared';
import { of } from 'rxjs';

import { typeOf } from '@core/forms';
import type { IFormDefinition, IFormField } from '@introspection/index';
import { theme } from '@shared/styles';

export interface FormOption {
  value: string;
  label: string;
}

/** `field-change`: one field was edited. */
export type FieldChange = CustomEvent<{
  name: string;
  value: string | boolean;
}>;

/**
 * Renders a form the API defined (`form(name)`): one input per field, in
 * the definition's order, labels already in the reader's language. A
 * CONTROLLED element - it keeps no state: the page's store holds the
 * values and the errors (shared `validateForm`, the same rules the API
 * runs) and passes them back in.
 *
 *   <dynamic-form .form=${form} .values=${draft} .errors=${problems}
 *     .options=${{ users }} prefix="announce"
 *     @field-change=${(e) => set(e.detail)} @form-submit=${send}>
 *     <div slot="actions">...buttons...</div>
 *   </dynamic-form>
 *
 * Test ids: `<prefix>-<field name>` on each input, `<prefix>-error-<name>`.
 */
@Component<object, [], DynamicFormComponent>({
  Settings: {
    selector: 'dynamic-form',
    styles: [
      theme,
      css`
        form {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px 16px;
        }
        .field.full {
          grid-column: 1 / -1;
        }
        .field small.hint {
          font-weight: 400;
        }
        .field small.problem {
          color: var(--danger);
          font-weight: 500;
        }
        .input.invalid {
          border-color: var(--danger);
        }
        textarea.input {
          min-height: 80px;
          resize: vertical;
        }
        .actions {
          grid-column: 1 / -1;
        }
        @media (max-width: 720px) {
          form {
            grid-template-columns: 1fr;
          }
        }
      `,
    ],
  },
  State: () => of({}),
  Render: () =>
    function (this: DynamicFormComponent) {
      if (!this.form) return html``;
      const values = this.values ?? {};
      return html`<form
        novalidate
        @submit=${(e: Event) => {
          e.preventDefault();
          this.dispatchEvent(
            new CustomEvent('form-submit', { bubbles: true, composed: true }),
          );
        }}
      >
        ${this.form.fields
          .filter((f) => isVisible(f, values))
          .map((f) => this.field(f, values))}
        <div class="actions"><slot name="actions"></slot></div>
      </form>`;
    },
})
export class DynamicFormComponent extends LitElement {
  @property({ type: Object }) form: IFormDefinition | null = null;
  @property({ type: Object }) values: FormValues = {};
  @property({ type: Object }) errors: FormErrors = {};
  /** Options the page supplies, by source (OPTION_SOURCES, e.g. `users`). */
  @property({ type: Object }) options: Record<string, FormOption[]> = {};
  @property({ type: String }) prefix = 'form';
  @property({ type: Boolean }) disabled = false;

  private change(name: string, value: string | boolean) {
    this.dispatchEvent(
      new CustomEvent('field-change', {
        detail: { name, value },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private field(f: IFormField, values: FormValues): TemplateResult {
    const type = typeOf(f);
    const id = `${this.prefix}-${f.name}`;
    const problem = this.errors?.[f.name] ?? '';
    const value = values[f.name];
    const text = value === undefined || value === null ? '' : String(value);
    const onInput = (e: Event) =>
      this.change(f.name, (e.target as HTMLInputElement).value);
    const invalid = problem ? 'invalid' : '';
    let control: TemplateResult;
    switch (type) {
      case 'textarea':
        control = html`<textarea
          class="input ${invalid}"
          data-testid=${id}
          placeholder=${f.placeholder ?? ''}
          maxlength=${f.maxLength ?? 100000}
          ?disabled=${this.disabled}
          .value=${text}
          @input=${onInput}
        ></textarea>`;
        break;
      case 'select': {
        const options: FormOption[] = f.options.length
          ? f.options
          : (this.options?.[f.optionsFrom?.toLowerCase() ?? ''] ?? []);
        control = html`<select
          class="input ${invalid}"
          data-testid=${id}
          ?disabled=${this.disabled}
          @change=${onInput}
        >
          ${
            f.required && f.value
              ? ''
              : html`<option value="" .selected=${!text}>
                  ${f.placeholder ?? ''}
                </option>`
          }
          ${options.map(
            (o) =>
              html`<option value=${o.value} .selected=${text === o.value}>
                ${o.label}
              </option>`,
          )}
        </select>`;
        break;
      }
      case 'checkbox':
        control = html`<input
          type="checkbox"
          data-testid=${id}
          ?disabled=${this.disabled}
          .checked=${!!value}
          @change=${(e: Event) =>
            this.change(f.name, (e.target as HTMLInputElement).checked)}
        />`;
        break;
      default:
        control = html`<input
          class="input ${invalid}"
          data-testid=${id}
          type=${type === 'money' ? 'text' : type}
          inputmode=${type === 'money' || type === 'number' ? 'decimal' : 'text'}
          placeholder=${f.placeholder ?? ''}
          ?disabled=${this.disabled}
          .value=${text}
          @input=${onInput}
        />`;
    }
    return html`<label class="field ${f.half ? '' : 'full'}">
      <span>${f.label}</span>
      ${control}
      ${f.hint ? html`<small class="hint muted">${f.hint}</small>` : ''}
      ${
        problem
          ? html`<small
              class="problem"
              role="alert"
              data-testid="${this.prefix}-error-${f.name}"
              >${problem}</small
            >`
          : ''
      }
    </label>`;
  }
}
