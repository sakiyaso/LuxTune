import { useState, useEffect } from 'react';
import { getLibraryState, subscribeLibraryState } from '../utils/libraryStore';

export default function useLibraryStore() {
  const [state, setState] = useState(getLibraryState);

  useEffect(() => {
    setState(getLibraryState());
    return subscribeLibraryState(setState);
  }, []);

  return state;
}