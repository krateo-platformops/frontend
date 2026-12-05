set -u
cd "$1"
C=src/components/Agentiko
run() { npx vitest run $C/llmCredit.test.ts $C/CreditNotice.rail.test.tsx $C/creditFailedTurn.test.tsx $C/useLlmCredit.test.tsx 2>&1 | grep "Test Files\|Tests  "; }
mut() { python3 - "$1" "$2" "$3" <<'PY'
import sys
p,a,b=sys.argv[1:]
s=open(p).read(); assert a in s,a; open(p,'w').write(s.replace(a,b,1))
PY
}
echo "BASE"; run
echo "M1 flat body accepted"; mut $C/llmCredit.ts "const status = asRecord(asRecord(body)?.status)" "const status = asRecord(asRecord(body)?.status) ?? asRecord(body)"; run; git checkout -q $C/llmCredit.ts
echo "M2 Send not held"; mut $C/AgentikoRail.tsx "disabled={!reachable || creditHold || !draft.trim() || voiceBusy}" "disabled={!reachable || !draft.trim() || voiceBusy}"; run; git checkout -q $C/AgentikoRail.tsx
echo "M3 no re-read on failed turn"; mut $C/AgentikoProvider.tsx "        requestCreditRefresh()
" ""; run; git checkout -q $C/AgentikoProvider.tsx
echo "M4 textarea disabled while held"; mut $C/AgentikoRail.tsx "disabled={!reachable}
                  onChange" "disabled={!reachable || creditHold}
                  onChange"; run; git checkout -q $C/AgentikoRail.tsx
git status --short
