import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm'

const SUPABASE_URL = 'https://mxvvynnaljmhzxrgsqzc.supabase.co'
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im14dnZ5bm5hbGptaHp4cmdzcXpjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkxNTc3NTMsImV4cCI6MjA5NDczMzc1M30.0RlMKM1ulQ_3CC4u_9EJc-Hymsoz3ZtC1m2-fglU2eo'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)