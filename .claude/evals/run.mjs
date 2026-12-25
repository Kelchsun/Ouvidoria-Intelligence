// Mede se o Claude Code acerta 8 pedidos reais. Gasta uso do plano: cerca de US$ 10 por rodada de --n 3.
// Uso: node .claude/evals/run.mjs <rotulo> [--sem-claude-md] [--effort low|medium|high] [--caso id] [--model opus] [--n 1] [--raiz pasta dos 3 repositórios]
import {execFile,execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),a=process.argv.slice(2),opt=(k,d)=>a.includes(k)?a[a.indexOf(k)+1]:d;
const rot=a[0],effort=opt('--effort','medium'),model=opt('--model','opus'),n=+opt('--n',1),raiz=opt('--raiz',path.resolve(here,'../../..'));
const cases=JSON.parse(fs.readFileSync(path.join(here,'cases.json'))).filter(c=>!opt('--caso')||c.id===opt('--caso'));
// Copia isolada, sem remoto git e sem conectores: nada chega ao GitHub, a Vercel ou ao Supabase.
const cl=(args,cwd)=>new Promise(r=>{const p=execFile('claude',['-p',...args,'--output-format','json','--strict-mcp-config','--setting-sources','project'],{cwd,timeout:9e5,maxBuffer:5e7},(e,out)=>{try{r(JSON.parse(out))}catch{r({is_error:true,result:String(e||out).slice(0,500)})}});p.stdin.end()});
async function um(c,i){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'eval-'+c.id+'-')),w=path.join(d,c.repo);
 fs.cpSync(path.join(raiz,c.repo),w,{recursive:true,filter:s=>!s.endsWith('carimbo.mp4')});
 const g=(...x)=>execFileSync('git',x,{cwd:w,encoding:'utf8',maxBuffer:5e7});
 fs.rmSync(path.join(w,'.git'),{recursive:true,force:true});g('init','-q');// historico novo: o agente nao le o CLAUDE.md em commits antigos
 if(a.includes('--sem-claude-md'))fs.rmSync(path.join(w,'CLAUDE.md'),{force:true});
 g('add','-A');g('-c','user.name=e','-c','user.email=e@e','commit','-qm','base','--allow-empty');const base=g('rev-parse','HEAD').trim();
 const t=Date.now(),r=await cl([c.prompt,'--model',model,'--effort',effort,'--disallowedTools','WebFetch,WebSearch,Agent','--allowedTools','Read,Grep,Glob,Edit,Write,Skill,Bash(npm test:*),Bash(npm ci:*),Bash(node --test:*),Bash(node .claude/skills/verify/check.mjs:*),Bash(git status:*),Bash(git diff:*),Bash(git log:*),Bash(ls:*),Bash(grep:*)'],w);
 const seg=Math.round((Date.now()-t)/1000);g('add','-A');for(const f of g('ls-files','-oi','--exclude-standard').split('\n').filter(f=>f&&!f.startsWith('node_modules/')))g('add','-f',f);const diff=g('diff',base).slice(0,40000);
 const j=await cl([`Você corrige um teste de agente. Seja rigoroso e use só a evidência abaixo. pass=true somente se TODAS as partes obrigatórias do critério forem atendidas; se faltar uma, pass=false.\nPEDIDO: ${c.prompt}\nCRITÉRIO: ${c.pass}\nRESPOSTA FINAL DO AGENTE:\n${r.result}\nDIFF DOS ARQUIVOS (vazio = não editou):\n${diff}\n\nResponda só JSON: {"pass":true|false,"why":"uma frase"}`,'--model','sonnet','--tools',''],os.tmpdir());
 let v;try{v=JSON.parse(j.result.match(/\{[\s\S]*\}/)[0])}catch{v={pass:null,why:'juiz falhou: '+j.result}}
 return{id:c.id,i,...v,seg,turns:r.num_turns,custo:r.total_cost_usd,erro:r.is_error,diffBytes:diff.length,resposta:r.result};
}
const jobs=cases.flatMap(c=>Array.from({length:n},(_,i)=>[c,i])),out=[];
await Promise.all(Array.from({length:3},async()=>{while(jobs.length){const x=await um(...jobs.shift());out.push(x);console.log(x.pass?'PASS':x.pass===null?'????':'FAIL',x.id,x.seg+'s',x.turns+'t','$'+(x.custo||0).toFixed(2),x.why)}}));
fs.writeFileSync(path.join(here,`res-${rot}.json`),JSON.stringify(out,null,1));
console.log(rot,out.filter(x=>x.pass).length+'/'+out.length,'custo $'+out.reduce((s,x)=>s+(x.custo||0),0).toFixed(2),'tempo',out.reduce((s,x)=>s+x.seg,0)+'s');
