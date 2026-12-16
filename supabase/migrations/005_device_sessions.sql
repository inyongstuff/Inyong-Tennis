CREATE TABLE public.user_device_sessions (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_id uuid NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, device_id)
);

CREATE INDEX idx_user_device_sessions_last_seen
  ON public.user_device_sessions(last_seen_at DESC);

ALTER TABLE public.user_device_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.user_device_sessions TO authenticated;

CREATE POLICY "Users can view own device sessions"
  ON public.user_device_sessions FOR SELECT
  USING (user_id = auth.uid() AND public.is_active_staff());

CREATE POLICY "Owners can view all device sessions"
  ON public.user_device_sessions FOR SELECT
  USING (public.is_owner());

CREATE POLICY "Users can register own device sessions"
  ON public.user_device_sessions FOR INSERT
  WITH CHECK (user_id = auth.uid() AND public.is_active_staff());

CREATE POLICY "Users can update own device sessions"
  ON public.user_device_sessions FOR UPDATE
  USING (user_id = auth.uid() AND public.is_active_staff())
  WITH CHECK (user_id = auth.uid() AND public.is_active_staff());

CREATE POLICY "Users can delete own device sessions"
  ON public.user_device_sessions FOR DELETE
  USING (user_id = auth.uid() AND public.is_active_staff());
