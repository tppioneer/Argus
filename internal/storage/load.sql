-- Reapply JSON affinity after each scalar subquery, before nesting its array.
SELECT json_object(
 'serial',serial,
 'clocks',json(clocks),
 'commands',json((SELECT json_group_array(json_array(command_id,json(data)) ORDER BY position) FROM mock_receipts)),
 'snapshot',json_set(extensions,
   '$.version',1,'$.mode','mock','$.seq',seq,'$.codex',json(codex),
   '$.projects',json((SELECT json_group_array(json(data) ORDER BY position) FROM mock_projects)),
   '$.sessions',json((SELECT json_group_array(json_set(s.data,
      '$.messages',json((SELECT json_group_array(json(data) ORDER BY position) FROM mock_messages WHERE session_id=s.id)),
      '$.reports',json((SELECT json_group_array(json(data) ORDER BY version) FROM mock_reports WHERE session_id=s.id)),
      '$.outcomes',json((SELECT json_group_array(json(data) ORDER BY position) FROM mock_outcomes WHERE session_id=s.id))
   ) ORDER BY s.position) FROM mock_sessions s))
 )
) FROM mock_runtime WHERE id=1;
