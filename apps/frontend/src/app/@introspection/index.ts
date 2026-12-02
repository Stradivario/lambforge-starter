/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable prettier/prettier */
 // tslint:disable
// graphql typescript definitions


  export interface IGraphQLResponseRoot {
    data?: IQuery | IMutation | ISubscription;
    errors?: Array<IGraphQLResponseError>;
  }

  export interface IGraphQLResponseError {
    message: string;            // Required for all errors
    locations?: Array<IGraphQLResponseErrorLocation>;
    [propName: string]: any;    // 7.2.2 says 'GraphQL servers may provide additional entries to error'
  }

  export interface IGraphQLResponseErrorLocation {
    line: number;
    column: number;
  }

  /**
    description: Query type for all get requests which will not change persistent data
  */
  export interface IQuery {
    __typename?: "Query";
    status?: IStatusQueryType | null;
    _service?: IGraphqlFederation | null;
    /**
    description: The caller: role GUEST until a valid token is sent. Signing in records the account (first / last seen)
  */
    me: IMe;
    /**
    description: Who the caller is (a quick check: GUEST/USER/ADMIN)
  */
    viewer: IViewer;
    /**
    description: The caller's own audit trail, newest first
  */
    activity: Array<IActivity>;
    /**
    description: Platform admins: the platform at a glance
  */
    adminOverview: IAdminOverview;
    /**
    description: Platform admins: every account that signed in, last seen first
  */
    adminUsers: Array<IAdminUser>;
    /**
    description: Platform admins: the notification outbox, newest 200
  */
    adminNotificationEvents: Array<IAdminNotificationEvent>;
    /**
    description: Platform admins: the audit trail of everyone
  */
    adminActivity: Array<IAdminActivity>;
    /**
    description: A form definition in the caller language: fields, options, rules
  */
    form: IFormDefinition;
    /**
    description: The caller's todos: open first, the nearest due date first
  */
    todos: Array<ITodo>;
    /**
    description: One of the caller’s todos
  */
    todo: ITodo;
    /**
    description: The signed-in user's notifications, with the unread count
  */
    notifications: INotificationPage;
    /**
    description: The signed-in person's notification settings: e-mail / push per category, the devices push goes to, and the key to subscribe a new one
  */
    notificationSettings: INotificationSettings;
}

  
  export interface IStatusQueryType {
    __typename?: "StatusQueryType";
    status?: string | null;
}

  
  export interface IGraphqlFederation {
    __typename?: "GraphqlFederation";
    sdl?: string | null;
}

  /**
    description: The signed-in person (a guest: viewer only)
  */
  export interface IMe {
    __typename?: "Me";
    viewer: IViewer;
    /**
    description: When this account first signed in here
  */
    firstSeenAt?: string | null;
}

  /**
    description: Who the current request is, as the API sees them
  */
  export interface IViewer {
    __typename?: "Viewer";
    /**
    description: Account id (Firebase uid), or "guest"
  */
    id: string;
    /**
    description: GUEST (not signed in), USER or ADMIN
  */
    role: string;
    /**
    description: Account e-mail
  */
    email?: string | null;
    /**
    description: Has the e-mail been verified
  */
    emailVerified: boolean;
    /**
    description: Display name
  */
    name?: string | null;
    /**
    description: Avatar URL
  */
    picture?: string | null;
}

  /**
    description: One line of the audit trail: who changed what, and when
  */
  export interface IActivity {
    __typename?: "Activity";
    /**
    description: Entry id
  */
    id: string;
    /**
    description: When (ISO)
  */
    at: string;
    /**
    description: Who did it
  */
    actor: string;
    /**
    description: What: one of ACTIVITY_ACTIONS (@starter/shared)
  */
    action: string;
    /**
    description: The thing it happened to
  */
    subject?: string | null;
    /**
    description: The specifics
  */
    detail?: string | null;
}

  
  export interface IAdminOverview {
    __typename?: "AdminOverview";
    /**
    description: Accounts that signed in
  */
    people: number;
    /**
    description: Accounts seen in the last 7 days
  */
    activeLastWeek: number;
    /**
    description: Todos not done
  */
    todosOpen: number;
    /**
    description: Todos done
  */
    todosDone: number;
    /**
    description: Notification events of the last 7 days
  */
    notificationsLastWeek: number;
    /**
    description: Events waiting in the outbox
  */
    notificationsPending: number;
    /**
    description: Events that failed to deliver
  */
    notificationsFailed: number;
    /**
    description: Devices that get push
  */
    pushDevices: number;
}

  /**
    description: An account, as the app recorded it at sign-in (accounts live in Firebase)
  */
  export interface IAdminUser {
    __typename?: "AdminUser";
    /**
    description: Account id
  */
    userId: string;
    /**
    description: E-mail
  */
    email?: string | null;
    /**
    description: Name
  */
    name?: string | null;
    /**
    description: First sign-in here
  */
    firstSeenAt: string;
    /**
    description: Last seen
  */
    lastSeenAt: string;
    /**
    description: Their todos
  */
    todos: number;
    /**
    description: Devices that get push
  */
    pushDevices: number;
}

  
  export interface IAdminNotificationEvent {
    __typename?: "AdminNotificationEvent";
    /**
    description: Event id
  */
    id: string;
    /**
    description: Notification type
  */
    type: string;
    /**
    description: People it is for
  */
    recipients: number;
    /**
    description: PENDING / SENDING / DONE / FAILED
  */
    status: string;
    /**
    description: Delivery attempts
  */
    attempts: number;
    /**
    description: Created
  */
    createdAt: string;
    /**
    description: Delivered
  */
    deliveredAt?: string | null;
    /**
    description: Bell rows written
  */
    inbox: number;
    /**
    description: E-mails sent
  */
    email: number;
    /**
    description: Pushes sent
  */
    push: number;
    /**
    description: Why it failed
  */
    error?: string | null;
}

  
  export interface IAdminActivity {
    __typename?: "AdminActivity";
    /**
    description: Entry id
  */
    id: string;
    /**
    description: Whose data
  */
    userId: string;
    /**
    description: When
  */
    at: string;
    /**
    description: Who
  */
    actor: string;
    /**
    description: What (ACTIVITY_ACTIONS)
  */
    action: string;
    /**
    description: The thing
  */
    subject?: string | null;
    /**
    description: The specifics
  */
    detail?: string | null;
}

  /**
    description: A form defined on the server (@starter/shared forms): rendered by the page, validated by both with the same rules
  */
  export interface IFormDefinition {
    __typename?: "FormDefinition";
    /**
    description: Form name
  */
    name: string;
    fields: Array<IFormField>;
}

  
  export interface IFormField {
    __typename?: "FormField";
    /**
    description: The input field it fills
  */
    name: string;
    type: IFormFieldTypeEnum;
    /**
    description: In the caller language
  */
    label: string;
    placeholder?: string | null;
    hint?: string | null;
    required: boolean;
    min?: number | null;
    max?: number | null;
    maxLength?: number | null;
    /**
    description: A regular expression the value must match
  */
    pattern?: string | null;
    /**
    description: Fixed options (empty when the page supplies them)
  */
    options: Array<IFormOption>;
    optionsFrom?: IFormOptionSourceEnum | null;
    visibleWhen?: IFormCondition | null;
    /**
    description: The starting value
  */
    value?: string | null;
    /**
    description: Half a row on a wide screen
  */
    half: boolean;
}

