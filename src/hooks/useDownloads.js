import { useEffect, useState } from 'react';

export default function useDownloads() {
  const [jobs, setJobs] = useState([]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onDownloadsChanged) return undefined;
    let active = true;
    let received = false;
    const unsubscribe = api.onDownloadsChanged((next) => {
      received = true;
      setJobs(next);
    });
    api.listDownloads().then((next) => {
      if (active && !received) setJobs(next);
    }).catch((err) => console.error('Could not load downloads', err));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return jobs;
}