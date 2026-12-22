// Package profiletest is used only by Go tests and the isolated Windows verifier.
package profiletest

import (
	"database/sql"
	"errors"
	"path/filepath"
)

// Seed takes a freshly created .74 live database with its default project.
// A second project represents existing history from another local checkout.
func Seed(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var dir string
	if err = tx.QueryRow(`SELECT directory FROM live_projects WHERE
 (SELECT user_version FROM pragma_user_version)=9 AND
 (SELECT count(*) FROM live_projects)=1 AND NOT EXISTS(SELECT 1 FROM live_sessions)`).Scan(&dir); err != nil {
		return err
	}
	if _, err = tx.Exec("INSERT INTO live_projects VALUES('p2',?,'fixture-project')", filepath.Join(filepath.Dir(dir), "other")); err != nil {
		return err
	}
	_, err = tx.Exec(`
 UPDATE agent_preferences SET data='{"DisplayName":"Argus Team","OpenModel":"local/sample"}';
 UPDATE model_pool SET models='["local/sample"]';
 INSERT INTO live_events(session) VALUES('s1'),('s2');
 INSERT INTO live_sessions
 SELECT 's1',json_object('ID','s1','Title','Search','Directory',directory,'ProjectID',id,
 'State','offline','Profile','codex','Thread','thread-1','TaskID','t1','BatchID','b1',
 'Changes',json('[{"ExecutionID":"e1","Path":"search.js","Exit":0,"State":"verified","Output":"Search OK"}]'),
 'Decisions',json('[{"ID":"d1","ExecutionID":"e1","Kind":"question","State":"delivered","Questions":[{"ID":"answer","Question":"Where?"}],"Answers":{"answer":"original view"}}]'),
 'Ship',json('{"Execution":"e1","Stage":"done","Commit":"abc1234","Push":"fix/search","MR":"review/108"}')),1
 FROM live_projects WHERE id!='p2';
 INSERT INTO live_sessions SELECT 's2',json_object('ID','s2','Directory',directory,'Title','History',
 'ProjectID',id,'Thread','thread-2','Profile','local-index','Imported',json('true'),'State','offline'),2 FROM live_projects WHERE id='p2';
 INSERT INTO live_items VALUES
 ('s1',0,'{"ID":"m1","Role":"user","State":"complete","ExecutionID":"e1","Text":"Restore filters"}'),
 ('s1',1,'{"ID":"m2","Role":"assistant","State":"complete","ExecutionID":"e1","Text":"Restored"}'),
 ('s2',0,'{"ID":"m3","Role":"user","State":"complete","Text":"Previous notes"}');
 INSERT INTO executions SELECT 'e1',id,'s1','t1','m1','verified',2 FROM live_projects WHERE id!='p2';
 INSERT INTO decisions SELECT 'd1','e1','s1','question',2,'review','delivered',json_extract(data,'$.Decisions[0]') FROM live_sessions WHERE id='s1';
 INSERT INTO execution_results VALUES('e1','r1','{"ExecutionID":"e1","ResultID":"r1","SessionID":"s1","Outcome":"verified","Check":"passed","Exit":0,"Path":"search.js"}');
 INSERT INTO receipt_events(event_id,kind,aggregate_id,revision,execution_id,state,occurred_at)
 VALUES('event1','ResultRecorded','r1',1,'e1','verified','2026-01-01T00:00:00Z');
 INSERT INTO project_bots SELECT 'bot1',id,1,json_object('ID','bot1','ProjectID',id,'Name','Review','Revision',1) FROM live_projects WHERE id!='p2';
 INSERT INTO bot_batches SELECT 'b1','bot1',1,json_object('ID','b1','BotID','bot1','ProjectID',project,'Revision',1,'State','done','Sources',json('["#1055 Search"]'),
 'Tasks',json('[{"ID":"t1","Title":"Restore","State":"verified","SessionID":"s1","ExecutionID":"e1","ResultID":"r1","Sources":[1],"Checks":["filter"],"ScopeRevision":1,"ScopeCount":1}]')) FROM project_bots WHERE id='bot1';
 INSERT INTO bot_revisions SELECT id,revision,data FROM bot_batches;
 `)
	if err != nil {
		return err
	}
	return tx.Commit()
}

// Verify joins the original task to the session, decision, result and delivery.
// Only the aggregate result is emitted by the standalone verifier.
func Verify(db *sql.DB) error {
	var valid bool
	err := db.QueryRow(`SELECT
 (SELECT count(*) FROM live_sessions)=2 AND (SELECT count(*) FROM live_items)=3
 AND (SELECT count(*) FROM live_events)=2
 AND (SELECT json_extract(data,'$.DisplayName') FROM agent_preferences)='Argus Team'
 AND (SELECT json_extract(models,'$[0]') FROM model_pool)='local/sample'
 AND EXISTS (SELECT 1 FROM live_sessions s JOIN live_projects p ON p.id=json_extract(s.data,'$.ProjectID')
 WHERE s.id='s2' AND p.id='p2' AND json_extract(s.data,'$.Thread')='thread-2')
 AND EXISTS (
 SELECT 1 FROM bot_batches b JOIN project_bots bot ON bot.id=b.bot
 JOIN live_sessions s ON s.id=json_extract(b.data,'$.Tasks[0].SessionID')
 JOIN executions e ON e.session_id=s.id AND e.project_id=bot.project AND e.task_id=json_extract(b.data,'$.Tasks[0].ID')
 JOIN live_items m ON m.session=s.id AND m.position=1
 JOIN decisions d ON d.execution_id=e.execution_id AND d.session_id=s.id
 JOIN execution_results r ON r.execution_id=e.execution_id AND r.result_id=json_extract(b.data,'$.Tasks[0].ResultID')
 JOIN receipt_events v ON v.aggregate_id=r.result_id AND v.execution_id=e.execution_id
 WHERE b.id='b1' AND json_extract(b.data,'$.Sources[0]')='#1055 Search'
 AND json_extract(s.data,'$.ProjectID')=bot.project AND json_extract(s.data,'$.Thread')='thread-1'
 AND json_extract(m.data,'$.Text')='Restored'
 AND json_extract(d.data,'$.Answers.answer')='original view'
 AND json_extract(s.data,'$.Changes[0].Output')='Search OK'
 AND json_extract(r.data,'$.Check')='passed' AND json_extract(r.data,'$.Exit')=0
 AND json_extract(s.data,'$.Ship.MR')='review/108' AND json_extract(s.data,'$.Ship.Commit')='abc1234'
 )`).Scan(&valid)
	if err != nil {
		return err
	}
	if !valid {
		return errors.New("live rehearsal records do not match")
	}
	return nil
}
