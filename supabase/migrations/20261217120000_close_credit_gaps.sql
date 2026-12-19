-- Only the server (service role) may finish a paid run. Signed-in users kept EXECUTE because the
-- earlier REVOKE (20260505091313) named only PUBLIC and anon.
REVOKE EXECUTE ON FUNCTION public.complete_tool_run(uuid, uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_tool_run(uuid, uuid, boolean, text) TO service_role;
NOTIFY pgrst, 'reload schema';