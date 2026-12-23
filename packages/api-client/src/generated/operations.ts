// Generated from contracts/core-api/openapi.yaml by scripts/generate-api-client.ts. Do not edit it: change the contract and run `pnpm generate:api-client`.

import type {
  DirectSignInAnswer,
  DirectoryUser,
  DirectoryUserStatus,
  InstanceBranding,
  LauncherApp,
  MyKeys,
  MyVault,
  Notification,
  NotificationCategory,
  NotificationCount,
  PersonKeys,
  SignInDevice,
  VaultAppKeys,
  VaultKit,
  VaultSetUp,
  VaultStored,
} from './schema';

/** What each operation takes and answers with. */
export interface Operations {
  /**
   * Whether a direct session is still open
   */
  checkDirectSession: {
    request: {
      body: {
        sid: string;
      };
    };
    response: {
      live: boolean;
      /**
       * The claims of the scopes the app was given, as userinfo answers them. Only when `live`.
       */
      claims?: Record<string, never>;
    };
  };
  /**
   * Answer a direct sign-in's second step
   */
  continueDirectSignIn: {
    request: {
      body: {
        continuation: string;
        method: 'totp' | 'backup-code';
        code: string;
      };
    };
    response: DirectSignInAnswer;
  };
  /**
   * Dismiss all of this app's notifications
   */
  dismissAllNotifications: {
    request: undefined;
    response: NotificationCount;
  };
  /**
   * Dismiss one notification
   */
  dismissNotification: {
    request: { params: { id: string } };
    response: Notification;
  };
  /**
   * Sign a person out of a direct session
   */
  endDirectSession: {
    request: {
      body: {
        sid: string;
      };
    };
    response: {
      ended: boolean;
    };
  };
  /**
   * Find one person by their whole email address
   */
  findDirectoryUserByEmail: {
    request: { query: { email: string } };
    response: DirectoryUser;
  };
  /**
   * The instance's name, logos and favicon
   */
  getInstanceBranding: {
    request: undefined;
    response: InstanceBranding;
  };
  /**
   * The caller's own keys for this app
   */
  getMyKeys: {
    request: undefined;
    response: MyKeys;
  };
  /**
   * The caller's key vault, just after a direct sign-in
   */
  getMyVault: {
    request: undefined;
    response: MyVault;
  };
  /**
   * Another person's public keys for this app
   */
  getPersonKeys: {
    request: { params: { sub: string } };
    response: PersonKeys;
  };
  /**
   * Stores the recovery kit's way in
   */
  keepMyKit: {
    request: { body: VaultKit };
    response: VaultStored;
  };
  /**
   * The apps the caller may open
   */
  listMyApps: {
    request: undefined;
    response: {
      apps: LauncherApp[];
    };
  };
  /**
   * The notifications this app sent a person
   */
  listNotifications: {
    request: { query?: { unread?: boolean; limit?: number } };
    response: {
      notifications: Notification[];
    };
  };
  /**
   * Record something about a person
   */
  logActivity: {
    request: {
      body: {
        /**
         * The person's `sub`.
         */
        to: string;
        summary: string;
        link?: string;
        /**
         * When it happened. Now when not given.
         */
        at?: string;
        key?: string;
      };
    };
    response: {
      id: string;
    };
  };
  /**
   * Mark all of this app's notifications read
   */
  markAllNotificationsRead: {
    request: undefined;
    response: NotificationCount;
  };
  /**
   * Mark one notification read
   */
  markNotificationRead: {
    request: { params: { id: string } };
    response: Notification;
  };
  /**
   * Stores the caller's keys for this app
   */
  putMyAppKeys: {
    request: { body: VaultAppKeys };
    response: VaultStored;
  };
  /**
   * Look people up by their `sub`
   */
  resolveDirectoryUsers: {
    request: {
      body: {
        /**
         * The `sub` of each person. 1 to 100, each at most 255 characters.
         */
        subs: string[];
      };
    };
    response: {
      users: DirectoryUserStatus[];
    };
  };
  /**
   * Search for people by name
   */
  searchDirectoryUsers: {
    request: { query: { q: string; limit?: number } };
    response: {
      users: DirectoryUser[];
    };
  };
  /**
   * Email a person
   */
  sendEmail: {
    request: {
      body: {
        /**
         * The person's `sub`.
         */
        to: string;
        subject: string;
        /**
         * Plain text. Line breaks are kept; nothing is read as markup.
         */
        body: string;
        /**
         * One link, `https`, on the origin of one of the app's registered addresses.
         */
        link?: string;
        /**
         * A send with the same key for the same person within a day is the same send.
         */
        key?: string;
      };
    };
    response: {
      id: string;
    };
  };
  /**
   * Tell a person something
   */
  sendNotification: {
    request: {
      body: {
        /**
         * The person's `sub`.
         */
        to: string;
        title: string;
        body?: string;
        /**
         * Where choosing it goes. `https`, on the origin of one of the app's registered addresses.
         */
        url?: string;
        category?: NotificationCategory;
        /**
         * At most 90 days on. 30 days on when not given.
         */
        expiresAt?: string;
        key?: string;
      };
    };
    response: {
      id: string;
    };
  };
  /**
   * Sets the caller's key vault up
   */
  setUpMyVault: {
    request: { body: VaultSetUp };
    response: VaultStored;
  };
  /**
   * Sign a person in from the app's own page
   */
  startDirectSignIn: {
    request: {
      body: {
        email: string;
        signInValue: string;
        /**
         * One of the app's redirect addresses, exactly. Nobody is sent there; the code is bound to it.
         */
        redirectUri: string;
        scope: string;
        nonce: string;
        /**
         * PKCE, `S256`.
         */
        codeChallenge: string;
        /**
         * The `sid` of this app's direct session for the same person that the new one takes the place of.
         */
        replaces?: string;
        device?: SignInDevice;
      };
    };
    response: DirectSignInAnswer;
  };
}

