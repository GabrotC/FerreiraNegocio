import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://ixqauzdplnxyvyjrqiwk.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_JgADrazo9D15rr3YwI-8sQ_PmJal_r2';

export const errorConfiguracion = '';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);