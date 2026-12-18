import {decide} from '../quickstart.js'
const item={oldPath:"old/setup.md",newPath:"docs/setup.md",exists:true}
const decision=await decide("triage",item,"probe1")
console.log(decision,await decide("review",{...item,decision},"probe2"))
