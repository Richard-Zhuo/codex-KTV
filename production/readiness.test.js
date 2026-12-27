import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProductionConfig } from './config.js';
import { catalogReadiness,mappingReadiness,productionApiGate } from './readiness.js';
import { validateMappingPlan } from './mapping.js';
import { initialState } from '../rules.js';
import { assertFixtureEnvironment } from '../test-support/destructive-safety.js';
import { acquireMySqlFixtureLock } from '../test-support/mysql-fixture-lock.js';
import { applyPolicyAttributeMigration } from '../test-support/mysql-policy-attributes-fixture.js';
import { createHttpApiFromEnv } from '../http/bootstrap.js';
const env={NODE_ENV:'production',KTV_HTTP_ENV:'production',KTV_API_MODE:'enabled',KTV_STORE_ID:'synthetic-store',KTV_LEDGER_ID:'synthetic-ledger',KTV_BUSINESS_TIME_ZONE:'Asia/Shanghai',KTV_MYSQL_URL:'mysql://synthetic:nonlive@127.0.0.1/synthetic_production',KTV_PUBLIC_ORIGIN:'https://synthetic.invalid',KTV_BUSINESS_DATE_CUTOFF:'06:00',KTV_SESSION_RULE_VERSION:'opening-hours-v1',DEVICE_CONTROL_MODE:'disabled',KTVSKY_LIVE_CONTROL_ENABLED:'false'};
test('production config preserves explicit timezone, 06:00 cutoff, session rules and OFF gate',()=>{
  const c=validateProductionConfig(env);assert.equal(c.timeZone,'Asia/Shanghai');assert.equal(c.businessCutoff,'06:00');assert.equal(c.liveControlEnabled,false);
  assert.equal(c.sessions.DAY,'14:00–18:00');assert.equal(c.sessions.NIGHT,'18:00–02:00');
  assert.equal(JSON.stringify(c).includes('nonlive'),false);
});
test('production startup rejects invalid or incomplete config before connecting',()=>{
  const patches=[{KTV_BUSINESS_DATE_CUTOFF:'12:00'},{KTV_BUSINESS_TIME_ZONE:'Unknown/Zone'},{KTV_BUSINESS_TIME_ZONE:''},{KTV_MYSQL_URL:''},{KTV_MYSQL_URL:'mysql://u:p@localhost/jbhh_ktv_test'},{KTV_MYSQL_URL:'mysql://u@localhost/live'},{DEVICE_CONTROL_MODE:'guess'},{KTVSKY_LIVE_CONTROL_ENABLED:'true'},{KTVSKY_LIVE_CONTROL_ENABLED:undefined},{KTV_BUSINESS_DATE_CUTOFF:'02:00'},{KTV_SESSION_RULE_VERSION:'unknown'},{KTV_API_MODE:'disabled'},{KTV_INSECURE_COOKIE:'true'},{KTV_PUBLIC_ORIGIN:'http://store.invalid'},{KTV_HTTP_ENV:'development'}];
  for(const patch of patches)assert.throws(()=>validateProductionConfig({...env,...patch}));
  assert.throws(()=>createHttpApiFromEnv({NODE_ENV:'production'}));
  for(const key of ['NODE_ENV','KTV_HTTP_ENV','KTV_DEPLOYMENT_ENV'])for(const value of ['Production',' production ','prod','live','staging','unknown',''])assert.throws(()=>createHttpApiFromEnv({[key]:value}));
  assert.throws(()=>createHttpApiFromEnv({KTV_DEPLOYMENT_ENV:'production',KTV_HTTP_ENV:'development',KTV_API_MODE:'enabled'}),{code:'PRODUCTION_CONFIG_INVALID'});
});
test('catalog readiness reports exact DAY half/dozen, unchanged singles and null inventory',()=>{
  const state=initialState(),before=JSON.stringify(state),r=catalogReadiness(state);
  assert.equal(r.products.filter(p=>p.inventoryManaged && p.count===null).length,24);
  assert.equal(Object.keys(state.inventory).length,22);
  assert.deepEqual(Object.keys(state.consumables),['cons_tissue','cons_straw']);
  for(const p of r.products.filter(p=>p.sellable&&['ORDINARY_BEER','BEVERAGE','PREMIUM_BEER'].includes(p.priceCategory))) {
    const dozen=p.priceCategory==='PREMIUM_BEER'?12000:10000;
    assert.equal(p.day.find(o=>o.id==='dozen').priceCents,dozen);assert.equal(p.day.find(o=>o.id==='half').priceCents,dozen/2);
    assert.equal(p.day.find(o=>o.id==='single').priceCents,p.night.find(o=>o.id==='single').priceCents);
  }
  assert.ok(r.blockers.some(b=>b.code==='OPENING_INVENTORY_REQUIRED'));assert.equal(JSON.stringify(state),before);
  for(const stock of [...Object.values(state.inventory),...Object.values(state.consumables)])stock.count=0;
  assert.equal(catalogReadiness(state).blockers.length,0);
});
test('missing catalog classification, options and invalid DAY option block readiness without guesses',()=>{
  const state=initialState(),p=state.catalog.products.find(p=>p.id==='bw');
  delete p.priceCategory;assert.ok(catalogReadiness(state).blockers.some(b=>b.code==='PRICE_CATEGORY_MISSING_OR_UNKNOWN'));
  p.priceCategory='unknown';assert.ok(catalogReadiness(state).blockers.some(b=>b.code==='PRICE_CATEGORY_MISSING_OR_UNKNOWN'));
  p.priceCategory='ORDINARY_BEER';p.saleOptions=[];assert.ok(catalogReadiness(state).blockers.some(b=>b.code==='SALE_OPTIONS_MISSING'));
  p.saleOptions=[{id:'dozen',baseQuantity:11,priceCents:10000}];assert.ok(catalogReadiness(state).blockers.some(b=>b.code==='DAY_PRICE_INCOMPLETE'));
});
test('required mappings need explicit confirmation and enabled target; report masks device IDs',()=>{
  const rooms=[{id:'V01'},{id:'V06'}],rows=[{internal_room_id:'V06',provider:'ktvsky',external_device_id:'synthetic-device-674B',enabled:1}];
  assert.equal(mappingReadiness(rooms,rows,[],true).blockers.length,2);
  const facts=[{internalRoomId:'V06',provider:'ktvsky',externalDeviceId:'synthetic-device-674B',enabled:true,source:'human-confirmed'}];
  const r=mappingReadiness(rooms,rows,facts,true);assert.equal(r.blockers.length,1);assert.equal(r.checklist[1].status,'CONFIRMED_ENABLED');
  assert.equal(JSON.stringify(r).includes('synthetic-device-674B'),false);
});
test('mapping input rejects guesses, duplicate devices and unknown provider',()=>{
  const m={internalRoomId:'V06',provider:'ktvsky',externalDeviceId:'synthetic',enabled:false,source:'human-confirmed',confirmedAt:'2026-10-08T00:00:00Z',confirmedBy:'synthetic-operator'};
  const p={configVersion:'v1',environment:'test',database:'jbhh_ktv_test',storeId:'s',ledgerId:'l',approved:false,mappings:[m]};
  validateMappingPlan(p);
  assert.throws(()=>validateMappingPlan({...p,mappings:[{...m,source:'guessed'}]}));
  assert.throws(()=>validateMappingPlan({...p,mappings:[m,{...m,internalRoomId:'V01'}]}));
  assert.throws(()=>validateMappingPlan({...p,mappings:[{...m,provider:'unknown'}]}));
});
test('readiness gate blocks all API writes and worker on blockers or exceptions, with safe diagnostics',async()=>{
  for(const read of [async()=>({ready:false,blockers:[{code:'ROOM_MAPPING_REQUIRED'}]}),async()=>{throw Error('sensitive SQL detail');}]) {
    let executed=0,started=0,body='',status=0;const logged=[];
    const gate=productionApiGate({handle:()=>{executed++;return true;}},read,{logger:{error:e=>logged.push(e)},start:()=>started++});
    assert.equal(await gate.handle({url:'/api/v1/commands/open'},{writeHead:s=>status=s,end:b=>body=b}),true);
    assert.equal(status,503);assert.equal(JSON.parse(body).error.code,'service_unavailable');assert.equal(executed,0);assert.equal(started,0);
    assert.equal(JSON.stringify(logged).includes('sensitive SQL detail'),false);
  }
});
test('successful readiness starts worker once and delegates authenticated API',async()=>{
  let started=0,executed=0;
  const gate=productionApiGate({handle:async()=>{executed++;return true;}},async()=>({ready:true}),{start:()=>started++});
  await gate.handle({url:'/api/v1/auth/session'},{});await gate.handle({url:'/api/v1/store/snapshot'},{});
  assert.equal(started,1);assert.equal(executed,2);
});
test('production destructive fixture guards run before any SQL',async()=>{
  for(const key of ['NODE_ENV','KTV_HTTP_ENV','KTV_DEPLOYMENT_ENV'])for(const value of ['production','Production',' production ','prod','live','staging','unknown',''])assert.throws(()=>assertFixtureEnvironment({[key]:value}),{code:'PRODUCTION_FIXTURE_DENIED'});
  assertFixtureEnvironment({NODE_ENV:'test'});
  const saved=Object.fromEntries(['NODE_ENV','KTV_HTTP_ENV','KTV_DEPLOYMENT_ENV'].map(key=>[key,process.env[key]]));
  let sql=0;const c={query:async()=>{sql++;},execute:async()=>{sql++;}};
  try{
    for(const key of Object.keys(saved))for(const value of ['production','Production',' production ','prod','live','staging','unknown','']) {
      for(const name of Object.keys(saved))delete process.env[name];process.env[key]=value;
      await assert.rejects(acquireMySqlFixtureLock(c),{code:'PRODUCTION_FIXTURE_DENIED'});
      await assert.rejects(applyPolicyAttributeMigration(c,[]),{code:'PRODUCTION_FIXTURE_DENIED'});
    }
    assert.equal(sql,0);
  }finally{for(const [key,value] of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('explicit live gate requires required mode and a scoped production gateway, without remote calls',async()=>{
 const {createProductionKtvSkyGateway,validKtvSkyCredentials}=await import('../devices/ktvsky-gateway.js');
 assert.throws(()=>validateProductionConfig({...env,KTVSKY_LIVE_CONTROL_ENABLED:'true'}));
 assert.equal(validateProductionConfig({...env,DEVICE_CONTROL_MODE:'required',KTVSKY_LIVE_CONTROL_ENABLED:'true'}).liveControlEnabled,true);
 assert.equal(validKtvSkyCredentials({telno:'synthetic',password:'synthetic'}),false);
 assert.throws(()=>createProductionKtvSkyGateway({telno:'synthetic',password:'synthetic'}));
 const gateway=createProductionKtvSkyGateway({telno:'synthetic',password:'synthetic',storeId:'123'});assert.equal(gateway.productionEnabled,true);assert.equal(gateway.testOnly,false);
 await assert.rejects(gateway.openRoom({provider:'ktvsky',externalDeviceId:'synthetic',workflowId:'synthetic',stepId:'synthetic',countdownSeconds:60,targetEndAt:'2026-10-08T10:00:00Z'}),{code:'SAFE_VALIDATION_REQUIRED'});
});

test('required live readiness rejects each missing or unconfirmed mapping and missing credential field',async()=>{
 const {deviceReadinessBlockers}=await import('./readiness.js');
 const config={deviceControlMode:'required',liveControlEnabled:true,timeZone:'Asia/Shanghai'},credential={telno:'synthetic',password:'synthetic',storeId:'123'},rooms=[{id:'V01'}];
 const mapping={internal_room_id:'V01',provider:'ktvsky',external_device_id:'synthetic-device',enabled:1};
 const fact={internalRoomId:'V01',provider:'ktvsky',externalDeviceId:'synthetic-device',enabled:true,source:'human-confirmed'};
 const good=mappingReadiness(rooms,[mapping],[fact],true);assert.deepEqual(deviceReadinessBlockers(config,credential,good),[]);
 for(const key of Object.keys(credential))assert.ok(deviceReadinessBlockers(config,{...credential,[key]:''},good).length);
 for(const [rows,facts] of [[[],[fact]],[[mapping],[]],[[{...mapping,enabled:0}],[fact]],[[{...mapping,provider:'fake'}],[{...fact,provider:'fake'}]]])assert.ok(deviceReadinessBlockers(config,credential,mappingReadiness(rooms,rows,facts,true)).length);
});
