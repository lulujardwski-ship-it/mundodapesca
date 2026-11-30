import {appServer,openDB,databasePath} from './runtime.mjs';
function cli(key){const i=process.argv.indexOf(key);return i>=2?process.argv[i+1]:undefined;}
const host=cli('--host')||cli('--hostname')||process.env.HOST||'127.0.0.1',port=Number(cli('--port')||process.env.PORT||3000);
const db=openDB(databasePath()),server=appServer({...process.env,DB:db});
server.listen(port,host,()=>console.log('Mundo da Pesca: http://'+host+':'+port));
for(const evt of ['SIGTERM','SIGINT'])process.on(evt,()=>server.close(()=>{db.close();process.exit(0);}));
