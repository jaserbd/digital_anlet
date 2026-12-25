import { createContext } from 'react';

/** True inside a sub-page that holds one section: it can't be collapsed (that would leave an empty
 * page), and an earlier remembered collapse is ignored. */
export const SingleSectionContext = createContext(false);
