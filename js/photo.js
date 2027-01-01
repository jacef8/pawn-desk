import { identifyPhoto, researchPhoto, fetchSold, summarize } from './api.js';

function encode(source,width,height) {
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1100/Math.max(width,height));
  canvas.width=Math.round(width*scale); canvas.height=Math.round(height*scale);
  canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
  let quality=.8, data=canvas.toDataURL('image/jpeg',quality);
  while(data.length>550000 && quality>.3) data=canvas.toDataURL('image/jpeg',quality-=.1);
  if(data.length>600000) throw Error('Photo is too large. Try a closer photo.');
  return data;
}

function wait(target,event){return new Promise((resolve,reject)=>{target.addEventListener(event,resolve,{once:true});target.addEventListener('error',()=>reject(Error('Could not open this file.')),{once:true});});}

export async function framesFromFile(file){
  if(!file || file.size>100*1024*1024) throw Error('Choose a photo or a video under 100 MB.');
  const url=URL.createObjectURL(file);
  try{
    if(file.type.startsWith('video/')){
      const video=document.createElement('video');video.preload='metadata';video.muted=true;video.src=url;
      await wait(video,'loadedmetadata');
      if(!Number.isFinite(video.duration)||video.duration<.1)throw Error('Could not read this video.');
      const frames=[];
      for(const part of [.15,.5,.85]){
        const seeking=wait(video,'seeked');
        video.currentTime=Math.min(video.duration-.01,Math.max(.01,video.duration*part));
        await seeking;
        frames.push(encode(video,video.videoWidth,video.videoHeight));
      }
      return frames;
    }
    if(!file.type.startsWith('image/')) throw Error('Choose a photo or video.');
    const img=new Image();img.src=url;await wait(img,'load');
    return [encode(img,img.naturalWidth,img.naturalHeight)];
  }finally{URL.revokeObjectURL(url);}
}

export async function identify(frames,valid){
  return identifyPhoto(frames.map(frame=>frame.split(',')[1]),valid);
}

export async function research(item,image,valid){
  const name=String(item.name||'').trim();
  const brand=String(item.brand||'').trim();
  const model=String(item.model||'').trim();
  let q=name;
  if(brand && !q.toLowerCase().includes(brand.toLowerCase()))q=brand+' '+q;
  if(model && !q.toLowerCase().includes(model.toLowerCase()))q+=' '+model;
  q=q.slice(0,180);
  const identity={name,brand,model,evidence:String(item.evidence||'').slice(0,600),user_notes:String(item.notes||'').slice(0,600)};
  return researchPhoto(q,identity,image,valid);
}

export async function soldPrices(item,condition="good"){
  const {brand='',model='',name=''}=item;
  if(!brand || !model) return null;
  const q=(brand+' '+model).slice(0,120);
  const found=await fetchSold(q,name,'soldcomps');
  if(found.basis!=='sold') return null;
  const words=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const b=words(brand),m=words(model);
  const seen=new Set();
  const rows=found.listings.filter(r=>{
    const status=words(r.condition);
    if(condition==='new' ? !/^(new|brand new|new with tags|new in box|new other sealed)$/.test(status) : !/^(used|pre owned|preowned|good|very good|like new|pre owned good|pre owned excellent)$/.test(status))return false;
    const title=' '+words(r.title)+' ';
    const id=String(r.url||'').match(/\/itm\/(?:[^/?]+\/)?(\d+)/)?.[1];
    if(!title.includes(' '+b+' ') || !title.includes(' '+m+' ') || r.currency!=='USD' || !id || seen.has(id) ||
      /\b(?:bundle|lot of|empty packaging|parts only|for parts|replacement|broken|read description|empty box|charger only|compatible with|fits)\b|\b(?:case|cover|mount|charger)\s+(?:only|for)\b/i.test(r.title) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.date||''))return false;
    seen.add(id);return true;
  });
  return summarize(rows,{...found,basis:'sold',source:'soldcomps',query:q});
}
