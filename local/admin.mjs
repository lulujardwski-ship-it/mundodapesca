import {openDB,databasePath} from './runtime.mjs';
import {newMember} from '../src/auth.mjs';
import {rawToken} from '../src/util.mjs';
const [email,...names]=process.argv.slice(2);
if(!email){console.error('Use: npm run admin -- seu@email.com "Seu nome"');process.exit(1);}
const db=openDB(databasePath()),password=rawToken().slice(0,28);
try{await newMember(db,{name:names.join(' ')||'Administração',email,password},'admin');console.log('Entre em /equipe e troque a senha em Minha conta. Senha inicial: '+password);}
catch(e){console.error(e.message);process.exitCode=1;}finally{db.close();}
