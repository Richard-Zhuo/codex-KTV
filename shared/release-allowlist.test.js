import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {posix} from 'node:path';
import * as vm from 'node:vm';
import {runtimePath} from './release-artifact.js';

const root=new URL('../',import.meta.url);
const guards=new Set(['test-support/destructive-safety.js','rehearsal/scope.js']);

async function javascriptFiles(directory=''){
 const files=[];
 for(const entry of await readdir(new URL(directory,root),{withFileTypes:true})){
  const path=directory+entry.name;
  if(entry.isDirectory()){
   // Descend only into release roots or the two narrowly excluded fixture roots.
   if(directory||runtimePath(path+'/__probe__.js')||path==='test-support'||path==='rehearsal')
    files.push(...await javascriptFiles(path+'/'));
  }else if(entry.isFile()&&path.endsWith('.js'))files.push(path);
 }
 return files;
}

function staticSpecifiers(source,path){
 // The native parser recognizes all static ESM imports and re-exports without
 // linking or evaluating any module. Keep ordinary npm test usable without the VM flag.
 if(vm.SourceTextModule)return new vm.SourceTextModule(source,{identifier:path}).moduleRequests.map(request=>request.specifier);
 return [...source.matchAll(/\b(?:import\s+(?:[^;'"]*?\bfrom\s*)?|export\s+(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*)['"]([^'"]+)['"]/g)].map(match=>match[1]);
}

test('only the two exact safety guards enter the release and case files remain excluded',async t=>{
 for(const path of guards)assert.equal(runtimePath(path),true,path);
 for(const path of ['ui/report-export.js','http/report-details.js'])assert.equal(runtimePath(path),true,path);
 assert.equal(runtimePath('ui/report-export.test.js'),false);
 for(const path of ['production/activation-windows.case.js','test-support/runtime-tls.js','rehearsal/artifact.js','shared/example.case.js','example.case.js','test-support/other.js','rehearsal/other.js'])
  assert.equal(runtimePath(path),false,path);
 const fixtures=(await javascriptFiles()).filter(path=>/^(test-support|rehearsal)\//.test(path));
 for(const path of fixtures)assert.equal(runtimePath(path),guards.has(path),path);
 t.diagnostic('fixture JavaScript files checked: '+fixtures.length);
});

test('every packaged JavaScript static relative import and re-export resolves within the release',async t=>{
 const files=(await javascriptFiles()).filter(runtimePath);
 const included=new Set(files);
 const broken=[];
 let checked=0;
 for(const path of files){
  const source=await readFile(new URL(path,root),'utf8');
  for(const specifier of staticSpecifiers(source,path)){
   if(!specifier.startsWith('./')&&!specifier.startsWith('../'))continue;
   checked++;
   const target=posix.normalize(posix.join(posix.dirname(path),specifier));
   if(!runtimePath(target)||!included.has(target))broken.push(path+' -> '+specifier+' ('+target+')');
  }
 }
 t.diagnostic('packaged JavaScript files: '+files.length+'; static relative references: '+checked+'; broken: '+broken.length+'; parser: '+(vm.SourceTextModule?'native ESM':'source pattern'));
 assert.ok(files.includes('production/start.js')&&checked>0);
 assert.deepEqual(broken,[]);
});
