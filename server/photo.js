/* Pawn Desk's existing photo and research engine, behind the shop service. */
import { randomUUID } from 'node:crypto';

const jobs = new Map();
const ENGINE = 'https://lamars-scout-production.up.railway.app';
const response = (status, body) => ({status,body});

export async function photoRoute({path,method,body,env,token,transport=fetch}) {
  if (!path.startsWith('/photo/')) return null;
  if (!env.PAWN_TOKEN || token !== env.PAWN_TOKEN) return response(403,{ok:false,code:'bad_token'});
  const json = async (url, options={}, wait=90000) => {
    const r = await transport(ENGINE+url,{...options,signal:AbortSignal.timeout(wait)});
    const data = await r.json().catch(()=>({detail:'Photo research is unavailable.'}));
    return response(r.status,data);
  };
  const post = (url,data,wait) => json(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)},wait);
  /* Slow work runs as a job the phone asks about, so a dropped signal does not lose it. */
  const start = work => {
    for (const [id,job] of jobs) if (Date.now()-job.started>600000 && job.done) jobs.delete(id);
    if (jobs.size>=64) return response(429,{ok:false,code:'busy',detail:'Too many photos at once. Try again in a minute.'});
    const id=randomUUID(), job={started:Date.now(),done:false,stage:''};
    jobs.set(id,job);
    work(job).then(result=>{job.result=result;}).catch(()=>{job.result=response(502,{ok:false,code:'photo_unavailable',detail:'The photo service did not answer. Try again.'});}).finally(()=>{job.done=true;});
    return response(202,{job:id});
  };
  if(path==='/photo/barcode-lookup' && method==='POST'){
    const code=String(body?.code||'');
    if(!/^(?:\d{8}|\d{12,14})$/.test(code))return response(422,{ok:false,code:'bad_barcode'});
    try{return await json('/research?'+new URLSearchParams({q:code,provider:'eBay'}),{method:'POST',headers:{'content-type':'application/json'}});}
    catch{return response(502,{ok:false,code:'barcode_unavailable'});}
  }
  if (path === '/photo/identify' && method === 'POST') {
    const frames=body?.frames;
    if (!Array.isArray(frames) || !frames.length || frames.length>4 || frames.some(s=>typeof s!=='string' || s.length>1800000 || !/^[A-Za-z0-9+/=]+$/.test(s)))
      return response(422,{ok:false,code:'bad_image'});
    const text=v=>String(v||'').slice(0,160);
    const lessons=(Array.isArray(body.lessons)?body.lessons:[]).slice(0,12).filter(l=>l&&l.read&&l.right).map(l=>({read:text(l.read),right:text(l.right)}));
    return start(async job => {
      job.stage='label';
      /* A barcode is a clue for the photo readers, not the answer. Shelf tags and neighbors have them too. */
      const scans=await Promise.all(frames.map(f=>json('/read',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.from(f,'base64')},30000).catch(()=>null)));
      const codes=[...new Set(scans.flatMap(r=>r?.status===200 && Array.isArray(r.body.codes)?r.body.codes:[]).map(String).filter(c=>/^(?:\d{8}|\d{12,14})$/.test(c)))].slice(0,4);
      const barcodes=await Promise.all(codes.map(async code=>{
        const r=await json('/barcode/'+code,{},20000).catch(()=>null);
        return {code,names:r?.status===200 && Array.isArray(r.body.names)?r.body.names:[]};
      }));
      job.codes=codes;job.stage='item';
      const read=await post('/vision',{frames,single:body.single!==false,barcodes,lessons},170000);
      return read.status===200?response(200,{...read.body,barcodes}):read;
    });
  }
  const item=body?.identity && typeof body.identity==='object' && !Array.isArray(body.identity) ? body.identity : null;
  if (path === '/photo/match' && method==='POST') {
    const image=String(body?.image||'');
    if(!item || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length>600000) return response(422,{ok:false,code:'bad_image'});
    return start(async()=>{
      const on=await json('/image-search/status',{},10000);
      if(!on.body?.configured) return response(200,{match:null});
      const brand=String(item.brand||'').trim().slice(0,80);
      const found=await json('/image-search'+(brand?'?'+new URLSearchParams({brand}):''),{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.from(image.split(',')[1],'base64')});
      const matches=found.status===200 && Array.isArray(found.body.matches)?found.body.matches:[];
      if(!matches.length) return response(200,{match:null});
      const titles=matches.slice(0,12).map(m=>String(m.title||'').slice(0,160));
      if(!item.name) return response(200,{match:null,titles});
      const check=await post('/verify-match',{image,identity:item,candidates:matches});
      const match=check.status===200 && check.body.status==='verified' ? matches.find(m=>m.url===check.body.selected_url) : null;
      return response(200,{match:match?{title:match.title,source:match.source,url:match.url,thumbnail:match.thumbnail,reason:check.body.reason}:null,titles});
    });
  }
  if (path === '/photo/asking' && method==='POST') {
    const q=String(body?.q||'').trim().slice(0,80);
    if(q.length<3 || !item) return response(422,{ok:false,code:'bad_item'});
    return start(()=>post('/research?'+new URLSearchParams({q,provider:'eBay'}),{identity:item}));
  }
  const jobId=path.match(/^\/photo\/job\/([a-f0-9-]{36})$/);
  if (jobId && method==='GET') {
    const job=jobs.get(jobId[1]);
    return !job ? response(404,{ok:false,code:'expired'}) : job.done ? job.result : response(202,{job:jobId[1],stage:job.stage,codes:job.codes||[]});
  }
  if (path === '/photo/research' && method==='POST') {
    const q=String(body?.q||'').trim();
    if(q.length<3 || q.length>180 || typeof body?.identity!=='object' || typeof body?.image!=='string' || body.image.length>600000)
      return response(422,{ok:false,code:'bad_item'});
    try{return await json('/valuation?'+new URLSearchParams({q}),{method:'POST',headers:{'content-type':'application/json','prefer':'respond-async'},body:JSON.stringify({identity:body.identity,image:body.image})});}
    catch{return response(502,{ok:false,code:'research_unavailable'});}
  }
  const key=path.match(/^\/photo\/research\/([a-f0-9]{64})$/);
  if (key && method==='GET') {
    try{return await json('/valuation/'+key[1]);}
    catch{return response(502,{ok:false,code:'research_unavailable'});}
  }
  return response(404,{ok:false,code:'not_found'});
}
