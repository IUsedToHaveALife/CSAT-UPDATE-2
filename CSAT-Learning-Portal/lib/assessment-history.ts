import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import type {Snapshot} from './learning-insights';

const snapshot=z.object({theta:z.number().finite(),n:z.number().int().min(8),se:z.number().positive().max(.5)});
export async function localHistory(root:string,scope:unknown,today:string){
  const dir=join(root,createHash('sha256').update(JSON.stringify(['help-v1',scope])).digest('hex'));
  const date=new Date(Date.parse(today)-28*86400000).toISOString().slice(0,10);
  let previous:Snapshot|undefined;
  try{ previous=snapshot.parse(JSON.parse(await readFile(join(dir,date+'.json'),'utf8'))); }
  catch{ /* Never infer a trend from a missing or damaged comparison. */ }
  return {previous,async save(current:Snapshot){
    await mkdir(dir,{recursive:true});
    const dest=join(dir,today+'.json'),tmp=dest+'.'+randomUUID();
    await writeFile(tmp,JSON.stringify(snapshot.parse(current)),{mode:0o600});
    await rename(tmp,dest);
  }};
}
