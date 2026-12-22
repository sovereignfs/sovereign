'use client';

import { createContext } from 'react';

/** The sidebar's cookie as the server read it, for the frame inside whichever screen is shown. An app's own layout passes it straight. */
export const SidebarCookie = createContext<string | undefined>(undefined);
