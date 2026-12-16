REVOKE INSERT, UPDATE ON public.user_device_sessions FROM authenticated;

DROP POLICY "Users can register own device sessions"
  ON public.user_device_sessions;
DROP POLICY "Users can update own device sessions"
  ON public.user_device_sessions;

CREATE OR REPLACE FUNCTION public.rpc_register_device_session(p_device_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_active_devices integer;
BEGIN
  IF v_user_id IS NULL OR p_device_id IS NULL THEN
    RETURN false;
  END IF;

  PERFORM 1
  FROM public.profiles
  WHERE id = v_user_id
    AND is_active = true
    AND role IN ('owner', 'admin')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  DELETE FROM public.user_device_sessions
  WHERE user_id = v_user_id
    AND (
      last_seen_at < now() - interval '2 minutes'
      OR last_seen_at > now()
    );

  IF EXISTS (
    SELECT 1
    FROM public.user_device_sessions
    WHERE user_id = v_user_id
      AND device_id = p_device_id
  ) THEN
    UPDATE public.user_device_sessions
    SET last_seen_at = now()
    WHERE user_id = v_user_id
      AND device_id = p_device_id;
    RETURN true;
  END IF;

  SELECT count(*)
  INTO v_active_devices
  FROM public.user_device_sessions
  WHERE user_id = v_user_id
    AND last_seen_at >= now() - interval '2 minutes'
    AND last_seen_at <= now();

  IF v_active_devices >= 2 THEN
    RETURN false;
  END IF;

  INSERT INTO public.user_device_sessions (user_id, device_id, last_seen_at)
  VALUES (v_user_id, p_device_id, now())
  ON CONFLICT (user_id, device_id)
  DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_register_device_session(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_register_device_session(uuid)
  TO authenticated;
