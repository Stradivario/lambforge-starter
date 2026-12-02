import { Dictionary, translator } from '../i18n/translate';

/**
 * Every text of the backend-defined forms - labels, hints, options, the
 * validation messages - in both languages. The API sends a form already in
 * the caller's language; the browser and the API validate with the same
 * messages.
 */
const en = {
  // validation
  'error.required': 'Fill this in.',
  'error.choose': 'Choose one.',
  'error.number': 'Enter a number.',
  'error.min': 'At least {min}.',
  'error.max': 'At most {max}.',
  'error.positive': 'Enter an amount above zero.',
  'error.maxLength': 'At most {max} characters.',
  'error.date': 'Enter a date (YYYY-MM-DD).',
  'error.email': 'Enter a valid e-mail address.',
  'error.option': 'Choose one of the options.',
  'error.pattern': 'This does not look right.',
  // --- todo ---
  'todo.title': 'What needs doing',
  'todo.title.placeholder': 'e.g. Renew the domain',
  'todo.title.error': 'Say what needs doing.',
  'todo.notes': 'Notes (optional)',
  'todo.priority': 'Priority',
  'todo.priority.LOW': 'Low',
  'todo.priority.NORMAL': 'Normal',
  'todo.priority.HIGH': 'High',
  'todo.dueDate': 'Due (optional)',
  'todo.remind': 'Remind me when it is due',
  'todo.remind.hint':
    'In the bell, by push and by e-mail - as your settings say.',
  // --- announcement (platform admin) ---
  'announcement.audience': 'To',
  'announcement.audience.ALL': 'Everyone',
  'announcement.audience.ONE': 'One person',
  'announcement.userId': 'Person',
  'announcement.userId.placeholder': 'Choose a person',
  'announcement.title': 'Title',
  'announcement.body': 'Message',
} as const;

export type FormTextKey = keyof typeof en;

const bg: Record<FormTextKey, string> = {
  'error.required': 'Попълнете това поле.',
  'error.choose': 'Изберете.',
  'error.number': 'Въведете число.',
  'error.min': 'Поне {min}.',
  'error.max': 'Най-много {max}.',
  'error.positive': 'Въведете сума над нула.',
  'error.maxLength': 'Най-много {max} символа.',
  'error.date': 'Въведете дата (ГГГГ-ММ-ДД).',
  'error.email': 'Въведете валиден имейл.',
  'error.option': 'Изберете от възможностите.',
  'error.pattern': 'Това не изглежда правилно.',
  'todo.title': 'Какво трябва да се направи',
  'todo.title.placeholder': 'напр. Подновете домейна',
  'todo.title.error': 'Напишете какво трябва да се направи.',
  'todo.notes': 'Бележки (по избор)',
  'todo.priority': 'Приоритет',
  'todo.priority.LOW': 'Нисък',
  'todo.priority.NORMAL': 'Нормален',
  'todo.priority.HIGH': 'Висок',
  'todo.dueDate': 'Срок (по избор)',
  'todo.remind': 'Напомни ми, когато наближи срокът',
  'todo.remind.hint':
    'В камбанката, с известие и по имейл - според настройките ви.',
  'announcement.audience': 'До',
  'announcement.audience.ALL': 'Всички',
  'announcement.audience.ONE': 'Един човек',
  'announcement.userId': 'Човек',
  'announcement.userId.placeholder': 'Изберете човек',
  'announcement.title': 'Заглавие',
  'announcement.body': 'Съобщение',
};

export const FORM_TEXTS: Dictionary<FormTextKey> = { en, bg };
export const formText = translator(FORM_TEXTS);
