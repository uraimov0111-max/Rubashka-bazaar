import {createApi} from "./api.js";
import {message} from "./i18n.js";
const api=createApi(), select=document.querySelector("#endpoint"), path=document.querySelector("#path"), body=document.querySelector("#body"), result=document.querySelector("#result"), contract=document.querySelector("#contract"), status=document.querySelector("#status");
const doc=await (await fetch("/api/v1/openapi.json")).json();
const operations=[];
for(const [route,item] of Object.entries(doc.paths))for(const [method,operation] of Object.entries(item))if(["get","post","patch","put","delete"].includes(method)) {
  operations.push({route,method,operation});const option=document.createElement("option");option.value=operations.length-1;option.textContent=method.toUpperCase()+" "+route;select.append(option);
}
function update() {
  const selected=operations[select.value];path.value=selected.route;
  const schema=selected.operation.requestBody?.content?.["application/json"]?.schema;
  body.value=schema?JSON.stringify(Object.fromEntries((schema.required||[]).map(k=>[k,schema.properties[k]?.type==="integer"?1:schema.properties[k]?.type==="boolean"?false:""])),null,2):"";
  body.disabled=!schema;contract.textContent=JSON.stringify(selected.operation,null,2);
}
select.onchange=update;update();
document.querySelector("#explorer").onsubmit=async event=>{
  event.preventDefault();const button=event.target.querySelector("button");button.disabled=true;status.textContent="Yuborilmoqda…";
  try {
    if(!path.value.startsWith("/")||path.value.startsWith("//")||path.value.includes(".."))throw Error("INVALID_URL");
    const method=operations[select.value].method.toUpperCase();
    const reply=await api(path.value.slice(1),method,body.disabled?undefined:JSON.parse(body.value),{envelope:true,key:crypto.randomUUID()});
    if(reply.data?.access_token)api.session(reply.data);
    result.textContent=JSON.stringify(reply,null,2);status.textContent="Tayyor";
  } catch(error){status.textContent=message(error.message);}finally{button.disabled=false;}
};
