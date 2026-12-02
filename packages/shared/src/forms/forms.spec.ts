import {
  ANNOUNCEMENT_FORM,
  FormDef,
  formInput,
  formView,
  initialValues,
  TODO_FORM,
  validateForm,
} from './index';

describe('backend-defined forms', () => {
  it('a view is the definition in the reader language', () => {
    const bg = formView(TODO_FORM, 'bg');
    expect(bg.fields.map((f) => f.label)).toEqual([
      'Какво трябва да се направи',
      'Бележки (по избор)',
      'Приоритет',
      'Срок (по избор)',
      'Напомни ми, когато наближи срокът',
    ]);
    expect(bg.fields[2].options).toEqual([
      { value: 'LOW', label: 'Нисък' },
      { value: 'NORMAL', label: 'Нормален' },
      { value: 'HIGH', label: 'Висок' },
    ]);
    expect(formView(TODO_FORM, 'en').fields[0].placeholder).toBe(
      'e.g. Renew the domain',
    );
  });

  it('validates - the same messages on both sides', () => {
    const values = initialValues(TODO_FORM);
    expect(values).toMatchObject({ priority: 'NORMAL' });
    // a field's own message wins over the generic one
    expect(validateForm(TODO_FORM, values, 'en')).toEqual({
      title: 'Say what needs doing.',
    });
    expect(
      validateForm(
        TODO_FORM,
        { ...values, title: 'Ship', priority: 'URGENT', dueDate: '2026-13-40' },
        'en',
      ),
    ).toEqual({
      priority: 'Choose one of the options.',
      dueDate: 'Enter a date (YYYY-MM-DD).',
    });
  });

  it('options the page supplies are checked against what the caller may pick', () => {
    const one = { audience: 'ONE', userId: 'u9', title: 'Hi', body: 'Hello' };
    expect(
      validateForm(ANNOUNCEMENT_FORM, one, 'en', { users: ['u1'] }),
    ).toEqual({ userId: 'Choose one of the options.' });
    expect(
      validateForm(ANNOUNCEMENT_FORM, { ...one, userId: 'u1' }, 'en', {
        users: ['u1'],
      }),
    ).toEqual({});
  });

  it('a hidden field is neither validated nor sent', () => {
    const values = { audience: 'ALL', userId: '', title: ' Hi ', body: 'x' };
    expect(validateForm(ANNOUNCEMENT_FORM, values, 'en')).toEqual({});
    expect(formInput(ANNOUNCEMENT_FORM, values)).toEqual({
      audience: 'ALL',
      title: 'Hi',
      body: 'x',
    });
  });

  it('money and numbers are parsed the way people type them', () => {
    const PRICE: FormDef = {
      name: 'price',
      fields: [{ name: 'amount', type: 'money', required: true }],
    };
    expect(validateForm(PRICE, { amount: '-3' }, 'en')).toEqual({
      amount: 'Enter an amount above zero.',
    });
    expect(formInput(PRICE, { amount: '12,50' })).toEqual({ amount: 12.5 });
  });
});
