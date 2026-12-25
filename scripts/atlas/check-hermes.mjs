// Offline inspection. Do not execute Hermes, read credentials or start jobs.
import {existsSync,readFileSync,readdirSync,accessSync,constants} from 'node:fs';
import {homedir} from 'node:os';
import {join,delimiter} from 'node:path';
import {createHash} from 'node:crypto';
const profile=join(process.env.HERMES_HOME||join(homedir(),'.hermes'),'profiles','seo-intel');
const root=process.env.RCIA_ROOT;
const file=root&&join(root,'scripts','seo-hermes.mjs');
function hasSkill(dir,n=0){
  if(n>6||!existsSync(dir))return false;
  return readdirSync(dir,{withFileTypes:true}).some(it=>it.isDirectory()&&
   ((it.name==='rcia-odonto'&&existsSync(join(dir,it.name,'SKILL.md')))||hasSkill(join(dir,it.name),n+1)));
}
const cli=process.env.PATH.split(delimiter).some(dir=>{
 try{accessSync(join(dir,'hermes'),constants.X_OK);return true}catch{return false}
});
const b=file&&existsSync(file)?readFileSync(file):null;
const result={cli,profile:existsSync(profile),skillFile:hasSkill(join(profile,'skills')),
 adapterMatches:b?createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')==='afc8f5a0cc61d827c7f5d3bce68dabc10fb7512b':false};
console.log(JSON.stringify(result));
if(!Object.values(result).every(Boolean))process.exitCode=2;
