import {DatabaseSync} from 'node:sqlite'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import {scan,repair} from './engine.mjs'
import {decide} from './quickstart.ts'
import {pathToFileURL} from 'node:url'

const hash=s=>createHash('sha256').update(s).digest('hex')
const gitExecutable=process.platform==='win32' ? 'C:/Program Files/Git/cmd/git.exe' : '/usr/bin/git'
const git=(...args)=>execFileSync(gitExecutable,args,{encoding:'utf8',maxBuffer:16*1024*1024})
export function snapshot(){
 const files=new Map()
 for(const record of git('ls-files','--stage','-z').split('\0')){
  const m=/^100(?:644|755) ([a-f0-9]+) 0\t([\w. /-]+)$/.exec(record)
  if(m) files.set(m[2],m[1])
 }
 return files
}
export function ledger(dir){
 mkdirSync(dir,{recursive:true})
 const db=new DatabaseSync(dir+'/state.sqlite')
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at TEXT, job TEXT, stage TEXT, detail TEXT); CREATE UNIQUE INDEX IF NOT EXISTS once_only ON events(job,stage)')
 function log(job,stage,info){
  db.prepare('INSERT INTO events(at,job,stage,detail) VALUES(?,?,?,?)').run(new Date().toISOString(),job,stage,JSON.stringify(info))
  console.log(new Date().toISOString(),stage,job.slice(0,10))
 }
 function get(job,stage){
  const row=db.prepare('SELECT detail FROM events WHERE job=? AND stage=?').get(job,stage)
  return row && JSON.parse(row.detail)
 }
 function report(){
  const rows=db.prepare('SELECT * FROM events ORDER BY id').all()
  writeFileSync(dir+'/events.jsonl',rows.map(r=>JSON.stringify({...r,detail:JSON.parse(r.detail)})).join('\n')+'\n')
  const items=rows.filter(r=>r.stage==='done').map(r=>JSON.parse(r.detail))
  const n=items.filter(i=>i.patch).length
  const lines=['# NightMedic · Morning report', '',new Date().toISOString()+' UTC snapshot','',n+' proposed repairs · '+(items.length-n)+' need review · '+rows.filter(r=>r.stage==='error').length+' errors','',...items.map(i=>'- '+i.file+' L'+i.line+' · '+i.oldPath+' → '+(i.patch?i.newPath+' ('+i.patch+')':'manual review'))]
  writeFileSync(dir+'/morning.md',lines.join('\n')+'\n')
 }
 return {log,get,report,close:()=>db.close(),dir}
}
export async function inspect(store,file,text,files,judge=decide){
 const issues=scan(file,text,files)
 for(const issue of issues){
  const key=hash(JSON.stringify([file,hash(text),issue]))
  if(store.get(key,'done'))continue
  const input={...issue,exists:Boolean(issue.newPath)}
  let decision=store.get(key,'triage')
  if(!decision){
   decision=await judge('triage',input,key+'-triage')
   store.log(key,'triage',decision)
  }
  let verdict=store.get(key,'review')
  if(!verdict){
   verdict=await judge('review',{...input,decision},key+'-review')
   store.log(key,'review',verdict)
  }
  let patch=null
  if(issue.newPath && decision==='FIX' && verdict==='PASS'){
   const changed=repair(text,issue)
   if(changed!==text && scan(file,changed,files).length===issues.length-1){
    const i=issue.line-1
    const line=s=>s.split('\n')[i]
    patch=key.slice(0,16)+'.diff'
    writeFileSync(store.dir+'/'+patch,['--- a/'+file,'+++ b/'+file,'@@ -'+issue.line+' +'+issue.line+' @@','-'+line(text),'+'+line(changed),''].join('\n'))
   }
  }
  store.log(key,'done',{file,...issue,patch})
 }
 return issues.length
}
async function run(){
 const hours=Number(process.argv[2]??0)
 if(!Number.isFinite(hours)||hours<0||hours>24)throw Error('Expected duration in hours from 0 to 24')
 const store=ledger(hours ? 'runs/night' : 'runs')
 const start=Date.now(),end=start+hours*3600000
 store.log(String(start),'start',{hours})
 try{
  for(;;){
   const tick=String(Date.now())
   try{
    const index=snapshot(),files=[...index.keys()]
    let count=0,issues=0
    for(const [file,oid] of index){
     if(!/\.md$/i.test(file)||Number(git('cat-file','-s',oid))>512000)continue
     const text=git('cat-file','blob',oid)
     issues+=await inspect(store,file,text,files)
     count++
    }
    store.log(tick,'scan',{count,issues,index:hash(JSON.stringify([...index]))})
   }catch(e){
    store.log(tick,'error',{message:String(e.message).slice(0,180)})
    if(!hours)throw e
   }
   store.report()
   if(Date.now()>=end || existsSync('runs/STOP'))break
   await pause(Math.min(300000,end-Date.now()))
  }
  store.log(String(start),'end',{elapsedMs:Date.now()-start})
 }finally{store.report();store.close()}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)await run()
