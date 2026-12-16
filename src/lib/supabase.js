import { createClient } from '@supabase/supabase-js';

const url = 'https://jpapaabbgfbocivqaryl.supabase.co';
const key = 'sb_publishable_WuJQRjzeRVGSinS2e28W9Q_92bk2oD0';
export const supabase = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });