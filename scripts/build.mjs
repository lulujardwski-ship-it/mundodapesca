import {mkdir,readFile,writeFile,readdir,copyFile} from 'node:fs/promises';
import {extname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),dest=join(root,'dist/server');
await mkdir(dest,{recursive:true});
// The deployed module serves the same files as the local HTTP server.
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff':'font/woff','.txt':'text/plain; charset=utf-8'};
const files={};
async function collect(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory())await collect(path);
  else {
   const key='/'+relative(join(root,'public'),path).replaceAll('\\','/');
   const type=mime[extname(key)]||'application/octet-stream';
   const bytes=await readFile(path);
   const text=type.startsWith('text/');
   files[key]=[type,bytes.toString(text?'utf8':'base64')];
  }
 }
}
await collect(join(root,'public'));
// Text stays UTF-8. Each asset gets a separate entry in the uploaded module.
const entries=Object.entries(files).map(([path,item])=>JSON.stringify(path)+':'+JSON.stringify(item));
function staticFile(path,method) {
 const item=Object.hasOwn(assets,path)?assets[path]:null;
 if(!item)return new Response('Página não encontrada.',{status:404});
 const [type,data]=item;
 const headers={
  'Content-Type':type,
  'Cache-Control':path.startsWith('/img/')||path.startsWith('/fonts/')?'public,max-age=86400':'no-cache'
 };
 if(method==='HEAD')return new Response(null,{headers});
 const body=type.startsWith('text/')?data:Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 return new Response(body,{headers});
}
const assetModule='const assets={\n'+entries.join(',\n')+'\n};\n'+staticFile.toString()+'\n';
// These native ES modules use only local named imports. Emit one worker module with isolated scopes.
const modules=['db','util','auth','pix','orders','team','worker'];
const parts=[];
for(const name of modules){
 const source=await readFile(join(root,'src',name+'.mjs'),'utf8');
 const exports=[...source.matchAll(/^export (?:async )?(?:const|class|function) (\w+)/gm)].map(m=>m[1]);
 const contents=source.replace(/^import \{([^}]+)\} from '\.\/(\w+)\.mjs';$/gm,(_,names,from)=>'const {'+names+'}=mod_'+from+';').replace(/^export /gm,'');
 parts.push('const mod_'+name+'=(()=>{\n'+contents+'\nreturn {'+exports.join(',')+'};})();');
}
const entry='export default {fetch(request,env){return mod_worker.serveRequest(request,env,staticFile);},async scheduled(event,env){for(const table of ["sessions","oauth","attempts"])await env.DB.prepare("DELETE FROM "+table+" WHERE expires<=?").bind(Math.floor(Date.now()/1000)).run();}};';
await writeFile(join(dest,'index.js'),parts.join('\n')+'\n'+assetModule+entry+'\n');
try{await mkdir(join(root,'dist/.openai'),{recursive:true});await copyFile(join(root,'.openai/hosting.json'),join(root,'dist/.openai/hosting.json'));}
catch(e){if(e.code!=='ENOENT')throw e;}
console.log('Worker pronto com '+Object.keys(files).length+' arquivos da loja.');
