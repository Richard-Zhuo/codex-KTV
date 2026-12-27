import { createEmployeeApiClient, HttpApiError, HttpTransportError } from './api-client.js';
import { createEmployeeServerState } from './server-state.js';
import { createEmployeeCommandFlow } from './command-flow.js';
import { createPendingCommandJournal } from './pending-command-journal.js';
import { prepareAdminDecision } from './admin-approval.js';
import { catalogOptionRow, renderAdminDecisionDialog, renderAdminPage } from './admin-view.js';

export function prepareCatalogForm(action,id,fields) {
  const str=name=>String(fields.get(name)??'').trim();
  const integer=name=>Number(str(name));
  const cents=name=>Math.round(Number(str(name))*100);
  const base={id:action==='createCatalogProduct'?str('id'):id,name:str('name'),active:fields.has('active'),sortOrder:integer('sortOrder')};
  if(action==='updateCatalogPackage') {
    const basePriceCents=cents('basePriceCents'),includedValueCents=cents('includedValueCents');
    return {...base,basePriceCents,includedValueCents,priceCents:basePriceCents+includedValueCents};
  }
  if(!['createCatalogProduct','updateCatalogProduct'].includes(action))throw new TypeError('目录命令无效');
  const ids=fields.getAll('optionId'), names=fields.getAll('optionName'), quantities=fields.getAll('optionQuantity'), prices=fields.getAll('optionPrice');
  return {...base,sellable:fields.has('sellable'),saleOptions:ids.map((id,i)=>({id,name:names[i],baseQuantity:Number(quantities[i]),priceCents:Math.round(Number(prices[i])*100)})),...(action==='createCatalogProduct'?{category:str('category'),baseUnit:str('baseUnit'),inventoryManaged:fields.has('inventoryManaged')}: {})};
}

