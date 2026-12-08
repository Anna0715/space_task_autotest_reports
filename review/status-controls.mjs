// Exact status controls supplement Allure's fixed native status enum. All
// filtering uses the same effective rows as the saved review projection.
export function installStatusControls(getRows,onChange){
 const api=window.AgentTestBrowser;
 const read=()=>new URL(location.href).searchParams.get('resultStatus')||'';
 let selected=read(),rows=getRows(),markup='';
 const summary=document.createElement('div'),filters=document.createElement('div');
 summary.className='report-status-summary';summary.setAttribute('aria-label','按当前结果统计');
 filters.className='report-status-filters';filters.setAttribute('aria-label','按当前结果筛选');
 function select(key){
  selected=key;const url=new URL(location.href);if(key)url.searchParams.set('resultStatus',key);else url.searchParams.delete('resultStatus');history.replaceState(null,'',url);
  // Clear only Allure's aggregate status filter; search/module/tag stay intact.
  window.__allureReviewClearStatus?.();render();onChange();
 }
 for(const node of [summary,filters])node.addEventListener('click',event=>{const button=event.target.closest('[data-report-status]');if(button)select(button.dataset.reportStatus)});
 function render(){
  const entries=api.statusEntries(rows),counts=api.statusCounts(rows);
  const choices=[['','全部',rows.length],...entries,...(selected&&!counts[selected]?[[selected,api.statusLabel(selected),0]]:[])];
  const next=JSON.stringify([choices,selected]);if(markup!==next){
   summary.innerHTML=entries.map(([key,label,n])=>`<button type="button" data-report-status="${api.esc(key)}" aria-pressed="${selected===key}"><span>${api.esc(label)}</span><b>${n}</b></button>`).join('');
   filters.innerHTML=choices.map(([key,label,n])=>`<button type="button" data-report-status="${api.esc(key)}" aria-pressed="${selected===key}">${api.esc(label)}<b>${n}</b></button>`).join('');markup=next;
  }
  mount();
 }
 function mount(){
  const native=document.querySelector('[data-testid="metadata-item-passed"],[data-testid="metadata-item-failed"],[data-testid="metadata-item-skipped"],[data-testid="metadata-item-broken"],[data-testid="metadata-item-unknown"]')?.parentElement;
  if(native){native.dataset.reportStatusAggregate='';if(summary.previousElementSibling!==native)native.after(summary);}
  const nativeFilters=document.querySelector('[data-testid="tab-all"]')?.parentElement;
  if(nativeFilters){nativeFilters.dataset.reportStatusAggregate='';if(filters.previousElementSibling!==nativeFilters)nativeFilters.after(filters);}
  const total=document.querySelector('[data-testid="metadata-item-total"]');
  if(total&&!total.dataset.reportStatusReset){total.dataset.reportStatusReset='';total.addEventListener('click',()=>select(''));}
  for(const button of document.querySelectorAll('button'))if(/^(Clear filters|清除过滤器|清除筛选|清空筛选)$/.test(button.textContent.trim())&&!button.dataset.reportStatusReset){button.dataset.reportStatusReset='';button.addEventListener('click',()=>select(''));}
 }
 window.addEventListener('popstate',()=>{selected=read();render();onChange()});
 return {update(next){rows=next;render()},mount,get selection(){return selected?{key:selected,predicate:row=>api.statusKey(row)===selected}:null}};
}
