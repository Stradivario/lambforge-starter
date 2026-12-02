/** Texts of the `profile` feature. `bg` is typed by `en`. */
const en = {
  'profile.title': 'Profile',
  'profile.lead':
    'Only for you: what reaches you by e-mail and on your devices. The bell always keeps everything.',
  // this device
  'profile.device': 'This device',
  'profile.device.on': 'Notifications are on for this device.',
  'profile.device.off':
    'Get a notification here when something needs you - even with the app closed.',
  'profile.device.blocked':
    'Notifications are blocked for this site in the browser. Allow them in the site settings (the lock icon next to the address), then come back.',
  'profile.device.unsupported':
    'This browser can not receive notifications. On an iPhone or iPad: Share -> Add to Home Screen, then open the app from there.',
  'profile.device.off-server':
    'Push notifications are not set up on this deployment yet.',
  'profile.device.checking': 'Checking this device...',
  'profile.device.enable': 'Allow on this device',
  'profile.device.disable': 'Turn off on this device',
  'profile.device.test': 'Send a test',
  'profile.device.enabled': 'Done - this device will be notified.',
  'profile.device.disabled': 'This device will not be notified any more.',
  'profile.device.test-sent':
    'Sent - it is in your bell, and on every device that allows notifications.',
  // install
  'profile.install': 'Install the app',
  'profile.install.lead':
    'Open it like any other app, in its own window, from the home screen or the dock.',
  'profile.install.button': 'Install',
  'profile.install.ios': 'On an iPhone or iPad: Share -> Add to Home Screen.',
  'profile.install.installed': 'Installed.',
  'profile.install.done': 'You are using the installed app.',
  // categories x channels
  'profile.channels': 'What reaches you',
  'profile.channels.lead':
    'E-mail is sent for things to act on (an invitation, a request, a change to approve, a reminder). Push goes to every device below.',
  'profile.channels.category': 'About',
  'profile.channels.email': 'E-mail',
  'profile.channels.push': 'Push',
  'profile.channels.saved': 'Saved.',
  // devices
  'profile.devices': 'Devices',
  'profile.devices.none': 'No device gets push notifications yet.',
  'profile.devices.since': 'since {date}',
  'profile.devices.last': 'last {date}',
  'profile.devices.remove': 'Remove',
  'profile.category.TODOS': 'Todos: reminders when they are due',
  'profile.category.ANNOUNCEMENTS':
    'Announcements from the team behind the app',
  'profile.category.SYSTEM': 'Tests and system messages',
  'profile.activity': 'Your activity',
  'profile.activity.lead': 'Every change you made - the audit trail.',
  'profile.activity.none': 'Nothing yet.',
};

const bg: Record<keyof typeof en, string> = {
  'profile.title': 'Профил',
  'profile.lead':
    'Само за вас: какво получавате по имейл и на устройствата си. Камбанката винаги пази всичко.',
  'profile.device': 'Това устройство',
  'profile.device.on': 'Известията са включени за това устройство.',
  'profile.device.off':
    'Получавайте известие тук, когато нещо ви чака - дори когато приложението е затворено.',
  'profile.device.blocked':
    'Известията за този сайт са блокирани в браузъра. Разрешете ги от настройките на сайта (катинарчето до адреса) и се върнете.',
  'profile.device.unsupported':
    'Този браузър не може да получава известия. На iPhone или iPad: Сподели -> Добави към началния екран, после отворете приложението оттам.',
  'profile.device.off-server':
    'Известията все още не са настроени за тази инсталация.',
  'profile.device.checking': 'Проверка на устройството...',
  'profile.device.enable': 'Разреши на това устройство',
  'profile.device.disable': 'Изключи на това устройство',
  'profile.device.test': 'Изпрати проба',
  'profile.device.enabled': 'Готово - това устройство ще получава известия.',
  'profile.device.disabled': 'Това устройство вече няма да получава известия.',
  'profile.device.test-sent':
    'Изпратено - има го в камбанката и на всяко устройство с разрешени известия.',
  'profile.install': 'Инсталирайте приложението',
  'profile.install.lead':
    'Отваряйте го като всяко друго приложение, в собствен прозорец, от началния екран.',
  'profile.install.button': 'Инсталирай',
  'profile.install.ios':
    'На iPhone или iPad: Сподели -> Добави към началния екран.',
  'profile.install.installed': 'Инсталирано.',
  'profile.install.done': 'Използвате инсталираното приложение.',
  'profile.channels': 'Какво получавате',
  'profile.channels.lead':
    'Имейл се изпраща за неща, които изискват действие (покана, заявка, промяна за одобрение, напомняне). Известията отиват до всяко устройство по-долу.',
  'profile.channels.category': 'За',
  'profile.channels.email': 'Имейл',
  'profile.channels.push': 'Известие',
  'profile.channels.saved': 'Запазено.',
  'profile.devices': 'Устройства',
  'profile.devices.none': 'Все още нито едно устройство не получава известия.',
  'profile.devices.since': 'от {date}',
  'profile.devices.last': 'последно {date}',
  'profile.devices.remove': 'Премахни',
  'profile.activity': 'Вашата активност',
  'profile.activity.lead': 'Всяка ваша промяна - одитната следа.',
  'profile.activity.none': 'Още нищо.',
  'profile.category.TODOS': 'Задачи: напомняния, когато наближи срокът',
  'profile.category.ANNOUNCEMENTS': 'Съобщения от екипа на приложението',
  'profile.category.SYSTEM': 'Проби и системни съобщения',
};

export const profile = { en, bg };
