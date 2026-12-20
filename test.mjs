import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {scan} from './engine.mjs'
import {ledger,inspect,snapshot} from './shift.mjs'
const file='guide/start.md',files=[file,'docs/help.md']
const source='Welcome\n[Help](old/help.md#setup)\n'
test('relative repair and fragment',()=>{
 assert.deepEqual(scan(file,source,files),[{line:2,oldPath:'old/help.md#setup',newPath:'../docs/help.md#setup'}])
})
test('ambiguous destinations require review',()=>{
 assert.equal(scan(file,source,[...files,'other/help.md'])[0].newPath,null)
})
test('ignores external, valid, escaping and fenced links',()=>{
 for(const url of ['https://example.org','../docs/help.md#setup','#top','../../help.md','/help.md']){
 assert.deepEqual(scan(file,'[link]('+url+')',files),[])
 }
 assert.deepEqual(scan(file,'~~~\n'+source+'~~~',files),[])
})
test('reopen database after interrupted review, no duplicate triage or patch',async()=>{
 const path=mkdtempSync(join(tmpdir(),'medic-'))
 let db=ledger(path)
 await assert.rejects(inspect(db,file,source,files,async role=>{
 if(role==='review')throw Error('simulated stop')
 return 'FIX'
 }),/simulated stop/)
 db.close()
 db=ledger(path)
 await inspect(db,file,source,files,async role=>{assert.equal(role,'review');return 'PASS'})
 await inspect(db,file,source,files,async()=>assert.fail('repeated'))
 db.report()
 db.close()
 const events=readFileSync(join(path,'events.jsonl'),'utf8').trim().split('\n').map(row=>JSON.parse(row))
 assert.deepEqual(events.map(r=>r.stage),['triage','review','done'])
 assert.match(readFileSync(join(path,events[2].detail.patch),'utf8'),/\+\[Help\]\(\.\.\/docs\/help.md#setup\)/)
})
test('review veto blocks patch',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'veto-'))
 const db=ledger(dir)
 await inspect(db,file,source,files,async role=>role==='triage'?'FIX':'HOLD')
 db.report()
 db.close()
 assert.match(readFileSync(join(dir,'morning.md'),'utf8'),/0 proposed repairs/)
})

test('read only tracked files from the Git index',()=>{
 const index=snapshot()
 assert.ok(index.has('examples/handbook.md'))
 assert.ok(index.has('docs/onboarding.md'))
 assert.equal(index.has('runs/state.sqlite'),false)
})
test('verify the uninterrupted shift and separate crash evidence',()=>{
 const events=name=>readFileSync('evidence/'+name+'.jsonl','utf8').trim().split(/\r?\n/).map(row=>JSON.parse(row))
 const rows=events('night-shift')
 assert.equal(rows[0].stage,'start')
 assert.equal(rows.at(-1).stage,'end')
 assert.equal(rows.at(-1).job,rows[0].job)
 assert.ok(Date.parse(rows.at(-1).at)-Date.parse(rows[0].at)>=21600000)
 assert.equal(rows.filter(r=>r.stage==='scan').length,73)
 assert.equal(rows.filter(r=>r.stage==='error').length,0)
 for(let i=1;i<rows.length;i++){
  const gap=Date.parse(rows[i].at)-Date.parse(rows[i-1].at)
  assert.ok(gap>=0 && gap<360000)
 }
 assert.deepEqual(events('recovery').map(r=>r.stage),['start','triage','start','review','done','scan','end'])
})
