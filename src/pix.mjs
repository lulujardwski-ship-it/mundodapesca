import {need} from './util.mjs';
const clean=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim();
const tag=(id,v)=>id+String(v.length).padStart(2,'0')+v;
export function hasPix(env){
 const key=String(env.PIX_KEY||'').trim();
 return Boolean(clean(env.PIX_NAME))&&/^[\x21-\x7e]{1,77}$/.test(key)&&(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)||/^\+\d{8,15}$/.test(key)||/^(?:\d{11}|\d{14})$/.test(key)||/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(key));
}
export function pixCode(env,total,id){
 need(hasPix(env),400,'Pix indisponível.');
 const merchant=tag('00','br.gov.bcb.pix')+tag('01',env.PIX_KEY.trim());
 const p=tag('00','01')+tag('26',merchant)+tag('52','0000')+tag('53','986')+tag('54',(total/100).toFixed(2))+tag('58','BR')+tag('59',clean(env.PIX_NAME).slice(0,25))+tag('60',clean(env.PIX_CITY||'COLOMBO').slice(0,15)||'COLOMBO')+tag('62',tag('05',id.replace(/[^a-z0-9]/gi,'').slice(0,25)))+'6304';
 let crc=65535;for(const c of p){crc^=c.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?0x1021:0))&65535;}
 return p+crc.toString(16).toUpperCase().padStart(4,'0');
}
