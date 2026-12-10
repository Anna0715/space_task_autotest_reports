const asset=name=>{const url=new URL(name,import.meta.url);url.search=new URL(import.meta.url).search;return url};
const [,,{labels,validOverride,validateSnapshot,currentRows},{installProjection,projectIframeVerdict},{installStatusControls},{createReviewUI,statusOptions}]=await Promise.all([
 import(asset('./session.js')),import(asset('./test-browser.js')),import(asset('./review-core.mjs')),
 import(asset('./review-projection.mjs')),import(asset('./status-controls.mjs')),import(asset('./review-ui.mjs')),
]);
const script=document.querySelector('script[data-review-panel]'),panel=script.dataset.reviewPanel,homeMode=script.dataset.reviewHome==='true';
const base=await fetch(new URL(`./${panel}.json`,import.meta.url),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('无法读取复核报告。');return r.json()});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>v?new Date(v).toLocaleString('sv-SE',{timeZone:'Asia/Tokyo',hour12:false}):'未复核';
const statusGroup=row=>window.AgentTestBrowser.group(row);
const host=document.createElement('div');host.id='space-task-review-host';document.body.append(host);
const shadow=host.attachShadow({mode:'open'});createReviewUI(shadow,base,labels);const $=id=>shadow.getElementById(id);
const caseIdFilter=new window.AgentTestBrowser.CaseIdFilter($('case-number-filter'),()=>render());
const caseHost=document.createElement('span');caseHost.id='space-task-case-review';
const caseShadow=caseHost.attachShadow({mode:'open'});
caseShadow.innerHTML=`<link rel="stylesheet" href="${asset('./review-shared.css')}"><link rel="stylesheet" href="${asset('./review-panel.css')}"><div class="inline-result rb-detail-meta"><select id="current-status" class="rb-review-status rb-status" aria-label="复核当前用例结果"></select></div>`;
const inlineStatus=caseShadow.getElementById('current-status');
let snapshot=null,stale=false,busy=false,syncing=false,edit=null,pendingReview=null,generation=0,inlineFrame=0;
let rowsSnapshot,rowsCache,workspaceRows,workspacePrivate=false;
const effectiveRows=()=>{if(!rowsCache||rowsSnapshot!==snapshot){rowsSnapshot=snapshot;rowsCache=currentRows(base,snapshot);}return rowsCache;};
const drafts=new Map();
const verdictFrames=new WeakMap();
const scheduleInline=()=>{if(!inlineFrame)inlineFrame=requestAnimationFrame(()=>{inlineFrame=0;renderInline()})};
const statusControls=homeMode?null:installStatusControls(effectiveRows,()=>projection?.update(effectiveRows()));
const projection=homeMode?null:installProjection(base,effectiveRows,error=>notice('用例统计同步失败：'+error.message,true),()=>!['edit','account-dialog','dialog'].some(id=>$(id).open),()=>statusControls.selection);
const auth=new window.AIReviewSession(base.config,{onInvalidated(message){generation++;snapshot=null;stale=false;edit=null;drafts.clear();if($('edit').open)$('edit').close();notice(message);render()}});
const writable=()=>auth.authenticated&&snapshot?.current_actor.role==='reviewer'&&!stale&&!busy;
function notice(message,error=false){for(const id of ['notice','auth-message']){$(id).textContent=message;$(id).classList.toggle('error',error)}}
function currentCase(){return base.rows.find(row=>location.hash.slice(1).split('/')[0]===row.result_id)}
function formMode(){const status=$('edit-status').value;$('reason').required=status!=='reset';$('reason').disabled=busy||status==='reset';$('categories-field').hidden=!['fail','pending_fix'].includes(status)}
function remember(){if(edit)drafts.set(edit.caseId,{status:$('edit-status').value,reason:$('reason').value,categories:$('categories').value})}
function mountToolbar(){
  const tools=document.querySelector('[data-testid="toggle-layout-button"]')?.parentElement;
  const toolbar=tools?.parentElement||(homeMode?document.querySelector('header'):null);
  if(!toolbar)return;
  toolbar.dataset.reportReviewToolbar='';if(tools)tools.dataset.reportReviewTools='';
  const parent=tools||toolbar;if(host.parentElement!==parent)parent.append(host);host.dataset.mounted='true';
}
function renderInline(){
  mountToolbar();
  statusControls?.mount();
  const row=currentCase(),title=document.querySelector('[data-testid="test-result-info-title"]');
  if(!row||!title?.textContent.startsWith(row.case_id+'｜')){caseHost.remove();document.querySelectorAll('[data-space-task-original-status]').forEach(e=>delete e.dataset.spaceTaskOriginalStatus);return}
  const native=title.parentElement.querySelector('[data-testid^="test-result-status-"]');if(!native)return;
  native.dataset.spaceTaskOriginalStatus='';
  if(caseHost.nextElementSibling!==native)native.insertAdjacentElement('beforebegin',caseHost);
  const current=effectiveRows().find(v=>v.case_id===row.case_id);
  const options=statusOptions(labels,current.current_status,window.AgentTestBrowser.status(current));
  if(inlineStatus.dataset.options!==options){inlineStatus.innerHTML=options;inlineStatus.dataset.options=options;}
  inlineStatus.value=options.includes('value="original" selected')?'original':current.current_status;
  inlineStatus.disabled=busy;inlineStatus.className='rb-review-status rb-status '+statusGroup(current);inlineStatus.dataset.authRequired=String(!auth.authenticated);
  inlineStatus.title=auth.authenticated?'选择结果后填写理由并提交复核':'点击登录复核账号后修改结果';
  for(const frame of document.querySelectorAll('iframe')){
    try{
      let state=verdictFrames.get(frame);
      if(!state){state={doc:null,observer:null};verdictFrames.set(frame,state);frame.addEventListener('load',scheduleInline);}
      const doc=frame.contentDocument;
      if(doc?.body&&state.doc!==doc){state.observer?.disconnect();state.doc=doc;state.observer=new MutationObserver(scheduleInline);state.observer.observe(doc.body,{childList:true,characterData:true,subtree:true});}
      projectIframeVerdict(doc,current);
    }catch(error){if(error.name!=='SecurityError')throw error;}
  }
}
function render(){
  $('login').hidden=auth.authenticated;$('signed').hidden=!auth.authenticated;$('account').textContent=$('workspace-account').textContent=auth.authenticated?'复核账号':'复核登录';
  $('open').hidden=homeMode;
  $('actor').textContent=snapshot?`${snapshot.current_actor.name}（${snapshot.current_actor.role==='reviewer'?'复核员':'只读'}）`:homeMode&&auth.authenticated?'已登录复核账号，进入报告后可查看复核权限。':'正在核验报告授权';
  $('expiry').textContent=auth.deadline?`登录至 ${time(auth.deadline)}`:'';$('save').disabled=!writable()||!edit;$('save').textContent=busy&&edit?'正在提交…':'提交更新';$('refresh').disabled=busy||syncing;
  for(const id of ['edit-status','categories','logout','rebase','cancel-edit','edit-close','account-close','close'])$(id).disabled=busy;
  formMode();const rows=effectiveRows();
  // The full review table and case-number picker are needed only when opened.
  if($('dialog').open){
  workspacePrivate=!!snapshot;
  if(workspaceRows!==rows){caseIdFilter.setRows(rows);workspaceRows=rows;}
  const statusAPI=window.AgentTestBrowser;
  $('metrics').innerHTML=`<span>共 ${rows.length} 条</span>`+statusAPI.statusEntries(rows).map(([key,label,n])=>`<span class="${esc(key)}">${esc(label)} ${n}</span>`).join('')+`<span>人工覆盖 ${rows.filter(r=>r.reviewed).length}</span>`;
  const selectedFilter=$('filter').value;
  const filterOptions='<option value="">全部状态</option>'+statusAPI.statusEntries(rows).map(([key,label])=>`<option value="${esc(key)}">${esc(label)}</option>`).join('')+(selectedFilter&&!['reviewed',...statusAPI.statusEntries(rows).map(([key])=>key)].includes(selectedFilter)?`<option value="${esc(selectedFilter)}">${esc(statusAPI.statusLabel(selectedFilter))}（0）</option>`:'')+'<option value="reviewed">已人工复核</option>';
  if($('filter').dataset.options!==filterOptions){$('filter').innerHTML=filterOptions;$('filter').dataset.options=filterOptions;}
  $('filter').value=selectedFilter;
  const term=$('search').value.trim().toLowerCase(),filter=$('filter').value;
  $('cases').innerHTML=rows.filter(r=>(!caseIdFilter.selected.size||caseIdFilter.selected.has(r.case_id))&&(!term||`${r.case_id} ${r.title} ${r.module}`.toLowerCase().includes(term))&&(!filter||(filter==='reviewed'?r.reviewed:statusAPI.statusKey(r)===filter))).map(r=>`<tr><td class="id">${esc(r.case_id)}</td><td class="title">${esc(r.title)}<br><small>${esc(r.module)}</small></td><td class="${r.status}">${esc(statusAPI.status({...r,reviewed:false,current_status:r.status,execution_control:null}))}</td><td class="rb-detail-meta"><select data-case-status-select="${esc(r.case_id)}" aria-label="复核结果" class="rb-review-status rb-status ${statusGroup(r)}" ${busy?'disabled':''}>${statusOptions(labels,r.current_status,statusAPI.status(r))}</select><br><small>${r.reviewed?'人工复核':'原始判定'}</small></td><td>${esc(r.saved?.updated_by?[...(snapshot?.history||[])].reverse().find(e=>e.case_id===r.case_id)?.actor_name:'')}<br><small>${esc(time(r.saved?.updated_at))}</small></td><td><button data-edit="${esc(r.case_id)}" ${busy?'disabled':''}>复核</button> <a href="#${esc(r.result_id)}" data-original>原始详情</a></td></tr>`).join('');
  $('bar-state').textContent=snapshot?`人工覆盖 ${rows.filter(r=>r.reviewed).length}`:'原始执行结果';$('revision').textContent=snapshot?`r${snapshot.revision}`:'';
  $('audit').innerHTML=snapshot?snapshot.history.slice().reverse().map(e=>`<li><button data-edit="${esc(e.case_id)}" ${busy?'disabled':''}>${esc(e.case_id)}</button>　${esc(e.actor_name)}　${esc(time(e.at))}　r${e.revision}${e.source_report_id&&e.source_report_id!==base.identity.report_id?'（历史报告人工复核）':''}<br>${esc((Object.hasOwn(e,'source_before')?e.source_before:e.before)?labels[(Object.hasOwn(e,'source_before')?e.source_before:e.before).business_status]:'原始判定')} → ${esc(e.after?labels[e.after.business_status]:'恢复原判')}<br>${esc(e.after?.business_reason||'恢复原始执行判定')}</li>`).join('')||'<li>尚无人工修改。</li>':'<li>登录后查看修改记录。</li>';
  }else if(workspacePrivate&&!auth.authenticated){
    $('cases').replaceChildren();$('audit').replaceChildren();$('metrics').replaceChildren();$('revision').textContent='';
    workspaceRows=null;workspacePrivate=false;caseIdFilter.setRows([]);
  }
  statusControls?.update(rows);renderInline();projection?.update(rows);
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
function open(caseId){showDialog('dialog');if(caseId){$('search').value=caseId;$('filter').value='';caseIdFilter.reset();}render();if(caseId&&writable())editCase(caseId)}
async function requestReview(caseId,selected){
  if(busy)return;
  if(!auth.authenticated){pendingReview={caseId,selected};render();notice('请先登录复核账号，登录后继续所选用例的复核。');showDialog('account-dialog');return}
  if(!writable()&&(stale||!snapshot)&&!syncing)await sync();
  if(!writable()){open();notice(snapshot?.current_actor.role==='viewer'?'当前账号为只读，不能提交复核。':syncing?'正在核验复核权限，请稍后重试。':'当前尚未确认云端复核权限，请拉取最新结果后重试。',true);renderInline();return}
  pendingReview=null;editCase(caseId,selected);
}
function loginOnInput(event,caseId){
  if(auth.authenticated||busy||!caseId)return;
  if(event.type==='keydown'&&!['Enter',' ','ArrowDown','ArrowUp'].includes(event.key))return;
  event.preventDefault();requestReview(caseId);
}
// Allure handles shortcuts in document capture and cannot see inputs in our
// shadow roots. Keep review keystrokes from navigating the underlying case.
window.addEventListener('keydown',event=>{
  const path=event.composedPath(),dialog=['edit','account-dialog','dialog'].find(id=>$(id).open);
  if(!dialog&&!path.includes(host)&&!path.includes(caseHost))return;
  event.stopImmediatePropagation();
  if(dialog&&event.key==='Escape'){event.preventDefault();if(!busy){if(dialog==='edit')closeEdit();else $(dialog).close()}return}
  const select=path.find(e=>e===inlineStatus||e?.matches?.('[data-case-status-select]'));
  if(!dialog&&select&&!auth.authenticated&&['Enter',' ','ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();requestReview(select===inlineStatus?currentCase()?.case_id:select.dataset.caseStatusSelect)}
},true);
function editCase(caseId,selected){
  if(!writable())return;remember();const row=effectiveRows().find(r=>r.case_id===caseId);if(!row)return;edit={caseId,version:row.saved.version};
  const draft=drafts.get(caseId)||{status:row.current_status,reason:row.reviewed?row.current_reason:'',categories:row.saved.override?.failure_categories.join('、')||''};
  $('edit-title').textContent=`${row.case_id}　${row.title}`;$('edit-version').textContent=`v${row.saved.version}`;$('edit-question').textContent=row.module;
  $('original').textContent=`原始执行：${window.AgentTestBrowser.status({...row,current_status:row.status,reviewed:false,execution_control:null})}。执行时间：${row.executed_at_ms?time(row.executed_at_ms):'未执行'}\n${row.reason||'完整步骤和原始请求响应请查看原始详情。'}`;
  $('edit-current').textContent=`${window.AgentTestBrowser.status(row)}${row.reviewed?'（人工复核）':'（自动判定）'}\n${row.current_reason||''}`;$('evidence').href='#'+row.result_id;
  $('edit-status').value=selected&&Object.hasOwn({...labels,reset:''},selected)?selected:draft.status;$('reason').value=draft.reason;$('categories').value=draft.categories;
  $('rebase').hidden=true;$('edit-message').textContent='';formMode();render();showDialog('edit');
}
function closeEdit(){if(busy)return;remember();edit=null;if($('edit').open)$('edit').close();render()}
$('cases').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(b)requestReview(b.dataset.edit);if(e.target.closest('[data-original]'))$('dialog').close()});
$('cases').addEventListener('change',e=>{const s=e.target.closest('[data-case-status-select]');if(s)requestReview(s.dataset.caseStatusSelect,s.value)});
for(const type of ['pointerdown','click','keydown']){
  inlineStatus.addEventListener(type,e=>loginOnInput(e,currentCase()?.case_id));
  $('cases').addEventListener(type,e=>{const s=e.target.closest('[data-case-status-select]');if(s)loginOnInput(e,s.dataset.caseStatusSelect)});
}
inlineStatus.onchange=()=>{const row=currentCase();if(row)requestReview(row.case_id,inlineStatus.value)};
$('audit').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(b)requestReview(b.dataset.edit)});
$('open').onclick=()=>open();$('account').onclick=$('workspace-account').onclick=()=>showDialog('account-dialog');$('close').onclick=()=>{if(!busy)$('dialog').close()};$('account-close').onclick=()=>{if(!busy)$('account-dialog').close()};$('edit-close').onclick=closeEdit;$('cancel-edit').onclick=closeEdit;
for(const id of ['dialog','account-dialog','edit']){$(id).addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});$(id).addEventListener('cancel',e=>{if(busy)e.preventDefault()});$(id).addEventListener('close',()=>{if(id==='edit'){remember();edit=null;render()}if(id==='account-dialog'&&!$('account-dialog').open){pendingReview=null;renderInline()}if(!$('edit').open&&!$('account-dialog').open)delete $('dialog').dataset.covered})}
$('search').oninput=render;$('filter').onchange=render;$('edit-status').onchange=()=>{formMode();remember()};$('reason').oninput=remember;$('categories').oninput=remember;
$('login').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('login-button').disabled=true;render();const password=$('password').value;$('password').value='';let signedIn=false;
  try{await auth.login($('email').value.trim(),password);signedIn=true}catch(error){notice(error.message,true)}finally{busy=false;$('login-button').disabled=false;render()}
  if(signedIn&&homeMode){notice('已登录，请进入相应报告查看或提交复核。');render();$('account-dialog').close()}else if(signedIn&&await sync()){const pending=pendingReview;pendingReview=null;$('account-dialog').close();if(pending)requestReview(pending.caseId,pending.selected)}
};
$('logout').onclick=async()=>{if(busy)return;pendingReview=null;await auth.logout();render()};$('refresh').onclick=()=>sync();
$('rebase').onclick=async()=>{if(!edit)return;remember();const id=edit.caseId;if(await sync()){editCase(id);$('edit-message').textContent='已读取最新版本并保留草稿，请核对后重新提交。'}};
$('edit-form').onsubmit=async e=>{
  e.preventDefault();if(!writable()||!edit)return;remember();const {caseId,version}=edit,epoch=generation,status=$('edit-status').value;
  const override=status==='reset'?null:{business_status:status,business_reason:$('reason').value.trim(),failure_categories:['fail','pending_fix'].includes(status)?[...new Set($('categories').value.split(/[,，、\n]/).map(v=>v.trim()).filter(Boolean))]:[]};
  if(!validOverride(override)){$('edit-message').textContent='请填写有效复核理由，问题分类最多20项，每项不超过100字。';return}busy=true;render();$('edit-message').textContent='正在保存，请勿重复提交。';
  try{const value=await auth.request('/rest/v1/rpc/ai_review_save',{p_report_id:base.identity.report_id,p_source_digest:base.identity.source_digest,p_case_id:caseId,p_base_version:version,p_override:override});if(generation!==epoch)return;const valid=validateSnapshot(value,base,auth.userId);if(snapshot&&valid.revision<snapshot.revision)throw Error('云端版本回退。');snapshot=valid;stale=false;drafts.delete(caseId);edit=null;$('edit').close();notice(`已保存复核 r${snapshot.revision}。原始执行结果和证据保留。`)}
  catch(error){if(generation===epoch){stale=true;$('edit-message').textContent=error.message;$('rebase').hidden=false;notice('保存未确认或版本冲突，草稿已保留。请先查看最新版本。',true)}}finally{busy=false;render()}
};
window.addEventListener('hashchange',renderInline);
new MutationObserver(scheduleInline).observe(document.body,{childList:true,characterData:true,subtree:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});setInterval(()=>{if(!document.hidden)sync()},5000);
render();try{if(await auth.restore()){if(homeMode){notice('已登录，请进入相应报告查看或提交复核。');render()}else await sync()}}catch(error){notice(error.message,true);render()}
