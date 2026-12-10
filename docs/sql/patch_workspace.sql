-- Incremental JSONB patch RPC for public.workspaces
-- Reduces write payload from ~5 MB to a few hundred bytes per command.
-- Run once in Supabase Dashboard -> SQL Editor.

CREATE OR REPLACE FUNCTION public.patch_workspace(
  p_id text,
  p_expected_version int,
  p_patch jsonb
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_data jsonb;
  v_new_version int;
  v_key text;
  v_val jsonb;
  v_arr jsonb;
  v_remove jsonb;
  v_upsert jsonb;
BEGIN
  SELECT data INTO v_data
  FROM public.workspaces
  WHERE id = p_id AND version = p_expected_version
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF p_patch ? 'set' THEN
    FOR v_key, v_val IN SELECT key, value FROM jsonb_each(p_patch->'set') LOOP
      v_data := jsonb_set(v_data, ARRAY[v_key], v_val, true);
    END LOOP;
  END IF;

  IF p_patch ? 'unset' THEN
    FOR v_key IN SELECT jsonb_array_elements_text(p_patch->'unset') LOOP
      v_data := v_data - v_key;
    END LOOP;
  END IF;

  IF p_patch ? 'arrays' THEN
    FOR v_key, v_val IN SELECT key, value FROM jsonb_each(p_patch->'arrays') LOOP
      v_arr := COALESCE(v_data->v_key, '[]'::jsonb);
      v_remove := COALESCE(v_val->'remove', '[]'::jsonb);
      v_upsert := COALESCE(v_val->'upsert', '[]'::jsonb);

      WITH upsert_map AS (
        SELECT elem->>'id' AS id, elem
        FROM jsonb_array_elements(v_upsert) AS elem
      ),
      replaced AS (
        SELECT COALESCE(u.elem, elem) AS item
        FROM jsonb_array_elements(v_arr) AS elem
        LEFT JOIN upsert_map u ON u.id = elem->>'id'
        WHERE NOT (v_remove ? (elem->>'id'))
      ),
      appended AS (
        SELECT u.elem AS item
        FROM upsert_map u
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(v_arr) AS elem
          WHERE (elem->>'id') = u.id AND NOT (v_remove ? (elem->>'id'))
        )
      )
      SELECT COALESCE(jsonb_agg(item), '[]'::jsonb)
      INTO v_arr
      FROM (
        SELECT item FROM replaced
        UNION ALL
        SELECT item FROM appended
      ) t;

      v_data := jsonb_set(v_data, ARRAY[v_key], v_arr, true);
    END LOOP;
  END IF;

  UPDATE public.workspaces
  SET data = v_data,
      version = p_expected_version + 1,
      updated_at = now()
  WHERE id = p_id AND version = p_expected_version
  RETURNING version INTO v_new_version;

  RETURN v_new_version;
END;
$$;

REVOKE ALL ON FUNCTION public.patch_workspace(text, int, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.patch_workspace(text, int, jsonb) TO service_role;
