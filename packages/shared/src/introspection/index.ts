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
    description: The signed-in user's notes, newest first
  */
    notes: Array<INote>;
    /**
    description: The caller: role GUEST until a valid token is sent
  */
    viewer: IViewer;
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
    description: A short text note that belongs to the signed-in user
  */
  export interface INote {
    __typename?: "Note";
    /**
    description: Note id
  */
    id: string;
    /**
    description: Title, 1-120 characters
  */
    title: string;
    /**
    description: Text, up to 4000 characters (may be empty)
  */
    body: string;
    /**
    description: When it was created, ISO 8601 (UTC)
  */
    createdAt: string;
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
    description: Account email
  */
    email?: string | null;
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
    description: Mutation type for all requests which will change persistent data
  */
  export interface IMutation {
    __typename?: "Mutation";
    /**
    description: Create a note for the signed-in user
  */
    createNote: INote;
    /**
    description: Delete one of the signed-in user's notes
  */
    deleteNote: boolean;
}

  /**
    description: Fields of a new note
  */
  export interface INoteInput {
    /**
    description: Title, 1-120 characters
  */
    title: string;
    /**
    description: Text, up to 4000 characters (default: empty)
  */
    body?: string | null;
}

  /**
    description: Subscription type for all subscriptions via pub sub
  */
  export interface ISubscription {
    __typename?: "Subscription";
    /**
    description: Live changes of the signed-in user's notes (created, deleted) - from any of their devices
  */
    noteEvents: INoteEvent;
}

  /**
    description: One change of the signed-in user's notes
  */
  export interface INoteEvent {
    __typename?: "NoteEvent";
    /**
    description: CREATED or DELETED
  */
    type: string;
    /**
    description: Id of the note that changed
  */
    noteId: string;
    /**
    description: The note after the change; null when it was deleted
  */
    note?: INote | null;
}


// tslint:enable
