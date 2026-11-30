export const cats=['varas','molinetes','carretilhas','iscas','linhas','acessorios'];
export const address='Estrada da Ribeira, 297, sala 03, Jardim Guaraituba, Colombo – PR, CEP 83411-000';
export const phone='(41) 3621-0760';
const sample=[
 ['vara-horizonte','Vara Horizonte Carbon 1,68 m','varas','Vara de carbono em duas partes, com cabo de cortiça e ação média para pesca com iscas artificiais.',18990,15990,12],
 ['molinete-corrente','Molinete Corrente 2500','molinetes','Conjunto leve para água doce, com manivela reversível e freio dianteiro.',24990,19990,8],
 ['carretilha-vereda','Carretilha Vereda Perfil Baixo','carretilhas','Perfil baixo e manivela dupla para trabalhar iscas com precisão durante o recolhimento.',32990,null,6],
 ['isca-lambari','Isca Lambari Meia-Água 7 cm','iscas','Isca rígida com barbela, pintura de alto contraste e duas garateias.',3990,2990,30],
 ['linha-trama','Linha Trama Multifilamento 150 m','linhas','Linha trançada verde com baixa elasticidade e boa sensibilidade no trabalho da isca.',6990,null,22],
 ['estojo-trilha','Estojo Trilha Organizador','acessorios','Estojo com divisórias e travas para organizar iscas, giradores e pequenos acessórios.',5490,null,14]
];
export function stmt(db,q,...v){const s=db.prepare(q);return v.length?s.bind(...v):s;}
export const first=(db,q,...v)=>stmt(db,q,...v).first();
export const all=async(db,q,...v)=>(await stmt(db,q,...v).all()).results;
export const run=(db,q,...v)=>stmt(db,q,...v).run();
export const now=()=>Math.floor(Date.now()/1000);
const seeded=new WeakSet();
export async function seed(db){
 if(seeded.has(db))return;
 if(!await first(db,'SELECT id FROM settings WHERE id=1')){
  const once=' WHERE NOT EXISTS(SELECT 1 FROM settings WHERE id=1)';
  await db.batch([...sample.map(row=>stmt(db,'INSERT INTO products(id,name,category,description,price,sale,stock) SELECT ?,?,?,?,?,?,?'+once,...row)),
   stmt(db,"INSERT INTO shipping(id,name,low,high,fee,days) SELECT 'colombo','Entrega local em Colombo','83400000','83419999',1490,3"+once),
   stmt(db,'INSERT INTO settings(id,address,phone) SELECT 1,?,?'+once,address,phone)]);
 }seeded.add(db);
}