/** How each operation is called. `scopes` is undefined for a public one, and `safeToRepeat` says a failed call may be sent again. */
export const operations = {
  checkDirectSession: {
    method: 'POST',
    path: '/api/v1/sign-in/check',
    scopes: undefined,
    safeToRepeat: true,
  },
  continueDirectSignIn: {
    method: 'POST',
    path: '/api/v1/sign-in/second-step',
    scopes: undefined,
    safeToRepeat: false,
  },
  dismissAllNotifications: {
    method: 'POST',
    path: '/api/v1/notifications/dismiss-all',
    scopes: ['notifications'],
    safeToRepeat: false,
  },
  dismissNotification: {
    method: 'POST',
    path: '/api/v1/notifications/{id}/dismiss',
    scopes: ['notifications'],
    safeToRepeat: false,
  },
  endDirectSession: {
    method: 'POST',
    path: '/api/v1/sign-in/end',
    scopes: undefined,
    safeToRepeat: false,
  },
  findDirectoryUserByEmail: {
    method: 'GET',
    path: '/api/v1/directory/users/by-email',
    scopes: ['directory'],
    safeToRepeat: true,
  },
  getInstanceBranding: {
    method: 'GET',
    path: '/.well-known/sovereign-instance',
    scopes: undefined,
    safeToRepeat: true,
  },
  getMyKeys: {
    method: 'GET',
    path: '/api/v1/keys/me',
    scopes: ['keys'],
    safeToRepeat: true,
  },
  getMyVault: {
    method: 'GET',
    path: '/api/v1/keys/vault',
    scopes: ['keys'],
    safeToRepeat: true,
  },
  getPersonKeys: {
    method: 'GET',
    path: '/api/v1/keys/people/{sub}',
    scopes: ['keys'],
    safeToRepeat: true,
  },
  keepMyKit: {
    method: 'POST',
    path: '/api/v1/keys/vault/kit',
    scopes: ['keys'],
    safeToRepeat: false,
  },
  listMyApps: {
    method: 'GET',
    path: '/api/v1/apps',
    scopes: ['openid'],
    safeToRepeat: true,
  },
  listNotifications: {
    method: 'GET',
    path: '/api/v1/notifications',
    scopes: ['notifications'],
    safeToRepeat: true,
  },
  logActivity: {
    method: 'POST',
    path: '/api/v1/activity',
    scopes: ['activity:write'],
    safeToRepeat: false,
  },
  markAllNotificationsRead: {
    method: 'POST',
    path: '/api/v1/notifications/read-all',
    scopes: ['notifications'],
    safeToRepeat: false,
  },
  markNotificationRead: {
    method: 'POST',
    path: '/api/v1/notifications/{id}/read',
    scopes: ['notifications'],
    safeToRepeat: false,
  },
  putMyAppKeys: {
    method: 'POST',
    path: '/api/v1/keys/vault/app',
    scopes: ['keys'],
    safeToRepeat: false,
  },
  resolveDirectoryUsers: {
    method: 'POST',
    path: '/api/v1/directory/users/resolve',
    scopes: ['directory'],
    safeToRepeat: true,
  },
  searchDirectoryUsers: {
    method: 'GET',
    path: '/api/v1/directory/users',
    scopes: ['directory'],
    safeToRepeat: true,
  },
  sendEmail: {
    method: 'POST',
    path: '/api/v1/email',
    scopes: ['email:send'],
    safeToRepeat: false,
  },
  sendNotification: {
    method: 'POST',
    path: '/api/v1/notifications',
    scopes: ['notifications:send'],
    safeToRepeat: false,
  },
  setUpMyVault: {
    method: 'POST',
    path: '/api/v1/keys/vault',
    scopes: ['keys'],
    safeToRepeat: false,
  },
  startDirectSignIn: {
    method: 'POST',
    path: '/api/v1/sign-in',
    scopes: undefined,
    safeToRepeat: false,
  },
} as const;
