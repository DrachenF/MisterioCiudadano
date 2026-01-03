import { useEffect, useState } from 'react';

const STORAGE_KEY = 'misterio-player';

export function saveLocalSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearLocalSession() {
  localStorage.removeItem(STORAGE_KEY);
}

export default function useLocalPlayer() {
  const [session, setSession] = useState(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  });

  useEffect(() => {
    if (session) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  }, [session]);

  return [session, setSession];
}
