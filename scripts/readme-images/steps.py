# Writes the capture steps for the README's reply and show images to the path given.
import json, sys
reply_md = """**Root cause**
The `token-sync` job ran at 18:03Z, but 3 of 12 pods kept the old secret, so `api-gateway` returned 504s for 9 minutes.

**What changed**
`deploy/sync.ts` now restarts the pods after the secret rotates: 2 files, +41 −6, and 38 tests pass.

**Not verified**
The restart path is untested against a node drain.

```bash
kubectl rollout status deploy/api-gateway --timeout=120s
```

Which should I do next?

1. **Run the drain test on staging** — 10 minutes, read-only [recommended]
2. Ship now and watch the 504 rate
3. Hold until Monday's change window"""
show = {
  "title": "Rollout · api-gateway v2.14",
  "blocks": [
    {"type": "banner", "title": "api-gateway · 9 of 12 pods on v2.14", "lines": ["{measure:75%} rolled · {ok:0 errors} · p95 {measure:182ms} against a {range:300ms} target"]},
    {"type": "phases", "steps": [{"name": "Preflight", "status": "complete"}, {"name": "Canary", "status": "complete"}, {"name": "Rollout", "status": "current"}, {"name": "Verify", "status": "locked"}]},
    {"type": "table", "title": "Regions", "header": ["REGION", "PODS", "STATE", "CPU"],
     "rows": [["{id:use1}", "4/4", {"segments": [{"value": 4, "kind": "ok"}], "max": 4}, {"gauge": 41, "max": 100, "target": 80}],
              ["{id:euc1}", "3/4", {"segments": [{"value": 3, "kind": "ok"}, {"value": 1, "kind": "active"}], "max": 4}, {"gauge": 66, "max": 100, "target": 80}],
              ["{id:apse2}", "2/4", {"segments": [{"value": 2, "kind": "ok"}, {"value": 1, "kind": "active"}, {"value": 1, "kind": "bad"}], "max": 4}, {"gauge": 88, "max": 100, "target": 80}]],
     "footer": ["{heading:total}", "{heading:9/12}", {"gauge": 9, "max": 12}, ""]},
    {"type": "timeline", "title": "Today", "low": "2026-12-07T16:00:00Z", "high": "2026-12-07T19:00:00Z",
     "marks": [{"at": "2026-12-07T16:20:00Z", "kind": "point", "label": "canary"}, {"at": "2026-12-07T17:40:00Z", "kind": "highlight", "label": "rollout start"}, {"at": "2026-12-07T17:46:00Z", "kind": "error", "label": "apse2 pod crash"}, {"at": "2026-12-07T17:52:00Z", "kind": "active", "label": "retry"}]},
    {"type": "kv", "title": "Still open", "rows": [["{id:apse2-7f}", "{bad:CrashLoopBackOff} · OOM at 512Mi"], ["next", "raise the memory limit, then resume · {warn:needs your yes}"]]}
  ]
}
steps = [
  {"send": "\x1b[200~Reply with exactly the following markdown and nothing else, no preamble:\n\n" + reply_md + "\x1b[201~", "wait": r"Monday's change window", "settle": 6, "snap": "reply"},
  {"send": "\x1b[200~Call the stainedglass show tool exactly once with this input, unchanged, then reply with just the word: done.\n\n" + json.dumps(show) + "\x1b[201~", "wait": r"Still open", "settle": 10, "snap": "show"},
]
json.dump(steps, open(sys.argv[1], "w"))
