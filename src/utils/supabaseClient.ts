import { createClient } from '@supabase/supabase-js';

// Proyecto Supabase "IronTrack".
// La clave "publishable" es pública por diseño (va dentro de la app); la seguridad
// la ponen las políticas RLS y las funciones de la base de datos.
// Se pueden sobrescribir con VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en un .env
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://rwxaeutxynbbtdgxtmur.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_CZUCTcA7dXzIMkbyqJhnRA_tDQ6eIrx';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
