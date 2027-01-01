package performance

import (
	"io"
	"os"
	"os/exec"
	"testing"
	"time"
)

func TestManagedProcess(t *testing.T) {
	if os.Getenv("ARGUS_DIAGNOSTICS_CHILD") == "yes" {
		io.Copy(io.Discard, os.Stdin)
		return
	}
	c := collector{}
	s := newSampler(1)
	cmd := exec.Command(os.Args[0], "-test.run=^TestManagedProcess$")
	cmd.Env = append(os.Environ(), "ARGUS_DIAGNOSTICS_CHILD=yes")
	input, err := cmd.StdinPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err = cmd.Start(); err != nil {
		t.Fatal(err)
	}
	defer input.Close()
	untrack := Track(cmd.Process.Pid, MCP)
	defer untrack()
	sample := func() Sample {
		return s.sample(time.Now(), "tick", "background", &Activity{}, c.processes(s.previous), true)
	}
	active := sample()
	if len(active.Groups) == 0 || active.Groups[0].PrivateBytes == 0 || active.Groups[0].Handles == 0 || active.Groups[6].Started != 1 {
		t.Fatalf("host and managed child: %+v", active.Groups)
	}
	input.Close()
	if err := cmd.Wait(); err != nil {
		t.Fatal(err)
	}
	untrack()
	end := sample()
	if end.Groups[6].Exited != 1 || end.Groups[6].Count != 0 {
		t.Fatal("child exit")
	}
	t.Logf("private=%d working=%d handles=%d threads=%d", active.Groups[0].PrivateBytes, active.Groups[0].WorkingSet, active.Groups[0].Handles, active.Groups[0].Threads)
}
