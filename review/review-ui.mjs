const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const statusOptions=(labels,current,display)=> (display&&display!==labels[current]?`<option value="original" selected disabled>${esc(display)}</option>`:'')+Object.entries({...labels,reset:'恢复原判'}).map(([value,label])=>`<option value="${value}" ${value===current&&(!display||display===labels[current])?'selected':''}>${esc(label)}</option>`).join('');
export function createReviewUI(shadow,base,labels){
  const css=name=>{const url=new URL(name,import.meta.url);url.search=new URL(import.meta.url).search;return url.href};
  shadow.innerHTML=`<link rel="stylesheet" href="${css('./review-shared.css')}"><link rel="stylesheet" href="${css('./review-panel.css')}">
  <nav class="bar report-review-actions" aria-label="人工复核"><span id="bar-state" class="bar-state" hidden></span><button id="open" class="review-account-button" type="button">人工复核</button><button id="account" class="review-account-button" type="button">复核登录</button></nav>
  <dialog id="dialog" class="inline-review-host workspace-dialog" aria-labelledby="workspace-title"><header class="inline-review-heading"><h2 id="workspace-title">${esc(base.title)}</h2><div class="heading-actions"><button id="workspace-account" class="review-account-button" type="button">复核登录</button><button id="close" aria-label="关闭复核工作区" type="button">×</button></div></header><div class="workspace-body">
  <p class="muted">查看当前复核结果和修改记录。原始执行结果、完整步骤及证据保留。</p>
  <p id="notice" class="notice" role="status">未登录，当前显示原始执行结果。</p><div id="metrics" class="metrics"></div>
  <div class="actions filters"><input id="search" type="search" placeholder="搜索用例编号或名称" aria-label="搜索用例"><details id="case-number-filter"></details><select id="filter" aria-label="筛选复核状态"><option value="">全部状态</option>${Object.entries(labels).map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('')}<option value="reviewed">已人工复核</option></select><button id="refresh" type="button">拉取最新复核</button></div>
  <div class="table-wrap"><table><thead><tr><th>用例编号</th><th>用例名称</th><th>原始执行</th><th>当前复核</th><th>修改人 / 时间</th><th>操作</th></tr></thead><tbody id="cases"></tbody></table></div>
  <details id="audit-section"><summary>复核修改记录 <span id="revision"></span></summary><ol id="audit" class="audit"><li>登录后查看修改记录。</li></ol></details>
  </div></dialog>
  <dialog id="account-dialog" class="inline-review-host" data-mode="login" aria-labelledby="account-title"><header class="inline-review-heading"><h2 id="account-title">复核登录与账号</h2><button id="account-close" aria-label="关闭复核登录" type="button">×</button></header><div class="account-body inline-review-embedded">
  <p id="auth-message" class="notice" role="status">登录后可提交复核，所有修改保留记录。</p>
  <form id="login" class="auth"><div><label for="email">邮箱</label><input id="email" type="email" required autocomplete="username" placeholder="已获授权的工作邮箱"></div><div><label for="password">密码</label><input id="password" type="password" required autocomplete="current-password" placeholder="输入登录密码"></div><button id="login-button" class="primary" type="submit">登录并连接</button></form>
  <div id="signed" hidden><p id="actor"></p><p id="expiry" class="muted"></p><button id="logout" type="button">退出登录</button></div><p class="muted account-note">登录有效期最长48小时。</p>
  </div></dialog>
  <dialog id="edit" class="inline-review-host" aria-labelledby="edit-dialog-title"><header class="inline-review-heading"><h2 id="edit-dialog-title">提交用例复核</h2><button id="edit-close" aria-label="关闭用例复核" type="button">×</button></header><div class="editor-content inline-review-embedded"><form id="edit-form">
  <div class="inline-review-scroll"><div class="inline-review-fields">
  <div class="dialog-heading"><div><p class="eyebrow">MANUAL REVIEW</p><h2 id="edit-title"></h2></div><span id="edit-version"></span></div><p id="edit-question"></p>
  <details class="original"><summary>查看原始执行结果（保留）</summary><p id="original"></p></details>
  <div class="current-result"><strong>云端当前结果</strong><p id="edit-current"></p></div><a id="evidence" target="_blank" rel="noopener">查看原始执行步骤和证据</a>
  <label for="edit-status">复核结果</label><select id="edit-status">${statusOptions(labels)}</select>
  <label for="reason">复核理由 <span>必填；恢复原判除外</span></label><textarea id="reason" maxlength="6000" rows="4" placeholder="写明核对依据，以及为什么需要调整判定"></textarea>
  <div id="categories-field"><label for="categories">问题分类 <span>多个分类用逗号隔开</span></label><input id="categories" list="review-category-options" maxlength="2000" placeholder="选择或输入问题分类"><datalist id="review-category-options">${(base.config.review_categories||['任务','AI','前端']).map(v=>`<option value="${esc(v)}"></option>`).join('')}</datalist></div>
  <p id="edit-message" role="alert"></p><button id="rebase" type="button" hidden>查看最新版本并保留草稿</button>
  </div></div><div class="dialog-actions"><button id="cancel-edit" type="button">暂不保存</button><button id="save" class="primary" type="submit">提交更新</button></div>
  </form></div></dialog>`;
}
