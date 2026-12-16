CREATE OR REPLACE FUNCTION public.rpc_login_device_session(p_device_id uuid)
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

  UPDATE public.user_device_sessions
  SET last_seen_at = now()
  WHERE user_id = v_user_id
    AND device_id = p_device_id;

  SELECT count(*)
  INTO v_active_devices
  FROM public.user_device_sessions
  WHERE user_id = v_user_id
    AND last_seen_at >= now() - interval '2 minutes'
    AND last_seen_at <= now();

  WHILE v_active_devices > 2 LOOP
    DELETE FROM public.user_device_sessions
    WHERE user_id = v_user_id
      AND device_id = (
        SELECT device_id
        FROM public.user_device_sessions
        WHERE user_id = v_user_id
          AND device_id <> p_device_id
        ORDER BY last_seen_at ASC, device_id ASC
        LIMIT 1
      );

    SELECT count(*)
    INTO v_active_devices
    FROM public.user_device_sessions
    WHERE user_id = v_user_id
      AND last_seen_at >= now() - interval '2 minutes'
      AND last_seen_at <= now();
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_device_sessions
    WHERE user_id = v_user_id
      AND device_id = p_device_id
  ) THEN
    WHILE v_active_devices >= 2 LOOP
      DELETE FROM public.user_device_sessions
      WHERE user_id = v_user_id
        AND device_id = (
          SELECT device_id
          FROM public.user_device_sessions
          WHERE user_id = v_user_id
          ORDER BY last_seen_at ASC, device_id ASC
          LIMIT 1
        );

      SELECT count(*)
      INTO v_active_devices
      FROM public.user_device_sessions
      WHERE user_id = v_user_id
        AND last_seen_at >= now() - interval '2 minutes'
        AND last_seen_at <= now();
    END LOOP;

    INSERT INTO public.user_device_sessions (user_id, device_id, last_seen_at)
    VALUES (v_user_id, p_device_id, now());
  END IF;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_touch_device_session(p_device_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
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

  UPDATE public.user_device_sessions
  SET last_seen_at = now()
  WHERE user_id = v_user_id
    AND device_id = p_device_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_login_device_session(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_login_device_session(uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_touch_device_session(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_touch_device_session(uuid)
  TO authenticated;