export   /**
    description: How a field is entered
  */
  type IFormFieldTypeEnum = 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'MONEY' | 'DATE' | 'EMAIL' | 'SELECT' | 'CHECKBOX';

  
  export interface IFormOption {
    __typename?: "FormOption";
    /**
    description: Sent value
  */
    value: string;
    /**
    description: Shown label
  */
    label: string;
}

export   /**
    description: Options the page fills from its own data
  */
  type IFormOptionSourceEnum = 'USERS';

  /**
    description: Shown only while another field has one of these values
  */
  export interface IFormCondition {
    __typename?: "FormCondition";
    /**
    description: The other field
  */
    field: string;
    /**
    description: Its values
  */
    in: Array<string>;
}

  /**
    description: One of the signed-in person's todos
  */
  export interface ITodo {
    __typename?: "Todo";
    /**
    description: Todo id
  */
    id: string;
    /**
    description: What needs doing
  */
    title: string;
    /**
    description: Notes
  */
    notes?: string | null;
    /**
    description: LOW, NORMAL or HIGH
  */
    priority: string;
    /**
    description: Due date, YYYY-MM-DD
  */
    dueDate?: string | null;
    /**
    description: Remind the person when it is due
  */
    remind: boolean;
    /**
    description: Done
  */
    done: boolean;
    /**
    description: When it was done (ISO)
  */
    doneAt?: string | null;
    /**
    description: Open, and the due date has passed
  */
    overdue: boolean;
    /**
    description: Created (ISO)
  */
    createdAt: string;
    /**
    description: Last changed (ISO)
  */
    updatedAt: string;
}

  /**
    description: The signed-in user's inbox
  */
  export interface INotificationPage {
    __typename?: "NotificationPage";
    /**
    description: Newest first
  */
    items: Array<INotification>;
    /**
    description: How many are unread in total
  */
    unread: number;
}

  /**
    description: Something that happened and concerns the signed-in user. It carries the facts, not a sentence: the reader renders it in their language
  */
  export interface INotification {
    __typename?: "Notification";
    /**
    description: Notification id
  */
    id: string;
    /**
    description: One of NOTIFICATION_TYPES (@starter/shared): TODOS_DUE, ANNOUNCEMENT, TEST
  */
    type: string;
    /**
    description: Display name of who did it
  */
    actor?: string | null;
    /**
    description: What it is about: a todo title, an announcement title
  */
    subject?: string | null;
    /**
    description: Free text a person wrote (an announcement)
  */
    detail?: string | null;
    /**
    description: An amount to pay, in EUR
  */
    amount?: number | null;
    /**
    description: A deadline, YYYY-MM-DD
  */
    dueDate?: string | null;
    /**
    description: How many things it sums up (a digest)
  */
    count?: number | null;
    /**
    description: The page of the app it opens, e.g. /requests
  */
    link: string;
    /**
    description: The user has seen it
  */
    read: boolean;
    /**
    description: When it happened, ISO 8601 (UTC)
  */
    createdAt: string;
}

  /**
    description: The signed-in person's notification settings
  */
  export interface INotificationSettings {
    __typename?: "NotificationSettings";
    /**
    description: The VAPID public key a browser subscribes with; empty = push is not configured on this deployment
  */
    pushPublicKey: string;
    /**
    description: Every category, with its channels
  */
    preferences: Array<INotificationPreference>;
    /**
    description: The devices push goes to
  */
    devices: Array<IPushDevice>;
}

  /**
    description: One category's channels for the signed-in person. The bell always keeps everything.
  */
  export interface INotificationPreference {
    __typename?: "NotificationPreference";
    category: INotificationCategoryEnum;
    /**
    description: E-mail for things to act on in this category
  */
    email: boolean;
    /**
    description: Push to every device the person allowed
  */
    push: boolean;
}

