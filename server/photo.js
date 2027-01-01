/* Pawn Desk's existing photo and research engine, behind the shop service. */
import { randomUUID } from 'node:crypto';

const jobs = new Map();
const ENGINE = 'https://lamars-scout-production.up.railway.app';
const response = (status, body) => ({status,body});

export async function photoRoute({path,method,body,env,token,transport=fetch}) {
  if (!path.startsWith('/photo/')) return null;
  if (!env.PAWN_TOKEN || token !== env.PAWN_TOKEN) return response(403,{ok:false,code:'bad_token'});
  const json = async (url, options={}) => {
    const r = await transport(ENGINE+url,{...options,signal:AbortSignal.timeout(90000)});
    const data = await r.json().catch(()=>({detail:'Photo research is unavailable.'}));
    return response(r.status,data);
  };
  if(path==='/photo/barcode' && method==='POST'){
    const image=String(body?.image||'');
    if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)||image.length>600000)return response(422,{ok:false,code:'bad_image'});
    try{return await json('/read',{method:'POST',headers:{'content-type':'application/octet-stream'},body:Buffer.from(image.split(',')[1],'base64')});}
    catch{return response(502,{ok:false,code:'barcode_unavailable'});}
  }
  if(path==='/photo/barcode-lookup' && method==='POST'){
    const code=String(body?.code||'');
    if(!/^(?:\d{8}|\d{12,14})$/.test(code))return response(422,{ok:false,code:'bad_barcode'});
    try{return await json('/research?'+new URLSearchParams({q:code,provider:'eBay'}),{method:'POST',headers:{'content-type':'application/json'}});}
    catch{return response(502,{ok:false,code:'barcode_unavailable'});}
  }
  if (path === '/photo/identify' && method === 'POST') {
    const frames=body?.frames;
    if (!Array.isArray(frames) || !frames.length || frames.length>3 || frames.some(s=>typeof s!=='string' || s.length>1800000 || !/^[A-Za-z0-9+/=]+$/.test(s)))
      return response(422,{ok:false,code:'bad_image'});
    for (const [id,job] of jobs) if (Date.now()-job.started>600000 && job.done) jobs.delete(id);
    if (jobs.size>=32) return response(429,{ok:false,code:'busy'});
    const id=randomUUID(), job={started:Date.now(),done:false};
    jobs.set(id,job);
    json('/vision',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({frames,single:true})})
      .then(result=>{job.result=result;job.done=true;})
      .catch(()=>{job.result=response(502,{ok:false,code:'photo_unavailable'});job.done=true;});
    return response(202,{job:id});
  }
  const jobId=path.match(/^\/photo\/job\/([a-f0-9-]{36})$/);
  if (jobId && method==='GET') {
    const job=jobs.get(jobId[1]);
    return !job ? response(404,{ok:false,code:'expired'}) : job.done ? job.result : response(202,{job:jobId[1]});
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
