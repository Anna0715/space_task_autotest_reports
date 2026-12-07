const asset=name=>{const url=new URL(name,import.meta.url);url.search=new URL(import.meta.url).search;return url};
await import(asset('./session.js'));
const {labels,validOverride,validateSnapshot,currentRows,summarize}=await import(asset('./review-core.mjs'));
const {createReviewUI,statusOptions}=await import(asset('./review-ui.mjs'));
const script=document.querySelector('script[data-review-panel]'),panel=script.dataset.reviewPanel,homeMode=script.dataset.reviewHome==='true';
const base=await fetch(new URL(`./${panel}.json`,import.meta.url),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('无法读取复核报告。');return r.json()});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>v?new Date(v).toLocaleString('sv-SE',{timeZone:'Asia/Tokyo',hour12:false}):'未复核';
const statusGroup=row=>row.current_status==='pass'?'pass':['fail','pending_fix'].includes(row.current_status)?'fail':row.current_status==='skip'&&!row.executed_at_ms?'unexecuted':'pending';
const host=document.createElement('div');host.id='space-task-review-host';document.body.append(host);
const shadow=host.attachShadow({mode:'open'});createReviewUI(shadow,base,labels);const $=id=>shadow.getElementById(id);
const caseHost=document.createElement('span');caseHost.id='space-task-case-review';caseHost.style.cssText='display:inline-flex;margin-left:8px;max-width:100%';
const caseShadow=caseHost.attachShadow({mode:'open'});
caseShadow.innerHTML=`<link rel="stylesheet" href="${asset('./review-shared.css')}"><link rel="stylesheet" href="${asset('./review-panel.css')}"><div class="inline-result rb-detail-meta"><label for="current-status">复核结果</label><select id="current-status" class="rb-review-status rb-status" aria-label="复核当前用例结果"></select><small id="current-origin"></small></div>`;
const inlineStatus=caseShadow.getElementById('current-status');
let snapshot=null,stale=false,busy=false,syncing=false,edit=null,generation=0,inlineFrame=0;
const drafts=new Map();
const auth=new window.AIReviewSession(base.config,{onInvalidated(message){generation++;snapshot=null;stale=false;edit=null;drafts.clear();if($('edit').open)$('edit').close();notice(message);render()}});
const writable=()=>auth.authenticated&&snapshot?.current_actor.role==='reviewer'&&!stale&&!busy;
function notice(message,error=false){for(const id of ['notice','auth-message']){$(id).textContent=message;$(id).classList.toggle('error',error)}}
function currentCase(){return base.rows.find(row=>location.hash.slice(1).split('/')[0]===row.result_id)}
function formMode(){const status=$('edit-status').value;$('reason').required=status!=='reset';$('reason').disabled=busy||status==='reset';$('categories-field').hidden=!['fail','pending_fix'].includes(status)}
function remember(){if(edit)drafts.set(edit.caseId,{status:$('edit-status').value,reason:$('reason').value,categories:$('categories').value})}
function renderInline(){
  const row=currentCase(),title=document.querySelector('[data-testid="test-result-info-title"]');
  if(!row||!title?.textContent.startsWith(row.case_id+'｜')){caseHost.remove();return}
  const native=title.parentElement.querySelector('[data-testid^="test-result-status-"]');if(!native)return;
  if(caseHost.previousElementSibling!==native)native.insertAdjacentElement('afterend',caseHost);
  const current=currentRows(base,snapshot).find(v=>v.case_id===row.case_id);
  inlineStatus.innerHTML=statusOptions(labels,current.current_status);inlineStatus.disabled=!writable();inlineStatus.className='rb-review-status rb-status '+statusGroup(current);
  inlineStatus.title=writable()?'选择结果后填写理由并提交复核':'登录复核账号后可修改结果';caseShadow.getElementById('current-origin').textContent=current.reviewed?'人工复核':'原始判定';
}
function render(){
  $('login').hidden=auth.authenticated;$('signed').hidden=!auth.authenticated;$('account').textContent=$('workspace-account').textContent=auth.authenticated?'复核账号':'复核登录';
  $('open').hidden=homeMode;
  $('actor').textContent=snapshot?`${snapshot.current_actor.name}（${snapshot.current_actor.role==='reviewer'?'复核员':'只读'}）`:homeMode&&auth.authenticated?'已登录复核账号，进入报告后可查看复核权限。':'正在核验报告授权';
  $('expiry').textContent=auth.deadline?`登录至 ${time(auth.deadline)}`:'';$('save').disabled=!writable()||!edit;$('save').textContent=busy&&edit?'正在提交…':'提交更新';$('refresh').disabled=busy||syncing;
  for(const id of ['edit-status','categories','logout','rebase','cancel-edit','edit-close','account-close','close'])$(id).disabled=busy;
  formMode();const rows=currentRows(base,snapshot),counts=summarize(rows);
  $('metrics').innerHTML=`<span>共 ${rows.length} 条</span>`+Object.entries(labels).map(([key,label])=>`<span class="${key}">${label} ${counts[key]||0}</span>`).join('')+`<span>人工覆盖 ${rows.filter(r=>r.reviewed).length}</span>`;
  const term=$('search').value.trim().toLowerCase(),filter=$('filter').value;
  $('cases').innerHTML=rows.filter(r=>(!term||`${r.case_id} ${r.title} ${r.module}`.toLowerCase().includes(term))&&(!filter||(filter==='reviewed'?r.reviewed:r.current_status===filter))).map(r=>`<tr><td class="id">${esc(r.case_id)}</td><td class="title">${esc(r.title)}<br><small>${esc(r.module)}</small></td><td class="${r.status}">${esc(r.original_status==='skipped'?'阻塞 / 未执行':labels[r.status])}</td><td class="rb-detail-meta"><select data-case-status-select="${esc(r.case_id)}" aria-label="复核结果" class="rb-review-status rb-status ${statusGroup(r)}" ${writable()?'':'disabled'}>${statusOptions(labels,r.current_status)}</select><br><small>${r.reviewed?'人工复核':'原始判定'}</small></td><td>${esc(r.saved?.updated_by?[...(snapshot?.history||[])].reverse().find(e=>e.case_id===r.case_id)?.actor_name:'')}<br><small>${esc(time(r.saved?.updated_at))}</small></td><td><button data-edit="${esc(r.case_id)}" ${writable()?'':'disabled'}>复核</button> <a href="#${esc(r.result_id)}" data-original>原始详情</a></td></tr>`).join('');
  $('bar-state').textContent=snapshot?`人工覆盖 ${rows.filter(r=>r.reviewed).length}`:'原始执行结果';$('revision').textContent=snapshot?`r${snapshot.revision}`:'';
  $('audit').innerHTML=snapshot?snapshot.history.slice().reverse().map(e=>`<li><button data-edit="${esc(e.case_id)}" ${writable()?'':'disabled'}>${esc(e.case_id)}</button>　${esc(e.actor_name)}　${esc(time(e.at))}　r${e.revision}<br>${esc(e.before?labels[e.before.business_status]:'原始判定')} → ${esc(e.after?labels[e.after.business_status]:'恢复原判')}<br>${esc(e.after?.business_reason||'恢复原始执行判定')}</li>`).join('')||'<li>尚无人工修改。</li>':'<li>登录后查看修改记录。</li>';
  renderInline();
}
async function sync(){
  if(homeMode||!auth.authenticated||syncing||busy)return false;const epoch=generation;syncing=true;
  try{const value=await auth.request('/rest/v1/rpc/ai_review_snapshot',{p_report_id:base.identity.report_id,p_source_digest:base.identity.source_digest});if(generation!==epoch||!auth.authenticated)return false;const valid=validateSnapshot(value,base,auth.userId);if(snapshot&&valid.revision<snapshot.revision)throw Error('云端版本回退，未应用更改。');snapshot=valid;stale=false;notice(`已连接云端 r${snapshot.revision}。复核结果每5秒同步，原始执行证据保留。`);return true}
  catch(error){if(generation===epoch){stale=true;notice(error.message+' 当前保留上次确认的数据，提交已暂停。',true)}return false}
  finally{syncing=false;render()}
}
function resizeEditor(){if(!$('edit').open)return;const fields=shadow.querySelector('.inline-review-fields'),scroll=shadow.querySelector('.inline-review-scroll'),actions=shadow.querySelector('.dialog-actions'),heading=$('edit').querySelector('header'),style=getComputedStyle(scroll);$('edit').style.height=Math.ceil(fields.getBoundingClientRect().height+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+actions.getBoundingClientRect().height+heading.getBoundingClientRect().height+2)+'px'}
new ResizeObserver(()=>requestAnimationFrame(resizeEditor)).observe(shadow.querySelector('.inline-review-fields'));
new ResizeObserver(()=>requestAnimationFrame(resizeEditor)).observe(shadow.querySelector('.dialog-actions'));
function showDialog(id){if(id!=='dialog'&&$('dialog').open)$('dialog').dataset.covered='true';if(!$(id).open)$(id).showModal();if(id==='edit')requestAnimationFrame(resizeEditor)}
function open(caseId){showDialog('dialog');if(caseId){$('search').value=caseId;$('filter').value='';render();if(writable())editCase(caseId)}}
function editCase(caseId,selected){
  if(!writable())return;remember();const row=currentRows(base,snapshot).find(r=>r.case_id===caseId);if(!row)return;edit={caseId,version:row.saved.version};
  const draft=drafts.get(caseId)||{status:row.current_status,reason:row.reviewed?row.current_reason:'',categories:row.saved.override?.failure_categories.join('、')||''};
  $('edit-title').textContent=`${row.case_id}　${row.title}`;$('edit-version').textContent=`v${row.saved.version}`;$('edit-question').textContent=row.module;
  $('original').textContent=`原始执行：${labels[row.status]}。执行时间：${row.executed_at_ms?time(row.executed_at_ms):'未执行'}\n${row.reason||'完整步骤和原始请求响应请查看原始详情。'}`;
  $('edit-current').textContent=`${labels[row.current_status]}${row.reviewed?'（人工复核）\n'+row.current_reason:'（原始判定）'}`;$('evidence').href='#'+row.result_id;
  $('edit-status').value=selected&&Object.hasOwn({...labels,reset:''},selected)?selected:draft.status;$('reason').value=draft.reason;$('categories').value=draft.categories;
  $('rebase').hidden=true;$('edit-message').textContent='';formMode();render();showDialog('edit');
}
function closeEdit(){if(busy)return;remember();edit=null;if($('edit').open)$('edit').close();render()}
$('cases').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(b)editCase(b.dataset.edit);if(e.target.closest('[data-original]'))$('dialog').close()});
$('cases').addEventListener('change',e=>{const s=e.target.closest('[data-case-status-select]');if(s)editCase(s.dataset.caseStatusSelect,s.value)});
inlineStatus.onchange=()=>{const row=currentCase();if(row)editCase(row.case_id,inlineStatus.value)};
$('audit').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(b)editCase(b.dataset.edit)});
$('open').onclick=()=>open();$('account').onclick=$('workspace-account').onclick=()=>showDialog('account-dialog');$('close').onclick=()=>{if(!busy)$('dialog').close()};$('account-close').onclick=()=>{if(!busy)$('account-dialog').close()};$('edit-close').onclick=closeEdit;$('cancel-edit').onclick=closeEdit;
for(const id of ['dialog','account-dialog','edit']){$(id).addEventListener('cancel',e=>{if(busy)e.preventDefault()});$(id).addEventListener('close',()=>{if(id==='edit'){remember();edit=null;render()}if(!$('edit').open&&!$('account-dialog').open)delete $('dialog').dataset.covered})}
$('search').oninput=render;$('filter').onchange=render;$('edit-status').onchange=()=>{formMode();remember()};$('reason').oninput=remember;$('categories').oninput=remember;
$('login').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('login-button').disabled=true;render();const password=$('password').value;$('password').value='';let signedIn=false;
  try{await auth.login($('email').value.trim(),password);signedIn=true}catch(error){notice(error.message,true)}finally{busy=false;$('login-button').disabled=false;render()}
  if(signedIn&&homeMode){notice('已登录，请进入相应报告查看或提交复核。');render();$('account-dialog').close()}else if(signedIn&&await sync())$('account-dialog').close();
};
$('logout').onclick=async()=>{if(busy)return;await auth.logout();render()};$('refresh').onclick=()=>sync();
$('rebase').onclick=async()=>{if(!edit)return;remember();const id=edit.caseId;if(await sync()){editCase(id);$('edit-message').textContent='已读取最新版本并保留草稿，请核对后重新提交。'}};
$('edit-form').onsubmit=async e=>{
  e.preventDefault();if(!writable()||!edit)return;remember();const {caseId,version}=edit,epoch=generation,status=$('edit-status').value;
  const override=status==='reset'?null:{business_status:status,business_reason:$('reason').value.trim(),failure_categories:['fail','pending_fix'].includes(status)?[...new Set($('categories').value.split(/[,，、\n]/).map(v=>v.trim()).filter(Boolean))]:[]};
  if(!validOverride(override)){$('edit-message').textContent='请填写有效复核理由，问题分类最多20项，每项不超过100字。';return}busy=true;render();$('edit-message').textContent='正在保存，请勿重复提交。';
  try{const value=await auth.request('/rest/v1/rpc/ai_review_save',{p_report_id:base.identity.report_id,p_source_digest:base.identity.source_digest,p_case_id:caseId,p_base_version:version,p_override:override});if(generation!==epoch)return;const valid=validateSnapshot(value,base,auth.userId);if(snapshot&&valid.revision<snapshot.revision)throw Error('云端版本回退。');snapshot=valid;stale=false;drafts.delete(caseId);edit=null;$('edit').close();notice(`已保存复核 r${snapshot.revision}。原始执行结果和证据保留。`)}
  catch(error){if(generation===epoch){stale=true;$('edit-message').textContent=error.message;$('rebase').hidden=false;notice('保存未确认或版本冲突，草稿已保留。请先查看最新版本。',true)}}finally{busy=false;render()}
};
window.addEventListener('hashchange',renderInline);
new MutationObserver(()=>{if(!inlineFrame)inlineFrame=requestAnimationFrame(()=>{inlineFrame=0;renderInline()})}).observe(document.body,{childList:true,characterData:true,subtree:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});setInterval(()=>{if(!document.hidden)sync()},5000);
render();try{if(await auth.restore()){if(homeMode){notice('已登录，请进入相应报告查看或提交复核。');render()}else await sync()}}catch(error){notice(error.message,true);render()}
