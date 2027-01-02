import { createContext } from 'react';

// Lets any TrackList reach the player's queue without passing props through each view.
export const QueueActionsContext = createContext(null);