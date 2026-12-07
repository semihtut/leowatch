import { useEffect, useState } from 'react';

/** Raw items from /data/news.json; a missing or broken file means no news, not an error. */
export function useNews() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/data/news.json?t=${Date.now()}`)
      .then((response) => (response.ok ? response.json() : []))
      .catch(() => [])
      .then((json) => {
        if (!cancelled) setItems(Array.isArray(json) ? json : []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return items;
}