export   /**
    description: What a notification is about - the unit a person switches e-mail / push on or off for
  */
  type INotificationCategoryEnum = 'TODOS' | 'ANNOUNCEMENTS' | 'SYSTEM';

  /**
    description: A browser / installed app of the signed-in person that allowed notifications
  */
  export interface IPushDevice {
    __typename?: "PushDevice";
    /**
    description: Device id
  */
    id: string;
    /**
    description: "Chrome on Android"
  */
    label: string;
    /**
    description: When it was allowed
  */
    createdAt: string;
    /**
    description: The last push sent to it
  */
    lastSentAt?: string | null;
    /**
    description: Why the last push failed, if it did
  */
    lastError?: string | null;
}

  /**
    description: Mutation type for all requests which will change persistent data
  */
  export interface IMutation {
    __typename?: "Mutation";
    /**
    description: Platform admins: deliver a failed or stuck notification again
  */
    adminRedeliverNotification: IAdminNotificationEvent;
    /**
    description: Platform admins: a message to everyone or one account (the `announcement` form). Answers how many it went to
  */
    adminAnnounce: number;
    /**
    description: Add a todo (checked with the `todo` form)
  */
    createTodo: ITodo;
    /**
    description: Change a todo: only the fields that change
  */
    updateTodo: ITodo;
    /**
    description: Tick a todo off, or open it again
  */
    setTodoDone: ITodo;
    /**
    description: Delete a todo
  */
    deleteTodo: boolean;
    /**
    description: SYSTEM only (the scheduler lambda): remind people of their due todos, deliver what the outbox still holds. Safe to call more than once a day
  */
    runDailyJobs: IJobReport;
    /**
    description: Mark one notification as read
  */
    markNotificationRead: INotification;
    /**
    description: Mark all of the signed-in user's notifications as read; answers how many were unread
  */
    markAllNotificationsRead: number;
    /**
    description: Switch e-mail / push per category for the signed-in person
  */
    saveNotificationPreferences: INotificationSettings;
    /**
    description: This browser allows push notifications for the signed-in person
  */
    savePushSubscription: IPushDevice;
    /**
    description: Stop push to one of the signed-in person's devices
  */
    deletePushSubscription: boolean;
    /**
    description: Send a test notification to oneself through the whole pipeline: the bell and every allowed device
  */
    sendTestNotification: boolean;
}

  /**
    description: Checked with the `announcement` form
  */
  export interface IAnnouncementInput {
    /**
    description: ALL or ONE
  */
    audience: string;
    /**
    description: With ONE: the account
  */
    userId?: string | null;
    title: string;
    body: string;
}

  /**
    description: A new todo - checked with the `todo` form
  */
  export interface ITodoInput {
    title: string;
    notes?: string | null;
    priority?: string | null;
    /**
    description: YYYY-MM-DD, or empty for none
  */
    dueDate?: string | null;
    remind?: boolean | null;
}

  /**
    description: Only the fields that change
  */
  export interface ITodoUpdateInput {
    title?: string | null;
    notes?: string | null;
    priority?: string | null;
    /**
    description: YYYY-MM-DD, or empty for none
  */
    dueDate?: string | null;
    remind?: boolean | null;
}

  /**
    description: What a run of the daily jobs did
  */
  export interface IJobReport {
    __typename?: "JobReport";
    /**
    description: The day it ran for, YYYY-MM-DD
  */
    date: string;
    /**
    description: People reminded of their due todos
  */
    reminders: number;
    /**
    description: Notifications left in the outbox, delivered now
  */
    redelivered: number;
}

  
  export interface INotificationPreferenceInput {
    category: INotificationCategoryEnum;
    /**
    description: E-mail on / off
  */
    email: boolean;
    /**
    description: Push on / off
  */
    push: boolean;
}

  /**
    description: A browser's PushSubscription (its JSON: endpoint + keys)
  */
  export interface IPushSubscriptionInput {
    /**
    description: PushSubscription.endpoint
  */
    endpoint: string;
    /**
    description: keys.p256dh
  */
    p256dh: string;
    /**
    description: keys.auth
  */
    auth: string;
}

  /**
    description: Subscription type for all subscriptions via pub sub
  */
  export interface ISubscription {
    __typename?: "Subscription";
    /**
    description: A change of the signed-in person's todos, on any device
  */
    todoChanged: ITodoChange;
    /**
    description: Every new notification of the signed-in user, the moment it happens
  */
    notificationReceived: INotification;
}

  /**
    description: A todo of the person changed - on any of their devices
  */
  export interface ITodoChange {
    __typename?: "TodoChange";
    todo: ITodo;
    /**
    description: It was deleted (`todo` is its last state)
  */
    deleted: boolean;
}


// tslint:enable
