// Runtime presentation only. Generated execution JSON and attachments stay byte-exact.
const statuses=['passed','failed','broken','skipped','unknown'];
export const nativeStatus=row=>row.reviewed?({pass:'passed',fail:'failed',pending_fix:'failed',skip:'skipped',pending_qa:'skipped',deferred:'skipped'}[row.current_status]):row.original_status;
const rowFor=(value,rows)=>rows.get(String(value.name||'').split('｜')[0]);
export function projectAllure(value,pathname,current,filter=null){
 const rows=new Map(current.map(r=>[r.case_id,r]));
 if(value?.root&&value.leavesById&&value.groupsById){
  const data=structuredClone(value);
  for(const leaf of Object.values(data.leavesById)){const row=rowFor(leaf,rows);if(row){leaf.status=nativeStatus(row);if(row.reviewed){leaf.resolutionStatus='none';leaf.categories=['fail','pending_fix'].includes(row.current_status)?row.saved.override.failure_categories:[];}}}
  if(filter){
   const included=new Set(Object.entries(data.leavesById).filter(([,leaf])=>{const row=rowFor(leaf,rows);return row&&filter(row);}).map(([id])=>id));
   for(const node of [data.root,...Object.values(data.groupsById)])node.leaves=(node.leaves||[]).filter(id=>included.has(id));
   data.leavesById=Object.fromEntries(Object.entries(data.leavesById).filter(([id])=>included.has(id)));
  }
  const visited=new Set();
  const visit=node=>{if(visited.has(node))throw Error('报告分组存在循环');visited.add(node);const counts={total:0};
   for(const id of node.leaves||[]){const leaf=data.leavesById[id];if(leaf){counts.total++;counts[leaf.status]=(counts[leaf.status]||0)+1;}}
   for(const id of node.groups||[]){const child=data.groupsById[id];if(!child)continue;const sum=visit(child);for(const key of ['total',...statuses])if(sum[key])counts[key]=(counts[key]||0)+sum[key];}
   const original=node.statistic||{};node.statistic={...Object.fromEntries(Object.entries(original).filter(([k])=>!['total',...statuses].includes(k))),...counts};visited.delete(node);return counts;};
  visit(data.root);return data;
 }
 if(/\/widgets\/(?:[^/]+\/)?statistic\.json$/.test(pathname)){
  const data={...value};for(const row of current){const before=row.original_status,after=nativeStatus(row);if(before===after)continue;data[before]=Math.max(0,(data[before]||0)-1);data[after]=(data[after]||0)+1;}return data;
 }
 if(/\/data\/test-results\/[^/]+\.json$/.test(pathname)){const row=rowFor(value,rows);return row?{...value,status:nativeStatus(row)}:value;}
 return value;
}
export function installProjection(base,getRows,onError=()=>{},canRefresh=()=>true,getFilter=()=>null){
 const original=window.fetch.bind(window),root=new URL('../'+base.panel+'/',import.meta.url).pathname;
 window.fetch=async(input,init)=>{const response=await original(input,init);const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith(root)||!url.pathname.endsWith('.json')||!response.ok)return response;
  if(!/\/(?:tree|statistic)\.json$|\/data\/test-results\/[^/]+\.json$/.test(url.pathname))return response;
  const selection=getFilter();const data=projectAllure(await response.clone().json(),url.pathname,getRows(),selection?.predicate);const headers=new Headers(response.headers);headers.delete('content-length');headers.delete('content-encoding');return new Response(JSON.stringify(data),{status:response.status,statusText:response.statusText,headers});
 };
 const fingerprint=rows=>JSON.stringify([getFilter()?.key,rows.map(r=>[r.case_id,r.current_status,r.raw_status,r.reviewed,nativeStatus(r),r.reviewed?r.saved.override.failure_categories:[]])]);
 let wanted=fingerprint(getRows()),applied=getFilter()?null:wanted,running=false,lastAttempt=0;
 async function refresh(){if(running||wanted===applied||!canRefresh()||Date.now()-lastAttempt<1000)return;if(typeof window.__allureReviewRefresh!=='function')return;
  running=true;lastAttempt=Date.now();const version=wanted;try{await window.__allureReviewRefresh();applied=version;}catch(error){onError(error);}finally{running=false;if(wanted!==applied&&wanted!==version)queueMicrotask(refresh);}}
 const timer=setInterval(refresh,300);
 return {update(rows){const next=fingerprint(rows);if(next!==wanted){wanted=next;refresh();}},dispose(){clearInterval(timer);window.fetch=original;}};
}
