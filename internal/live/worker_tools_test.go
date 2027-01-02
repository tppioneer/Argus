package live

import (
	"fmt"
	"net/http"
)

func emitWorkerReply(w http.ResponseWriter, n int32, tool string, args object, msg string) {
	w.Header().Set("Content-Type", "text/event-stream")
	emit := func(name string, data object) {
		data["type"] = name
		fmt.Fprintf(w, "event: %s\ndata: %s\n\n", name, encode(data))
	}
	resp := object{"id": fmt.Sprint("resp_", n), "status": "in_progress", "output": []object{}}
	emit("response.created", object{"response": resp})
	item := object{}
	if tool != "" {
		item = object{"type": "function_call", "name": tool, "call_id": fmt.Sprint("call_", n), "arguments": string(encode(args))}
	} else {
		item = object{"type": "message", "role": "assistant", "id": "msg_5", "content": []object{}}
		emit("response.output_item.added", object{"output_index": 0, "item": item})
		emit("response.output_text.delta", object{"item_id": "msg_5", "output_index": 0, "content_index": 0, "delta": msg})
		item["content"] = []object{{"type": "output_text", "text": msg}}
	}
	emit("response.output_item.done", object{"output_index": 0, "item": item})
	resp["output"] = []object{item}
	resp["status"] = "completed"
	emit("response.completed", object{"response": resp})
}
