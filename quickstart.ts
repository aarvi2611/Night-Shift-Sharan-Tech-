import {OmegaRuntime,ProviderRegistry,createProviderFromModel,type AgentSpec} from "@future-agi/omega-core";
import spec from "./omega.agent.json" with {type:"json"};
process.env.OMEGA_MODEL_FIRST_BYTE_TIMEOUT_MS ??= "600000";
export async function decide(role:"triage"|"review",input:object,sessionId:string){
 const providers=new ProviderRegistry().register(createProviderFromModel(spec.model));
 const runtime=new OmegaRuntime({providers});
 const instructions=role==="triage" ? "Classify a broken documentation link. Answer only FIX if exactly one candidate has the same filename, otherwise HOLD." : "Review the proposed repair and prior decision. Answer only PASS if the decision was FIX, the new link exists and the filename and fragment are preserved. Otherwise HOLD.";
 const agent={...spec,id:spec.id+"-"+role,name:role,instructions:spec.instructions+" "+instructions} as AgentSpec;
 const result=await runtime.run(agent,{input:JSON.stringify(input),sessionId,userId:"local-user",workspaceId:spec.id});
 if(typeof result.content!=="string" || !result.content.trim())throw Error("Empty Omega response: "+role);
 return result.content.trim().toUpperCase().replace(/[.!]$/,"");
}
