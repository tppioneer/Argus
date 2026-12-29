"""Use PERF-07's real CLI loopback with a synthetic compaction record.
Run this file from either checkout. Only the disposable test profile is modified.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

base = Path(__file__).resolve().parents[1] / "perf-07"
with tempfile.TemporaryDirectory() as work:
    fixture = (base / "latency_test.go.in").read_text()
    fixture = fixture[:fixture.index('\trestart("index-long")')] + r"""
    for _, sample := range []string{"plain","compact"} {
        if sample=="compact" {
            // Insert a model-context checkpoint in the final completed turn of this closed fixture.
            matches:=0; s.mu.Lock(); thread:=s.sessions[id].Thread; s.mu.Unlock()
            check(filepath.Walk(home+"/sessions",func(path string, info os.FileInfo, err error) error {
                if err!=nil || !strings.HasSuffix(path,"-"+thread+".jsonl"){return err}
                raw,err:=os.ReadFile(path)
                if err!=nil{return err}
                lines:=strings.Split(string(raw),"\n")
                for i:=len(lines)-1;i>=0;i-- {
                    if !strings.Contains(lines[i],`"type":"task_complete"`){continue}
                    matches++
                    var event struct{Timestamp string}
                    check(json.Unmarshal([]byte(lines[i]),&event))
                    checkpoint:=object{"timestamp":event.Timestamp,"type":"compacted","payload":object{"message":"test summary","replacement_history":[]object{}}}
                    lines[i]=string(encode(checkpoint))+"\n"+lines[i]
                    return os.WriteFile(path,[]byte(strings.Join(lines,"\n")),0600)
                }
                return nil
            }))
            if matches!=1 {t.Fatal(matches)}
        }
        for j:=0;j<3;j++ {
            run(sample+"-resume","resume",id)
            run(sample+"-first","send",id)
            for k:=0;k<4;k++ {run(sample+"-warm","send",id)}
            closeOne(id)
        }
    }
}
"""
    fixture = fixture.replace('"fmt"', '"fmt";"encoding/json"')
    name = Path(work) / "latency_test.go.in"
    name.write_text(fixture)
    runner = shutil.copyfile(base / "measure.py", Path(work) / "measure.py")
    subprocess.run([sys.executable, runner], check=True)
