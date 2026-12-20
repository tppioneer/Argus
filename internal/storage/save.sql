-- Single-writer demo checkpoint. All statements run in the caller's transaction.
DELETE FROM mock_projects;
DELETE FROM mock_receipts;
INSERT OR REPLACE INTO mock_runtime(id,seq,serial,codex,clocks,extensions)
 SELECT 1, doc ->> '$.snapshot.seq',doc ->> '$.serial',doc -> '$.snapshot.codex',doc -> '$.clocks',
        json_remove(doc -> '$.snapshot','$.seq','$.version','$.mode','$.codex','$.projects','$.sessions')
 FROM incoming;

INSERT INTO mock_projects(id,position,data)
 SELECT p.value ->> '$.id',p.key,p.value FROM incoming,json_each(doc,'$.snapshot.projects') p;
INSERT INTO mock_sessions(id,project_id,thread_id,position,data)
 SELECT s.value ->> '$.id',s.value ->> '$.projectId',s.value ->> '$.threadId',s.key,
        json_remove(s.value,'$.messages','$.reports','$.outcomes')
 FROM incoming,json_each(doc,'$.snapshot.sessions') s;

INSERT INTO mock_messages(id,session_id,position,data)
 SELECT m.value ->> '$.id',s.value ->> '$.id',m.key,m.value
 FROM incoming,json_each(doc,'$.snapshot.sessions') s,json_each(s.value,'$.messages') m;
INSERT INTO mock_reports(id,session_id,version,data)
 SELECT r.value ->> '$.id',s.value ->> '$.id',r.value ->> '$.version',r.value
 FROM incoming,json_each(doc,'$.snapshot.sessions') s,json_each(s.value,'$.reports') r;
INSERT INTO mock_outcomes(turn_id,session_id,report_id,position,data)
 SELECT o.value ->> '$.turnId',s.value ->> '$.id',o.value ->> '$.reportId',o.key,o.value
 FROM incoming,json_each(doc,'$.snapshot.sessions') s,json_each(s.value,'$.outcomes') o;
INSERT INTO mock_receipts(command_id,position,data)
 SELECT c.value ->> '$[0]',c.key,c.value -> '$[1]' FROM incoming,json_each(doc,'$.commands') c;
DELETE FROM incoming;
