import './session.js';
import { labels, validOverride, validateSnapshot, currentRows, summarize } from './review-core.mjs';

const script = document.querySelector('script[data-review-panel]');
const panel = script.dataset.reviewPanel;
const base = await fetch(new URL(`./${panel}.json`, import.meta.url), { cache: 'no-store' }).then(response => {
  if (!response.ok) throw Error('无法读取复核报告。'); return response.json();
});
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const time = value => value ? new Date(value).toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo', hour12: false }) : '未复核';
const host = document.createElement('div'); host.id = 'space-task-review-host'; document.body.append(host);
const shadow = host.attachShadow({ mode: 'open' });
shadow.innerHTML = `<style>
:host{font:14px Arial,sans-serif;color:#22324b}*{box-sizing:border-box}button,input,select,textarea{font:inherit}button,a{cursor:pointer}button{border:1px solid #cbd2df;background:#fff;border-radius:6px;padding:7px 12px;color:#243651}button:hover{background:#eef3fa}button:disabled{opacity:.5;cursor:default}.primary{background:#3155a5;color:white}a{color:#3155a5}input,select,textarea{border:1px solid #b9c4d5;border-radius:5px;padding:8px;max-width:100%}textarea{width:100%;min-height:110px;resize:vertical}label{display:block;margin:12px 0 5px}h2,h3,p{margin:0 0 12px}small,.muted{color:#5f6b80}.bar{display:flex;gap:8px;align-items:center;background:white;border:1px solid #d6deeb;border-radius:7px;padding:4px 7px;box-shadow:0 2px 10px #23345114}.bar span{font-size:12px;max-width:250px}.bar button{white-space:nowrap}dialog{border:1px solid #c6d0e0;border-radius:10px;padding:0;width:min(1200px,95vw);max-height:92vh;color:inherit;box-shadow:0 16px 80px #192c4d55}dialog::backdrop{background:#1e2b4366}.heading{position:sticky;top:0;z-index:2;background:#f7f9fd;display:flex;justify-content:space-between;align-items:center;padding:16px 22px;border-bottom:1px solid #dfe5ef}.heading h2{margin:0}.body{padding:20px 22px}.auth{display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin:16px 0}.auth label{margin:0}.auth input{display:block}.actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0}.notice{padding:10px 12px;background:#edf2fa;border-radius:5px;white-space:pre-wrap;overflow-wrap:anywhere}.error{background:#fff0ee;color:#8e3023}.metrics{display:flex;gap:12px;flex-wrap:wrap;margin:14px 0}.metrics span{background:#f3f6fb;padding:8px 12px;border-radius:5px}.table-wrap{overflow:auto;max-height:45vh}table{border-collapse:collapse;width:100%;font-size:13px}th{background:#edf2fa;text-align:left;position:sticky;top:0}th,td{padding:9px;border-bottom:1px solid #dfe5ef;vertical-align:top}td.title{min-width:250px}td.id{white-space:nowrap}.pass{color:#238344}.fail,.pending_fix{color:#b22e37}.skip,.pending_qa,.deferred{color:#8b651a}.audit{max-height:250px;overflow:auto;padding-left:22px}.audit li{margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}.original{white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto;background:#f4f6fa;padding:12px}#edit{border-top:1px solid #d6deeb;margin-top:20px;padding-top:20px}[hidden]{display:none!important}@media(max-width:650px){.bar span{display:none}.body{padding:14px}.heading{padding:12px}.auth input{width:100%}.auth label{width:100%}dialog{width:97vw}.table-wrap{max-height:40vh}}
</style>
<div class="bar"><span id="bar-state">原始执行结果</span><button id="review-current" hidden>复核此用例</button><button id="open">人工复核</button><button id="account">复核登录</button></div>
<dialog id="dialog"><header class="heading"><h2>${esc(base.title)}</h2><button id="close" aria-label="关闭复核窗口">关闭</button></header><div class="body">
<p class="muted">人工复核单独保存判定和理由。Allure 原始执行结果、步骤、请求响应、截图与录屏保留。时间为东京本地时间 UTC+09:00。</p>
<form id="login" class="auth"><label>邮箱<input id="email" type="email" required autocomplete="username"></label><label>密码<input id="password" type="password" required autocomplete="current-password"></label><button id="login-button" class="primary">登录并连接云端</button></form>
<div id="signed" class="actions" hidden><span id="actor"></span><span id="expiry" class="muted"></span><button id="refresh">拉取最新复核</button><button id="logout">退出登录</button></div>
<p id="notice" class="notice" role="status">未登录，当前显示原始执行结果。</p><div id="metrics" class="metrics"></div>
<div class="actions"><input id="search" type="search" placeholder="搜索用例编号或名称" aria-label="搜索用例"><select id="filter" aria-label="筛选复核状态"><option value="">全部状态</option>${Object.entries(labels).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}<option value="reviewed">已人工复核</option></select></div>
<div class="table-wrap"><table><thead><tr><th>用例编号</th><th>用例名称</th><th>原始执行</th><th>当前复核</th><th>修改人 / 时间</th><th>操作</th></tr></thead><tbody id="cases"></tbody></table></div>
<section id="edit" hidden><h3 id="edit-title"></h3><a id="evidence" target="_blank" rel="noopener">查看原始执行步骤和证据</a><p id="original" class="original"></p><form id="edit-form"><label>复核结果<select id="edit-status">${Object.entries(labels).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}<option value="reset">恢复原始判定</option></select></label><label>复核理由（恢复原判除外均必填）<textarea id="reason" maxlength="6000"></textarea></label><div id="categories-field"><label>问题分类（多个分类用逗号分隔）<input id="categories" maxlength="2000" placeholder="例如：任务、AI、前端"></label></div><p id="edit-message" role="alert"></p><div class="actions"><button id="save" class="primary">提交复核</button><button id="rebase" type="button" hidden>查看最新版本并保留草稿</button><button id="cancel-edit" type="button">暂不保存</button></div></form></section>
<details id="audit-section"><summary>复核修改记录 <span id="revision"></span></summary><ol id="audit" class="audit"><li>登录后查看修改记录。</li></ol></details>
</div></dialog>`;
const $ = id => shadow.getElementById(id);
let snapshot = null, stale = false, busy = false, syncing = false, edit = null, generation = 0;
const drafts = new Map();
const auth = new window.AIReviewSession(base.config, { onInvalidated(message) {
  generation++; snapshot = null; stale = false; edit = null; drafts.clear(); $('edit').hidden = true;
  notice(message); render();
} });
function notice(message, error = false) { $('notice').textContent = message; $('notice').classList.toggle('error', error); }
function writable() { return auth.authenticated && snapshot?.current_actor.role === 'reviewer' && !stale && !busy; }
function formMode() { const status = $('edit-status').value; $('reason').required = status !== 'reset'; $('categories-field').hidden = !['fail', 'pending_fix'].includes(status); }
function remember() { if (edit) drafts.set(edit.caseId, { status: $('edit-status').value, reason: $('reason').value, categories: $('categories').value }); }
function render() {
  $('login').hidden = auth.authenticated; $('signed').hidden = !auth.authenticated;
  $('account').textContent = auth.authenticated ? '复核账号' : '复核登录';
  $('actor').textContent = snapshot ? `${snapshot.current_actor.name}（${snapshot.current_actor.role === 'reviewer' ? '复核员' : '只读'}）` : '正在核验报告授权';
  $('expiry').textContent = auth.deadline ? `登录至 ${time(auth.deadline)}` : '';
  $('save').disabled = !writable() || !edit; $('refresh').disabled = busy || syncing;
  for (const id of ['edit-status', 'reason', 'categories', 'logout', 'rebase', 'cancel-edit']) $(id).disabled = busy;
  const rows = currentRows(base, snapshot), counts = summarize(rows);
  $('metrics').innerHTML = `<span>共 ${rows.length} 条</span>` + Object.entries(labels).map(([key, label]) => `<span class="${key}">${label} ${counts[key] || 0}</span>`).join('') + `<span>人工覆盖 ${rows.filter(row => row.reviewed).length}</span>`;
  const term = $('search').value.trim().toLowerCase(), filter = $('filter').value;
  $('cases').innerHTML = rows.filter(row => (!term || `${row.case_id} ${row.title} ${row.module}`.toLowerCase().includes(term)) && (!filter || (filter === 'reviewed' ? row.reviewed : row.current_status === filter)))
    .map(row => `<tr><td class="id">${esc(row.case_id)}</td><td class="title">${esc(row.title)}<br><small>${esc(row.module)}</small></td><td class="${row.status}">${esc(row.original_status === 'skipped' ? '阻塞 / 未执行' : labels[row.status])}</td><td class="${row.current_status}">${esc(labels[row.current_status])}${row.reviewed ? '（人工）' : ''}</td><td>${esc(row.saved?.updated_by ? [...(snapshot?.history || [])].reverse().find(event => event.case_id === row.case_id)?.actor_name : '')}<br><small>${esc(time(row.saved?.updated_at))}</small></td><td><button data-edit="${esc(row.case_id)}" ${writable() ? '' : 'disabled'}>复核</button> <a href="#${esc(row.result_id)}" data-original>原始详情</a></td></tr>`).join('');
  $('bar-state').textContent = snapshot ? `${stale ? '复核数据待刷新' : '复核已连接'} · 人工覆盖 ${rows.filter(row => row.reviewed).length}` : '原始执行结果';
  $('revision').textContent = snapshot ? `r${snapshot.revision}` : '';
  $('audit').innerHTML = snapshot ? snapshot.history.slice().reverse().map(event => `<li><button data-edit="${esc(event.case_id)}" ${writable() ? '' : 'disabled'}>${esc(event.case_id)}</button>　${esc(event.actor_name)}　${esc(time(event.at))}　r${event.revision}<br>${esc(event.before ? labels[event.before.business_status] : '原始判定')} → ${esc(event.after ? labels[event.after.business_status] : '恢复原判')}<br>${esc(event.after?.business_reason || '恢复原始执行判定')}</li>`).join('') || '<li>尚无人工修改。</li>' : '<li>登录后查看修改记录。</li>';
  currentButton();
}
function currentCase() { return base.rows.find(row => location.hash.slice(1).split('/')[0] === row.result_id); }
function currentButton() { $('review-current').hidden = !currentCase(); }
async function sync() {
  if (!auth.authenticated || syncing || busy) return false;
  const epoch = generation; syncing = true;
  try {
    const value = await auth.request('/rest/v1/rpc/ai_review_snapshot', { p_report_id: base.identity.report_id, p_source_digest: base.identity.source_digest });
    if (generation !== epoch || !auth.authenticated) return false;
    const valid = validateSnapshot(value, base, auth.userId);
    if (snapshot && valid.revision < snapshot.revision) throw Error('云端版本回退，未应用更改。');
    snapshot = valid; stale = false; notice(`已连接云端 r${snapshot.revision}。复核结果每5秒同步，原始执行证据保留。`); return true;
  } catch (error) { if (generation === epoch) { stale = true; notice(error.message + ' 当前保留上次确认的数据，提交已暂停。', true); } return false; }
  finally { syncing = false; render(); }
}
function open(caseId) {
  $('dialog').showModal();
  if (caseId) { $('search').value = caseId; $('filter').value = ''; render(); if (writable()) editCase(caseId); }
}
function editCase(caseId) {
  if (!writable()) return;
  remember(); const row = currentRows(base, snapshot).find(row => row.case_id === caseId);
  if (!row) return;
  edit = { caseId, version: row.saved.version };
  const draft = drafts.get(caseId) || { status: row.current_status, reason: row.reviewed ? row.current_reason : '', categories: row.saved.override?.failure_categories.join('、') || '' };
  $('edit-title').textContent = `${row.case_id}　${row.title}`;
  $('original').textContent = `原始执行：${labels[row.status]}。执行时间：${row.executed_at_ms ? time(row.executed_at_ms) : '未执行'}\n${row.reason || '完整步骤和原始请求响应请查看原始详情。'}\n当前复核：${labels[row.current_status]}${row.reviewed ? '\n' + row.current_reason : ''}`;
  $('evidence').href = '#' + row.result_id;
  $('edit-status').value = draft.status; $('reason').value = draft.reason; $('categories').value = draft.categories;
  $('edit').hidden = false; $('rebase').hidden = true; $('edit-message').textContent = ''; formMode(); render(); $('edit').scrollIntoView({ block: 'nearest' });
}
$('cases').addEventListener('click', event => {
  const button = event.target.closest('[data-edit]'); if (button) editCase(button.dataset.edit);
  if (event.target.closest('[data-original]')) $('dialog').close();
});
$('audit').addEventListener('click', event => { const button = event.target.closest('[data-edit]'); if (button) editCase(button.dataset.edit); });
$('open').onclick = () => open(); $('account').onclick = () => open(); $('review-current').onclick = () => open(currentCase()?.case_id);
$('close').onclick = () => { if (!busy) { remember(); $('dialog').close(); } };
$('dialog').addEventListener('cancel', event => { if (busy) event.preventDefault(); else remember(); });
$('search').oninput = render; $('filter').onchange = render; $('edit-status').onchange = () => { formMode(); remember(); };
$('reason').oninput = remember; $('categories').oninput = remember;
$('cancel-edit').onclick = () => { if (!busy) { remember(); edit = null; $('edit').hidden = true; render(); } };
$('login').onsubmit = async event => {
  event.preventDefault(); if (busy) return; busy = true; $('login-button').disabled = true;
  const password = $('password').value; $('password').value = '';
  try { await auth.login($('email').value.trim(), password); } catch (error) { notice(error.message, true); }
  finally { busy = false; $('login-button').disabled = false; render(); }
  if (auth.authenticated) await sync();
};
$('logout').onclick = async () => { if (busy) return; await auth.logout(); render(); };
$('refresh').onclick = () => sync();
$('rebase').onclick = async () => {
  if (!edit) return; remember(); const caseId = edit.caseId;
  if (await sync()) { editCase(caseId); $('edit-message').textContent = '已读取最新版本并保留草稿，请核对后重新提交。'; }
};
$('edit-form').onsubmit = async event => {
  event.preventDefault(); if (!writable() || !edit) return; remember();
  const { caseId, version } = edit, epoch = generation;
  const status = $('edit-status').value;
  const override = status === 'reset' ? null : { business_status: status, business_reason: $('reason').value.trim(),
    failure_categories: ['fail', 'pending_fix'].includes(status) ? [...new Set($('categories').value.split(/[,，、]/).map(item => item.trim()).filter(Boolean))] : [] };
  if (!validOverride(override)) { $('edit-message').textContent = '请填写有效复核理由，问题分类最多20项，每项不超过100字。'; return; }
  busy = true; render(); $('edit-message').textContent = '正在保存，请勿重复提交。';
  try {
    const value = await auth.request('/rest/v1/rpc/ai_review_save', { p_report_id: base.identity.report_id, p_source_digest: base.identity.source_digest, p_case_id: caseId, p_base_version: version, p_override: override });
    if (generation !== epoch) return;
    const valid = validateSnapshot(value, base, auth.userId);
    if (snapshot && valid.revision < snapshot.revision) throw Error('云端版本回退。');
    snapshot = valid; stale = false; drafts.delete(caseId); edit = null; $('edit').hidden = true; notice(`已保存复核 r${snapshot.revision}。原始执行结果和证据保留。`);
  } catch (error) {
    if (generation === epoch) { stale = true; $('edit-message').textContent = error.message; $('rebase').hidden = false; notice('保存未确认或版本冲突，草稿已保留。请先查看最新版本。', true); }
  } finally { busy = false; render(); }
};
window.addEventListener('hashchange', currentButton);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
setInterval(() => { if (!document.hidden) sync(); }, 5000);
render();
try { if (await auth.restore()) await sync(); } catch (error) { notice(error.message, true); render(); }
