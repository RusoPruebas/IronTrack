import { useEffect, useState } from 'react';
import { friendsApi, FriendsOverview as BaseOverview, InboxItem, Me } from '../../utils/friendsApi';

export type FriendsOverview = BaseOverview & { inbox: InboxItem[] };

const INBOX_SEEN_KEY = 'irontrack_inbox_seen';

/** Reacciones/comentarios a tus entrenos que aún no has visto */
export function unseenInbox(o: FriendsOverview | null): number {
  if (!o) return 0;
  let seen = 0;
  try {
    seen = Number(localStorage.getItem(INBOX_SEEN_KEY) || 0);
  } catch {
    seen = 0;
  }
  return o.inbox.filter((i) => new Date(i.at).getTime() > seen).length;
}

export function markInboxSeen() {
  try {
    localStorage.setItem(INBOX_SEEN_KEY, String(Date.now()));
  } catch {
    /* nada */
  }
  emit();
}

// Estado compartido de "Amigos" (lo usa la pestaña y el aviso global de retos)
let cache: FriendsOverview | null = null;
let inflight: Promise<FriendsOverview | null> | null = null;
const subs = new Set<(o: FriendsOverview | null) => void>();

function emit() {
  subs.forEach((f) => f(cache ? { ...cache } : null));
}

friendsApi.subscribe((me) => {
  if (!me) {
    cache = null;
    emit();
  }
});

export function refreshOverview(): Promise<FriendsOverview | null> {
  if (!friendsApi.isLoggedIn()) return Promise.resolve(null);
  if (inflight) return inflight;
  inflight = Promise.all([friendsApi.overview(), friendsApi.inbox().catch(() => [] as InboxItem[])])
    .then(([o, inbox]) => {
      cache = { ...o, inbox: inbox || [] };
      emit();
      return cache;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useOverview(): FriendsOverview | null {
  const [o, setO] = useState<FriendsOverview | null>(cache);
  useEffect(() => {
    subs.add(setO);
    setO(cache);
    return () => {
      subs.delete(setO);
    };
  }, []);
  return o;
}

export function useMe(): Me | null {
  const [me, setMe] = useState<Me | null>(() => friendsApi.getMe());
  useEffect(() => friendsApi.subscribe(setMe), []);
  return me;
}