export function mountAdminApp({
  app,
  client = createEmployeeApiClient(),
  eventTarget = globalThis.window,
  readLoginForm = form => new FormData(form),
  readDecisionForm = form => new FormData(form),
  readManagementForm = form => new FormData(form),
  journal = createPendingCommandJournal(),
  randomUUID = () => crypto.randomUUID(),
  confirmAccountAction = message => globalThis.window?.confirm?.(message) ?? false,
  confirmLogout = message => globalThis.window?.confirm?.(message) ?? false,
  modal = globalThis.document?.querySelector('#admin-modal')
} = {}) {
  if (!app || typeof app.addEventListener !== 'function' ||
      typeof client.getAdminSnapshot !== 'function' ||
      typeof client.executeCommand !== 'function') {
    throw new TypeError('Invalid formal admin entry');
  }
  const api = Object.freeze({
    ...client,
    getSnapshot: options => client.getAdminSnapshot(options)
  });
  const state = createEmployeeServerState(api);
  const flow = createEmployeeCommandFlow({ api, state, journal, randomUUID });
  let principalId = null;
  let activeDecision = null;
  let lastError = null;
  let permissionBusy = false, permissionSaved = false;

  function closeDecision() {
    activeDecision = null;
    if (modal?.open) modal.close();
  }

  function display(model) {
    if (model.phase === 'login' || model.error?.code === 'authorization_denied') {
      closeDecision();
      flow.suspend();
      principalId = null;
      permissionSaved = false;
      lastError = null;
    } else if (model.phase !== 'ready') {
      closeDecision();
    } else if (model.session?.principalId !== principalId) {
      closeDecision();
      flow.suspend();
      flow.restore();
      principalId = model.session?.principalId ?? null;
      lastError = null;
    }
    app.innerHTML = renderAdminPage(model, {
      flowStatus: flow.getStatus(), lastError, permissionBusy, permissionSaved
    });
  }
  state.subscribe(display);
  display(state.getState());

  app.addEventListener('submit', async event => {
    const form = event.target;
    if (form?.dataset?.catalogAction || form?.dataset?.permissionIndex !== undefined) {
      event.preventDefault();
      const model = state.getState();
      if (permissionBusy || !state.isWritable() || flow.getStatus().phase !== 'idle') return;
      lastError=null; permissionSaved=false;
      try {
        const fields=readManagementForm(form);
        if (form.dataset.catalogAction) {
          if (!model.session.permissionIds.includes('catalog.manage') || !model.snapshot.view.catalog) return;
          const action=form.dataset.catalogAction;
          const command=prepareCatalogForm(action,form.dataset.id,fields);
          const outcome=await flow.submit(action,command);
          lastError=outcome.error??null;
        } else {
          if (!['backend.view','identity.manage'].every(id=>model.session.permissionIds.includes(id))) return;
          const index=Number(form.dataset.permissionIndex);
          const employee=model.snapshot.view.permissionManagement?.[index];
          if (!employee?.principalId || !Number.isSafeInteger(index) || index<0) return;
          const managementAction=event.submitter?.dataset?.managementAction;
          if(managementAction==='status'&&employee.principalId===model.session.principalId)return;
          if(managementAction==='reset'&&(!model.snapshot.view.canResetEmployeePassword||!employee.enabled||employee.principalId===model.session.principalId))return;
          if(managementAction==='reset'&&!String(fields.get('newPassword')??''))throw new HttpApiError('invalid_input',400);
          if(managementAction&&!confirmAccountAction(managementAction==='status'?(employee.enabled?'确认停用该员工账号？旧会话将立即失效。':'确认启用该员工账号？'):'确认重置该员工密码？旧会话将立即失效。'))return;
          const permissionIds=fields.getAll('permissionIds');
          // Disabled self-lockout checkboxes are intentionally not submitted by FormData.
          if(employee.principalId===model.session.principalId) for(const id of ['backend.view','identity.manage']) if(!permissionIds.includes(id))permissionIds.push(id);
          permissionBusy=true;
          display(model);
          try {
            const result=managementAction==='status'?await api.setEmployeeAccountStatus({targetPrincipalId:employee.principalId,enabled:!employee.enabled}):
              managementAction==='reset'?await api.resetAdminEmployeePassword({targetPrincipalId:employee.principalId,newPassword:String(fields.get('newPassword'))}):
              await api.saveEmployeePermissions({targetPrincipalId:employee.principalId,permissionIds,policyAttributeIds:fields.getAll('policyAttributeIds')});
            if(result?.ok!==true)throw new HttpApiError('internal_error',200);
            permissionSaved=managementAction==='status'?'账号状态已更新':managementAction==='reset'?'密码已重置':true;
          } finally {
            // Even an unknown transport outcome requires a fresh server read before new writes.
            try { await state.reconnect(); } finally { permissionBusy=false; }
          }
        }
      } catch(error) { lastError=error; }
      display(state.getState());
      return;
    }
    if (event.target?.id !== 'admin-login') return;
    event.preventDefault();
    const submit = form.querySelector?.('[type=submit]');
    if (submit) submit.disabled = true;
    const fields = readLoginForm(form);
    lastError = null;
    await state.login(String(fields.get('loginIdentifier') ?? ''),
      String(fields.get('password') ?? ''));
  });

  app.addEventListener('change', event=>{
    const target=event.target;
    if(target?.hasAttribute?.('data-review-person')) for(const row of app.querySelectorAll('[data-review-person-index]')) row.hidden=!!target.value&&row.dataset.reviewPersonIndex!==target.value;
    if(target?.hasAttribute?.('data-permission-person')) for(const form of app.querySelectorAll('[data-permission-index]')) form.hidden=form.dataset.permissionIndex!==target.value;
  });
  app.addEventListener('input',event=>{
    const form=event.target?.closest?.('form[data-catalog-action="updateCatalogPackage"]');
    if(form) {
      const value=Math.round(Number(form.elements.basePriceCents.value)*100)+Math.round(Number(form.elements.includedValueCents.value)*100);
      form.elements.priceCents.value=(value/100).toFixed(2);
    }
  });
  app.addEventListener('click', async event => {
    const target = event.target?.closest?.('[data-action]');
    const action = target?.dataset?.action;
    if(permissionBusy)return;
    if(['adminAddOption','adminRemoveOption'].includes(action)) {
      event.preventDefault();
      if(!state.isWritable()||flow.getStatus().phase!=='idle'||!state.getState().session.permissionIds.includes('catalog.manage'))return;
      if(action==='adminAddOption')target.closest('form').querySelector('[data-catalog-options]').insertAdjacentHTML('beforeend',catalogOptionRow({id:'',name:'',baseQuantity:1,priceCents:0}));
      else target.closest('[data-catalog-option]').remove();
      return;
    }
    if (!['adminLogout', 'adminRefresh', 'adminDecide',
      'adminRetryUnknown', 'adminRefreshKnown'].includes(action)) return;
    event.preventDefault();
    if (action === 'adminDecide') {
      const index = Number(target.dataset.index);
      const direction = target.dataset.decision;
      const model = state.getState();
      const item = model.snapshot?.view?.reviewQueue?.[index];
      if (!Number.isSafeInteger(index) || index < 0 ||
          !state.isWritable() || flow.getStatus().phase !== 'idle' ||
          !['approve', 'reject'].includes(direction) ||
          item?.[direction === 'approve' ? 'canApprove' : 'canReject'] !== true) return;
      activeDecision = { item, index, direction,
        revision: model.snapshot.revision,
        actor: model.session.principalId };
      modal.innerHTML = renderAdminDecisionDialog(item, direction);
      modal.showModal();
      return;
    }
    target.disabled = true;
    try {
      if (action === 'adminLogout') {
        if (['sending', 'unknown', 'foreign', 'storage-unavailable']
          .includes(flow.getStatus().phase) &&
          !confirmLogout('上一笔操作结果可能仍待确认。退出后本标签页保留原请求记录，请由原账号重新登录核对。确定退出？')) {
          target.disabled = false;
          return;
        }
        closeDecision();
        await state.logout();
      } else if (action === 'adminRefresh') {
        lastError = null;
        await state.reconnect();
      } else if (action === 'adminRetryUnknown') {
        const outcome = await flow.retryUnknown();
        lastError = outcome.error ?? null;
      } else {
        const refreshed = await flow.refreshKnownResult();
        lastError = refreshed ? null : new HttpTransportError('network');
      }
    } catch (error) {
      lastError = error;
    }
    display(state.getState());
  });

  modal?.addEventListener?.('click', event => {
    if (event.target?.closest?.('[data-action="adminCancelDecision"]')) {
      event.preventDefault();
      closeDecision();
    }
  });
  modal?.addEventListener?.('submit', async event => {
    if (event.target?.id !== 'admin-decision') return;
    event.preventDefault();
    const selected = activeDecision;
    const model = state.getState();
    if (!selected || permissionBusy || !state.isWritable() || flow.getStatus().phase !== 'idle') {
      closeDecision();
      return;
    }
    if (model.snapshot.revision !== selected.revision ||
        model.session.principalId !== selected.actor ||
        model.snapshot.view.reviewQueue[selected.index] !== selected.item) {
      closeDecision();
      lastError = new HttpApiError('revision_conflict', 409);
      await state.reconnect();
      display(state.getState());
      return;
    }
    let command;
    try {
      const fields = readDecisionForm(event.target);
      command = prepareAdminDecision(selected.item, selected.direction,
        String(fields.get('decisionNote') ?? ''));
    } catch {
      lastError = new HttpApiError('invalid_input', 400);
      display(state.getState());
      return;
    }
    const submit = event.target.querySelector?.('[type=submit]');
    if (submit) submit.disabled = true;
    closeDecision();
    lastError = null;
    try {
      const outcome = await flow.submit(command.action, command.payload);
      lastError = outcome.error ?? null;
    } catch (error) {
      lastError = error;
    }
    display(state.getState());
  });

  eventTarget?.addEventListener?.('offline', () =>
    state.markUnavailable(new HttpTransportError('network')));
  eventTarget?.addEventListener?.('online', () => { void state.reconnect(); });
  void state.bootstrap();
  return Object.freeze({ state, api, flow });
}

if (globalThis.document?.body?.dataset?.appEntry === 'admin') {
  mountAdminApp({ app: document.querySelector('#app') });
}