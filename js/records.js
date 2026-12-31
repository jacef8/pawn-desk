import {allRecords, mergeRecords, saveDeals, loadServer} from "./storage.js";

export async function syncRecords() {
  const {url,token}=loadServer();
  if (!token || !url.startsWith("https://")) throw Error("Check the connection in Setup.");
  const local=allRecords();
  const incoming=[];
  let since="";
  let offset=0;
  do {
    const rows=local.slice(offset,offset+150).map(d=>({
      ...d,id:d._id,itemName:String(d.itemName || d.item || "Item"),loan:Number(d.loan??d.paid??0),
      created:Number(d.ts || 0),ts:Number(d.updated || d.ts || 0)
    }));
    const response=await fetch(url.replace(/\/+$/,"")+"/sync",{
      method:"POST",headers:{"content-type":"application/json","x-pawn-token":token},
      body:JSON.stringify({store:"counter",rows,since}),signal:AbortSignal.timeout(20000)
    });
    const data=await response.json();
    if (!data.ok || data.mode!=="disk") throw Error(data.code==="disk_required"?
      "Sharing requires permanent Railway storage.":"Sync incomplete. Check the connection and try again.");
    for (const row of data.rows) {
      const {created,ts,...rest}=row;
      incoming.push({...rest,ts:created,updated:ts});
    }
    offset+=rows.length;
    since=data.next;
  } while (since || offset<local.length);
  const latest=allRecords();
  const merged=mergeRecords(latest,incoming);
  if (JSON.stringify(latest)!==JSON.stringify(merged)) saveDeals(merged);
  return merged.filter(d=>!d.deleted).length;
}

export function report(rows) {
  const groups=new Map();
  for (const row of rows) {
    if (!(row.sold>0)) continue;
    const label=row.catLabel || "Other";
    const g=groups.get(label) || {count:0,sales:0,profit:0};
    g.count++;
    g.sales+=row.sold;
    g.profit+=row.sold-Number(row.loan??row.paid??0)-(row.expenses||0)-(row.costs||0);
    groups.set(label,g);
  }
  return [...groups].sort((a,b)=>b[1].profit-a[1].profit);
}
