import { useEffect, useState } from 'react';
import { friendsApi, FriendsOverview, Me } from '../../utils/friendsApi';

// Estado compartido de "Amigos" (lo usa la pestaña y el aviso global de retos)
let cache: FriendsOverview | null = null;
let inflight: Promise<FriendsOverview | null> | null = null;
const subs = new Set<(o: FriendsOverview | null) => void>();

const emit = () => subs.forEach((f) => f(cache));

friendsApi.subscribe((me) => {
  if (!me) {
    cache = null;
    emit();
  }
});

export function refreshOverview(): Promise<FriendsOverview | null> {
  if (!friendsApi.isLoggedIn()) return Promise.resolve(null);
  if (inflight) return inflight;
  inflight = friendsApi
    .overview()
    .then((o) => {
      cache = o;
      emit();
      return o;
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
