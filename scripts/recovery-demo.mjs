import {spawn} from "node:child_process"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
async function run(stop){
 const child=spawn(process.execPath,["--import","tsx","shift.mjs"],{windowsHide:true})
 child.stderr.pipe(process.stderr)
 child.stdout.on("data",data=>{process.stdout.write(data);if(stop&&data.toString().includes("triage"))child.kill()})
 return new Promise(resolve=>child.on("close",resolve))
}
await run(true)
assert.equal(await run(false),0)
const stages=readFileSync("runs/events.jsonl","utf8").trim().split("\n").map(r=>JSON.parse(r).stage)
assert.deepEqual(stages,["start","triage","start","review","done","scan","end"])
console.log("PASS",stages)
