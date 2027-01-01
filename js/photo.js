import { fetchSold, summarize } from './api.js';
import { alternatives } from './market.js';

/* Big pictures go to the readers so small labels stay legible. */
function encode(source,width,height,edge=2400,limit=1650000) {
  const canvas=document.createElement('canvas');
  const draw=size=>{const scale=Math.min(1,size/Math.max(width,height));canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);};
  draw(edge);
  let data=canvas.toDataURL('image/jpeg',.82);
  while(data.length>limit && edge>400){edge*=.8;draw(edge);data=canvas.toDataURL('image/jpeg',.8);}
  return data;
}

/* A smaller copy for showing, comparing and saving. */
export async function shrink(data,edge=1100,limit=590000){
  const img=new Image();img.src=data;await img.decode();
  return encode(img,img.naturalWidth,img.naturalHeight,edge,limit);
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

/* Sales for a name with no brand and model to hold on to, such as a typed "chop saw".
   Goes to the other names people use for it when the first finds too few. */
export async function namedSales(name,condition="good"){
  let best=null;
  for(const q of [name,...alternatives(name)].slice(0,3)){
    const found=await fetchSold(q,name,'soldcomps');
    if(found.basis!=='sold')continue;
    const rows=found.listings.filter(r=>/^(brand )?new\b/i.test(r.condition||'')===(condition==='new') && (!r.currency || r.currency==='USD') &&
      !/\b(?:lot of|empty box|parts only|for parts|replacement|broken|charger only|compatible with)\b/i.test(r.title));
    const got=summarize(rows,{...found,query:q});
    if(!best || got.n>best.n)best=got;
    if(got.n>=4)break;
  }
  return best;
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
