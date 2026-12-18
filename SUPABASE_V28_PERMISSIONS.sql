-- Ex-Rec V28 additive permissions repair.
-- Run once in Supabase Dashboard > SQL Editor if you have not already
-- granted these table permissions. RLS remains enabled and policies still
-- decide which authenticated user can read or modify each row.

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.exrec_businesses TO authenticated;

GRANT INSERT
  ON TABLE public.exrec_pending_registrations TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.exrec_pending_registrations TO authenticated;

-- Do not disable RLS and do not expose the service_role key in the website.
