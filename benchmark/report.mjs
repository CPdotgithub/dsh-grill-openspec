// Offline report. No model, account or project access.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {cases} from './cases.mjs'

const path=process.argv[2] || '.cache/flash-results.jsonl'
const all=readFileSync(path,'utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s))
const results=[]
for(const mode of ['off','low','high','max']){
  const rows=all.filter(r=>r.effort===mode).sort((a,b)=>a.ms-b.ms)
  if (!rows.length) continue
  assert.deepEqual(rows.map(r=>r.id).sort(),cases.map(t=>t.id))
  const n=rows.length
  const count=fn=>rows.filter(fn).length
  const sum=key=>rows.reduce((s,r)=>s+(r[key]||0),0)
  results.push({mode,n,p50:(rows[21].ms+rows[22].ms)/2,p95:rows[Math.ceil(n*.95)-1].ms,
    avgMs:Math.round(sum('ms')/n),meanOut:Math.round(sum('out')/n),total:sum('tokens'),
    reasoning:count(r=>r.thought),errors:count(r=>r.error),proposed:count(r=>r.id===r.proposed),
    selected:count(r=>r.id===r.selected),both:count(r=>r.keep),changed:count(r=>r.changed),pass:count(r=>r.usable)})
}
console.table(results)
