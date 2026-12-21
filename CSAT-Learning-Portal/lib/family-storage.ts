import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

async function load(path:string){
 try{return JSON.parse(await readFile(path,'utf8'))}catch{return undefined}
}
// Existing single-student fixtures retain their directory. Additional profiles are namespaced.
export async function familyDirectory(student:string){
 const base=process.env.CSAT_COMPANION_DIR;
 if(!base||process.env.NODE_ENV!=='development'||!/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_ORIGIN??'')||!/^[a-f0-9-]{36}$/i.test(student))return;
 for(const root of [join(base,'children',student),base]){
   if((await load(join(root,'settings.json')))?.student===student)return root;
 }
}
