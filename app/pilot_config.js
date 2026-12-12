/**
 * Хмарний облік пілоту (Supabase). Порожні значення = хмару вимкнено,
 * застосунок працює як раніше: дані лише на пристрої + експорт файлу.
 * anonKey — публічний ключ (anon / publishable); захист дають правила RLS у supabase/schema.sql.
 * НІКОЛИ не вставляй сюди service_role / secret ключ.
 */
// Офіційні домени AXON (той самий список, що в origin_guard.js). На чужому домені (клон сайту)
// хмару вимкнено: копія не може користуватися нашою базою й обманювати учнів формою входу.
export const OFFICIAL_HOSTS = /^(axonnmt\.com|www\.axonnmt\.com|([a-z0-9-]+\.)?axonnmt\.pages\.dev|([a-z0-9-]+\.)?axon-nmt\.pages\.dev|sazexs888\.github\.io|localhost|127\.0\.0\.1|\[::1\])$/i;
const currentHost = typeof location === 'undefined' ? '' : (location.hostname || '');
export const IS_OFFICIAL_ORIGIN = currentHost === '' || OFFICIAL_HOSTS.test(currentHost);

const CLOUD = {
  supabaseUrl: 'https://pljvqefqwiqkhwtcwgsu.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBsanZxZWZxd2lxa2h3dGN3Z3N1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1Njg3NzUsImV4cCI6MjExMTE0NDc3NX0.ONl9FXloQ8eJcvNz604tqPEXEFyLzeLq9HviQ-A3lKc',
};

export const PILOT_CLOUD = IS_OFFICIAL_ORIGIN ? CLOUD : {supabaseUrl: '', anonKey: ''};
