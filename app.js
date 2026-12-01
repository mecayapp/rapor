(function application(){
"use strict";
const $=id=>document.getElementById(id);
const sb=window.supabase.createClient("https://mxvubpmlatmpcihvnhii.supabase.co","sb_publishable_HiVYsAqYw9J9w3ckTWoPkA_lkdsns4P");
const bucket=sb.storage.from("dr-private-images");
let user=null,projects=[],reports=[],draft=null,projectDraft=null,view="",dirty=false,prepared=null,renderTimer,noticeTimer,working=false;
const urls=new Map();
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const img=(src,cls)=>{const n=el("img",cls);n.alt="";if(src)n.src=src;return n};
const btn=(text,fn,cls="")=>{const n=el("button",cls,text);n.type="button";n.onclick=fn;return n};
const checked=r=>{if(r.error)throw r.error;return r.data};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const dateObj=d=>new Date((d||today())+"T12:00:00");
const dateLabel=d=>dateObj(d).toLocaleDateString("tr-TR",{day:"2-digit",month:"2-digit",year:"numeric"});
const weekday=d=>dateObj(d).toLocaleDateString("tr-TR",{weekday:"long"}).toLocaleUpperCase("tr-TR");
const address=p=>{const s=[p.district,[p.block,p.parcel].filter(Boolean).join("/")].filter(Boolean).join(" ");return s?"("+s+")":""};
const initials=s=>(s.toLocaleUpperCase("tr-TR").match(/[A-ZÇĞİÖŞÜ]+|\d+/g)||[]).map(t=>/^\d+$/.test(t)?t:t[0]).join("");
const filename=r=>((r.snapshot.code||initials(r.snapshot.name)||"RAPOR")+" - "+r.date.slice(8,10)+r.date.slice(5,7)+r.date.slice(2,4)+" - Günlük Rapor").replace(/[\\/:*?"<>|]/g,"-")+".pdf";
const lines=s=>String(s||"").split(/\r?\n/).map(x=>x.trim().replace(/^•\s*/,"")).filter(Boolean);

function upperFirstTR(s){return s.replace(/\p{L}/u,c=>c.toLocaleUpperCase("tr-TR"))}
function titleCaseTR(s){
 return s.toLocaleLowerCase("tr-TR").replace(/(^|[^\p{L}\p{M}'’])(\p{L})/gu,(_,p,c)=>p+c.toLocaleUpperCase("tr-TR"));
}
function sentenceLineTR(s){
 let out=upperFirstTR(s.trim());
 out=out.replace(/([.!?…]+)([ \t]+)(["“‘(\[]*)(\p{L})/gu,(m,p,ws,q,c,offset,full)=>{
  const before=full.slice(0,offset);
  if(p==="."&&(/(?:^|\s)\d+$/.test(before)||/(?:^|\s)(?:dr|prof|doç|sn|vb|vs|örn|bkz|no|m|cm|mm|kr|mt)$/iu.test(before)))return m;
  return p+ws+q+c.toLocaleUpperCase("tr-TR");
 });
 if(out&&!/[.!?…]["”’')\]]*$/u.test(out))out=out.replace(/[,;:]+$/u,"")+".";
 return out;
}
function formatReportText(s,type){
 return String(s||"").split(/\r?\n/).map(x=>x.trim().replace(/^•\s*/,"")).filter(Boolean).map(x=>type==="staff"?titleCaseTR(x):sentenceLineTR(x)).join("\n");
}
function sizeReportPhotos(root){
 root.querySelectorAll(".photoslot").forEach(slot=>{
  const im=slot.querySelector("img"),cap=slot.querySelector("p");
  if(!im)return;
  const adjust=()=>{
   if(!slot.isConnected||!im.naturalWidth||!im.naturalHeight)return;
   const cw=slot.clientWidth;
   const capH=cap?cap.offsetHeight+(parseFloat(getComputedStyle(cap).marginTop)||0):0;
   const ch=slot.clientHeight-capH;
   if(cw<1||ch<1)return;
   const scale=Math.min(cw/im.naturalWidth,ch/im.naturalHeight);
   im.style.flex="0 0 auto";
   im.style.width=Math.floor(im.naturalWidth*scale)+"px";
   im.style.height=Math.floor(im.naturalHeight*scale)+"px";
   im.style.objectFit="contain";
  };
  if(im.complete&&im.naturalWidth)adjust();
  else im.addEventListener("load",adjust,{once:true});
 });
}
async function captureReportSheet(sheet){
 const stage=document.createElement("div");
 stage.style.cssText="position:fixed;left:0;top:0;width:794px;height:1123px;overflow:hidden;z-index:119;pointer-events:none;background:white";
 const copy=sheet.cloneNode(true);
 copy.style.margin="0";
 copy.style.boxShadow="none";
 stage.append(copy);
 document.body.append(stage);
 try{
  await Promise.all(Array.from(copy.querySelectorAll("img")).map(n=>n.decode()));
  sizeReportPhotos(stage);
  return await window.html2canvas(copy,{
   scale:2,backgroundColor:"#fff",logging:false,width:794,height:1123,
   windowWidth:1280,windowHeight:1300,scrollX:0,scrollY:0,
   onclone:doc=>{const overlay=doc.getElementById("busy");if(overlay)overlay.style.display="none"}
  });
 }finally{stage.remove()}
}

function notice(s,error=false){clearTimeout(noticeTimer);const n=$("notice");n.hidden=false;n.className="notice"+(error?" error":"");n.textContent=s;noticeTimer=setTimeout(()=>n.hidden=true,6500)}
function busy(s){working=!!s;$("busy").hidden=!s;$("busyText").textContent=s||""}
async function task(fn,msg="İşlem yapılıyor…"){if(working)return;busy(msg);try{await fn()}catch(e){console.error(e);notice(e.message||String(e),true)}finally{busy("")}}
function leave(){return !dirty||confirm("Kaydedilmemiş değişiklikler var. Bu ekrandan çıkılsın mı?")}
function change(){dirty=true;prepared=null;const b=$("shareReady");if(b)b.hidden=true}
function html(s){$("content").innerHTML=s}
const zipUtility=function zipUtility(){
 const table=new Uint32Array(256);
 for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0}
 function crc(d){let c=0xffffffff;for(const b of d)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
 function pack(files){
  const chunks=[],central=[];let offset=0,centralSize=0;
  const enc=new TextEncoder(),now=new Date();
  const dt=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate(),tm=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
  if(files.size>65535)throw Error("Standart ZIP dosya sayısı sınırı aşıldı.");
  for(const [name,d] of files){
   if(offset+d.length>0xffffffff)throw Error("Standart ZIP boyutu sınırı aşıldı.");
   const n=enc.encode(name),c=crc(d),local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
   l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(10,tm,true);l.setUint16(12,dt,true);l.setUint32(14,c,true);l.setUint32(18,d.length,true);l.setUint32(22,d.length,true);l.setUint16(26,n.length,true);local.set(n,30);
   const dir=new Uint8Array(46+n.length),v=new DataView(dir.buffer);
   v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(12,tm,true);v.setUint16(14,dt,true);v.setUint32(16,c,true);v.setUint32(20,d.length,true);v.setUint32(24,d.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);dir.set(n,46);
   chunks.push(local,d);central.push(dir);offset+=local.length+d.length;centralSize+=dir.length;
  }
  if(offset+centralSize+22>0xffffffff)throw Error("Standart ZIP boyutu sınırı aşıldı.");
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.size,true);e.setUint16(10,files.size,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end],{type:"application/zip"});
 }
 return {pack,crc};
};
const photoArchive=(function archiveModule(){
 function shortDate(d){return d.slice(8,10)+"."+d.slice(5,7)+"."+d.slice(2,4)}
 function cleanName(s){return String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,"-").trim()}
 function photoName(p,date,index){
  const n=Number(p.number);
  return(Number.isSafeInteger(n)&&n>0?String(n):"ESKI_"+String(index+1).padStart(3,"0"))+"_"+shortDate(date)+".jpg";
 }
 function groupsFor(projectId){
  const map=new Map();
  for(const report of reports.filter(r=>r.project_id===projectId)){
   const date=report.report_date;
   if(!map.has(date))map.set(date,[]);
   map.get(date).push(...(Array.isArray(report.photos)?report.photos:[]).map(p=>({...p,reportId:report.id})));
  }
  return Array.from(map.entries()).filter(([,photos])=>photos.length).map(([date,photos])=>{
   photos.sort((a,b)=>(Number(a.number)||Number.MAX_SAFE_INTEGER)-(Number(b.number)||Number.MAX_SAFE_INTEGER));
   return {date,photos};
  }).sort((a,b)=>b.date.localeCompare(a.date));
 }
 async function zipDay(project,group){
  await task(async()=>{
   const files=new Map();
   for(let i=0;i<group.photos.length;i++){
    const p=group.photos[i];
    $("busyText").textContent="ZIP hazırlanıyor: "+(i+1)+"/"+group.photos.length;
    const blob=await downloadAsset(p.path);
    files.set(photoName(p,group.date,i),new Uint8Array(await blob.arrayBuffer()));
   }
   const name=cleanName(shortDate(group.date)+" "+project.name+" Şantiye Fotoğrafları")+".zip";
   downloadBlob(zipUtility().pack(files),name);
   notice("Şantiye fotoğrafları ZIP dosyası hazır.");
  },"Fotoğraflar indiriliyor…");
 }
 async function openPhoto(p,name){
  const dialog=el("dialog","archive-dialog");
  const bar=el("div","archive-dialog-bar");
  bar.append(el("strong","",name),btn("Kapat",()=>dialog.close()));
  const body=el("div","archive-dialog-body","Fotoğraf yükleniyor…");
  dialog.append(bar,body);
  document.body.append(dialog);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close()});
  dialog.showModal();
  try{
   const blob=await downloadAsset(p.path);
   if(!dialog.isConnected)return;
   const url=URL.createObjectURL(blob);
   dialog.addEventListener("close",()=>URL.revokeObjectURL(url),{once:true});
   body.replaceChildren(img(url));
   if(p.caption)body.append(el("p","",p.caption));
   bar.append(btn("Fotoğraf indir",()=>downloadBlob(blob,name),"primary"));
  }catch(e){body.textContent="Fotoğraf yüklenemedi: "+e.message}
 }
 function renderArchiveDay(project,group,root){
  const grid=el("div","archive-grid");
  root.replaceChildren(grid);
  let observer=null;
  if(typeof IntersectionObserver!=="undefined"){
   observer=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){
     observer.unobserve(e.target);
     e.target.loadPhoto();
    }
   },{rootMargin:"150px"});
  }
  group.photos.forEach((p,i)=>{
   const name=photoName(p,group.date,i);
   const item=el("article","archive-photo");
   const preview=el("button","archive-thumb","Fotoğraf yükleniyor…");
   preview.type="button";
   preview.onclick=()=>openPhoto(p,name);
   preview.loadPhoto=async()=>{
    try{
     if(!preview.isConnected)return;
     const thumb=await archiveThumb(p.path);
     if(!preview.isConnected)return;
     const im=img(thumb);
     im.alt=name;im.loading="lazy";
     preview.replaceChildren(im);
    }catch(e){preview.textContent="Önizleme yüklenemedi"}
   };
   item.append(preview,el("strong","archive-filename",name));
   if(p.caption)item.append(el("p","muted small",p.caption));
   item.append(btn("Büyüt",()=>openPhoto(p,name)),btn("Düzenle",()=>editArchivePhoto(p)),btn("Sil",()=>deleteArchivePhoto(p),"danger"));
   grid.append(item);
   if(observer)observer.observe(preview);
   else preview.loadPhoto();
  });
  return observer;
 }
 function archiveScreen(){
  const h=heading("FOTOĞRAF ARŞİVİ","Şantiye Fotoğrafları","Projelerinin fotoğraflarını tarih bazında incele ve ZIP olarak indir.",[btn("Drive aktarımını kontrol et",manualDriveSync)]);
  const controls=el("div","panel archive-controls");
  const label=el("label","","Proje");
  const projectSelect=el("select");
  const month=el("input");month.type="month";
  const monthLabel=el("label","","Aya göre filtrele");
  const dateBlock=el("div"),projectBlock=el("div");
  projectBlock.append(label,projectSelect);
  dateBlock.append(monthLabel,month);
  controls.append(projectBlock,dateBlock);
  const area=el("div","archive-days");
  if(!projects.length){content(h,empty("Henüz bir proje oluşturulmadı."));return}
  for(const p of projects){const o=el("option","",p.name);o.value=p.id;projectSelect.append(o)}
  function update(){
   const project=projects.find(p=>p.id===projectSelect.value);
   if(!project)return;
   const groups=groupsFor(project.id).filter(g=>!month.value||g.date.startsWith(month.value));
   const count=groups.reduce((n,g)=>n+g.photos.length,0);
   area.replaceChildren();
   const summary=el("div","stats");
   [["Fotoğraflar",count],["Kayıtlı günler",groups.length]].forEach(([t,n])=>{
    const c=el("div","card stat");
    c.append(el("span","muted",t),el("strong","",String(n)));
    summary.append(c);
   });
   area.append(summary);
   if(!groups.length){area.append(empty("Seçilen dönemde fotoğraf bulunamadı."));return}
   for(const group of groups){
    const card=el("section","card archive-day");
    const top=el("div","archive-day-head");
    const info=el("div");
    info.append(el("h3","",dateLabel(group.date)),el("p","muted small",group.photos.length+" fotoğraf"));
    const actions=el("div","actions"),gallery=el("div","archive-gallery");
    gallery.hidden=true;
    let observer=null;
    const toggle=btn("Fotoğrafları göster",()=>{
     gallery.hidden=!gallery.hidden;
     toggle.textContent=gallery.hidden?"Fotoğrafları göster":"Fotoğrafları gizle";
     if(!gallery.hidden&&!gallery.children.length)observer=renderArchiveDay(project,group,gallery);
     if(gallery.hidden&&observer){observer.disconnect();gallery.replaceChildren();observer=null}
    });
    actions.append(toggle,btn("ZIP indir",()=>zipDay(project,group),"primary"));
    top.append(info,actions);
    card.append(top,gallery);
    area.append(card);
   }
  }
  projectSelect.onchange=month.onchange=update;
  content(h,controls,area);update();
 }
 return {archiveScreen,photoName};
})();
function go(v,force=false){if(!force&&!leave())return;dirty=false;prepared=null;draft=null;projectDraft=null;view=v;document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.view===v));if(v==="home")dashboard();if(v==="projects")projectList();if(v==="reports")reportList();if(v==="new")newReportScreen();if(v==="account")accountScreen();if(v==="photos")photoArchive.archiveScreen();window.scrollTo(0,0)}
function heading(k,t,desc,actions=[]){const h=el("div","heading");const left=el("div");left.append(el("div","eyebrow",k),el("h1","",t),el("p","",desc));const a=el("div","actions");actions.forEach(x=>a.append(x));h.append(left,a);return h}
function empty(t){return el("div","empty",t)}
function content(...nodes){$("content").replaceChildren(...nodes)}
function fileData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)})}
async function processImage(file,alpha=false){const src=await fileData(file);const n=new Image();n.src=src;await n.decode();const scale=Math.min(1,(alpha?1800:2400)/Math.max(n.naturalWidth,n.naturalHeight));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(n.naturalWidth*scale));c.height=Math.max(1,Math.round(n.naturalHeight*scale));const ctx=c.getContext("2d");if(!alpha){ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height)}ctx.drawImage(n,0,0,c.width,c.height);return c.toDataURL(alpha?"image/png":"image/jpeg",.91)}

async function driveRequest(action,params={}){
 const {session}=checked(await sb.auth.getSession());
 if(!session)throw Error("Oturumunuz sona erdi.");
 const r=await fetch("https://mxvubpmlatmpcihvnhii.supabase.co/functions/v1/drive-storage",{
  method:"POST",
  headers:{"Content-Type":"application/json","apikey":"sb_publishable_HiVYsAqYw9J9w3ckTWoPkA_lkdsns4P","Authorization":"Bearer "+session.access_token},
  body:JSON.stringify({action,...params})
 });
 const data=await r.json();
 if(!r.ok||!data.success)throw Error(data.error||data.message||"Drive bağlantı hatası");
 return data;
}
async function downloadAsset(path){
 const result=await driveRequest("read",{path});
 if(result.found)return await(await fetch(result.src)).blob();
 return checked(await bucket.download(path));
}
async function archiveThumb(path){
 const result=await driveRequest("read",{path,thumbnail:true});
 if(result.found)return result.src;
 return fileData(checked(await bucket.download(path)));
}
async function asset(path){
 if(!path)return "";
 if(path.startsWith("data:image/"))return path;
 if(urls.has(path))return urls.get(path);
 const src=await fileData(await downloadAsset(path));
 if(path.includes("/projects/")){
  if(urls.size>=24)urls.delete(urls.keys().next().value);
  urls.set(path,src);
 }
 return src;
}
async function upload(src,folder,created){
 const ext=src.startsWith("data:image/png")?".png":".jpg";
 const path=user.id+"/"+folder+"/"+crypto.randomUUID()+ext;
 await driveRequest("put",{path,src});
 created.push(path);
 return path;
}
// Uygulama kaynaklı silme, Drive dosyalarına uygulanmaz.
async function cleanup(paths){for(const p of paths)urls.delete(p)}
function linkedPaths(){
 const set=new Set();
 for(const p of projects)for(const k of ["cover_path","logo_path"])if(p[k])set.add(p[k]);
 for(const r of reports){
  for(const k of ["cover_path","logo_path"])if(r.snapshot[k])set.add(r.snapshot[k]);
  for(const p of r.photos||[])if(p.path)set.add(p.path);
 }
 return [...set];
}
async function syncAllDrive(manual=false){
 await driveRequest("ping");
 const paths=linkedPaths(),todo=[];
 const bozer=(user.email||"").toLowerCase()==="bozer@users.rapor.example.com";
 for(let i=0;i<paths.length;i+=100){
  const batch=paths.slice(i,i+100);
  const status=await driveRequest("status",{paths:batch});
  const map=new Map(status.rows.map(r=>[r.path,r]));
  for(const p of batch){
   const m=map.get(p);
   if(m?.state==="pending"||((bozer||manual)&&(!m||!m.legacy_removed)))todo.push(p);
  }
 }
 let ok=0,failed=0;
 for(let i=0;i<todo.length;i++){
  $("busyText").textContent="Drive aktarımı: "+(i+1)+"/"+todo.length;
  try{await driveRequest("sync",{path:todo[i]});ok++}
  catch(e){console.error(e);failed++}
 }
 if(todo.length||manual)notice(ok+" dosya aktarıldı. "+failed+" dosya başarısız."+(failed?" Yeniden deneyebilirsiniz.":""),failed>0);
}
function manualDriveSync(){
 task(async()=>{await refresh();await syncAllDrive(true);go("photos",true)},"Drive arşivi kontrol ediliyor…");
}
async function latestArchiveReport(p){
 return checked(await sb.from("dr_reports").select("*").eq("id",p.reportId).single());
}
async function updateArchiveReport(r,photos){
 return checked(await sb.from("dr_reports").update({photos,updated_at:new Date().toISOString()}).eq("id",r.id).eq("updated_at",r.updated_at).select("*").single());
}
function deleteArchivePhoto(p){
 if(!confirm("Fotoğraf uygulamadan ve ilgili rapordan kaldırılacak. Google Drive'daki dosya korunacak. Devam edilsin mi?"))return;
 task(async()=>{
  const r=await latestArchiveReport(p);
  if(!r.photos.some(x=>x.path===p.path))throw Error("Fotoğraf artık bulunmuyor");
  await driveRequest("sync",{path:p.path});
  await updateArchiveReport(r,r.photos.filter(x=>x.path!==p.path));
  await refresh();go("photos",true);
  notice("Fotoğraf kaldırıldı. Drive kopyası korundu.");
 },"Fotoğraf kaydı kaldırılıyor…");
}
function editArchivePhoto(p){
 const dialog=el("dialog","archive-dialog");
 const form=el("div","panel");
 const cap=el("textarea");cap.maxLength=180;cap.value=p.caption||"";
 const f=el("input");f.type="file";f.accept="image/*";
 const actions=el("div","actions");
 const save=btn("Kaydet",async()=>{
  if(working)return;
  save.disabled=true;
  await task(async()=>{
   const r=await latestArchiveReport(p);
   if(!r.photos.some(x=>x.path===p.path))throw Error("Fotoğraf bulunamadı");
   if(f.files[0]){
    const src=await processImage(f.files[0],false);
    await driveRequest("replace",{path:p.path,src});
    urls.delete(p.path);
   }
   await updateArchiveReport(r,r.photos.map(x=>x.path===p.path?{...x,caption:cap.value.trim()}:x));
   dialog.close();await refresh();go("photos",true);notice("Fotoğraf güncellendi.");
  },"Fotoğraf düzenleniyor…");
  save.disabled=false;
 },"primary");
 actions.append(save,btn("Vazgeç",()=>dialog.close()));
 form.append(el("h3","","Fotoğrafı düzenle"),el("label","","Açıklama"),cap,el("label","","Yeni fotoğraf (isteğe bağlı)"),f,el("p","muted small","Fotoğraf numarası korunur. Yeni görsel seçersen Drive dosyasının içeriği güncellenir."),actions);
 dialog.append(form);
 document.body.append(dialog);
 dialog.addEventListener("close",()=>dialog.remove(),{once:true});
 dialog.showModal();
}

function userAlias(s){return s.toLowerCase().trim()+"@users.rapor.example.com"}
function authError(e){let s=e.message||String(e);if(/invalid login credentials/i.test(s))return "Kullanıcı adı veya şifre hatalı.";if(/already registered|already exists/i.test(s))return "Bu kullanıcı adı zaten kullanılıyor.";if(/email not confirmed/i.test(s))return "Supabase e-posta onayı ayarını kontrol edin.";return s}

async function refresh(){
 async function all(table,order){
  const out=[];let from=0;
  for(;;){
   const rows=checked(await sb.from(table).select("*").order(order,{ascending:false}).order("id",{ascending:false}).range(from,from+199));
   out.push(...rows);
   if(rows.length<200)break;
   from+=200;
  }
  return out;
 }
 [projects,reports]=await Promise.all([all("dr_projects","created_at"),all("dr_reports","report_date")]);
}
async function activate(u){user=u;$("auth").hidden=true;$("shell").hidden=false;$("usernameDisplay").textContent=u.user_metadata?.username||u.email.split("@")[0];await refresh();try{await syncAllDrive(false)}catch(e){notice("Drive bağlantısı: "+e.message,true)}go("home",true)}
let register=false;
$("authToggle").onclick=()=>{register=!register;$("authTitle").textContent=register?"Hesap oluştur":"Hesabına giriş yap";$("authSubmit").textContent=register?"Üye ol":"Giriş yap";$("authToggle").textContent=register?"Zaten hesabın var mı? Giriş yap":"Hesabın yok mu? Üye ol";$("authPassword").autocomplete=register?"new-password":"current-password"};
$("authForm").onsubmit=e=>{e.preventDefault();task(async()=>{const name=$("authUsername").value.trim().toLowerCase(),password=$("authPassword").value;if(!/^[a-z0-9_]{3,30}$/.test(name))throw Error("Kullanıcı adı 3–30 karakter; a-z, 0-9 veya alt çizgi içermeli.");if(password.length<8)throw Error("Şifre en az 8 karakter olmalı.");try{const result=checked(register?await sb.auth.signUp({email:userAlias(name),password,options:{data:{username:name}}}):await sb.auth.signInWithPassword({email:userAlias(name),password}));if(!result.session)throw Error("Oturum oluşturulamadı. Supabase e-posta onayı ve üyelik ayarını kontrol edin.");$("authPassword").value="";await activate(result.user)}catch(err){throw Error(authError(err))}},register?"Hesap oluşturuluyor…":"Giriş yapılıyor…")};
$("logout").onclick=()=>{if(!leave())return;task(async()=>{checked(await sb.auth.signOut());user=null;projects=[];reports=[];draft=null;projectDraft=null;urls.clear();dirty=false;prepared=null;$("content").replaceChildren();$("shell").hidden=true;$("auth").hidden=false},"Çıkış yapılıyor…")};
document.querySelectorAll(".nav button").forEach(n=>n.onclick=()=>go(n.dataset.view));
function renderProjectCard(p){const c=el("article","card");const cover=el("div","cover");if(p.cover_path){asset(p.cover_path).then(s=>{if(cover.isConnected)cover.replaceChildren(img(s))}).catch(()=>cover.textContent="Görsel yüklenemedi")}else cover.append(el("div","muted","PROJE GÖRSELİ"));const a=el("div","actions");a.append(btn("Rapor oluştur",()=>startReport(p.id),"primary"),btn("Düzenle",()=>editProject(p)));c.append(cover,el("h3","",p.name),el("p","muted small",address(p)||"Ada/parsel girilmemiş"),el("p","muted small","Kod: "+p.code),a);return c}
function dashboard(){const h=heading("ÇALIŞMA ALANI","Rapor yönetimi","Projelerini ve günlük şantiye raporlarını tek yerden yönet.",[btn("+ Yeni rapor",()=>go("new"),"primary")]);const stats=el("div","stats");[["Projeler",projects.length],["Toplam rapor",reports.length],["Bu ay",reports.filter(r=>r.report_date.slice(0,7)===today().slice(0,7)).length]].forEach(([t,n])=>{const c=el("div","card stat");c.append(el("span","muted",t),el("strong","",String(n)));stats.append(c)});const cards=el("div","cards");projects.slice(0,3).forEach(p=>cards.append(renderProjectCard(p)));const r=el("div","list");reports.slice(0,5).forEach(x=>r.append(reportRow(x)));content(h,stats,el("h2","section-title","Projelerim"),projects.length?cards:empty("Henüz projen yok. Projelerim bölümünden bir proje ekle."),btn("+ Proje ekle",()=>editProject(null)),el("h2","section-title","Son raporlar"),reports.length?r:empty("Henüz kaydedilmiş rapor yok."))}
function projectList(){const h=heading("PROJELER","Projelerim","Bir kez proje oluştur, her gün aynı bilgilerle rapor hazırla.",[btn("+ Proje ekle",()=>editProject(null),"primary")]);const cards=el("div","cards");projects.forEach(p=>cards.append(renderProjectCard(p)));content(h,projects.length?cards:empty("İlk projenizi ekleyin."))}
function reportRow(r){const row=el("div","report-row");const info=el("div");info.append(el("strong","",filename({snapshot:r.snapshot,date:r.report_date}).replace(/\.pdf$/,"")),el("div","muted small",r.snapshot.name+" · "+dateLabel(r.report_date)));const actions=el("div","actions");actions.append(btn("Düzenle",()=>openReport(r)),btn("PDF",()=>openReport(r,true),"primary"),btn("Sil",()=>deleteReport(r),"danger"));row.append(info,actions);return row}
function reportList(){const h=heading("ARŞİV","Raporlarım","Kaydedilmiş raporları bul, düzenle, indir veya sil.",[btn("+ Yeni rapor",()=>go("new"),"primary")]);const filters=el("div","panel formgrid");const search=el("input");search.placeholder="Proje veya rapor adı ara";const select=el("select");const all=el("option","","Tüm projeler");all.value="";select.append(all);projects.forEach(p=>{const o=el("option","",p.name);o.value=p.id;select.append(o)});filters.append(search,select);const list=el("div","list");function update(){const q=search.value.toLocaleLowerCase("tr-TR");const items=reports.filter(r=>(!select.value||r.project_id===select.value)&&[r.snapshot.name,r.snapshot.code,dateLabel(r.report_date),filename({snapshot:r.snapshot,date:r.report_date})].join(" ").toLocaleLowerCase("tr-TR").includes(q));list.replaceChildren(...(items.length?items.map(reportRow):[empty("Eşleşen rapor bulunamadı.")]))}search.oninput=select.onchange=update;update();content(h,filters,list)}
function editProject(p){if(!leave())return;view="projectEdit";dirty=false;projectDraft=p?{...p}:{name:"",code:"",district:"",block:"",parcel:"",cover_path:"",logo_path:""};const d=projectDraft;content(heading("PROJE AYARLARI",p?"Projeyi düzenle":"Yeni proje","Bu bilgiler yeni raporlara otomatik olarak aktarılır.",[btn("Geri",()=>go("projects"))]));const form=el("form","panel projectedit");form.innerHTML='<label>Proje adı</label><input id="pName" maxlength="100" required placeholder="Naula Residence 1"><label>PDF dosya kısaltması</label><input id="pCode" maxlength="20" required placeholder="NR1"><p class="small muted">Proje adından otomatik oluşturulur, değiştirilebilir.</p><label>Mahalle</label><input id="pDistrict" maxlength="100"><div class="formgrid"><div><label>Ada</label><input id="pBlock" maxlength="30"></div><div><label>Parsel</label><input id="pParcel" maxlength="30"></div></div><label>Proje PNG görseli</label><input id="pCover" type="file" accept="image/*"><div id="pCoverPreview"></div><label>Şirket logosu</label><input id="pLogo" type="file" accept="image/*"><div id="pLogoPreview"></div><div class="actions" style="margin-top:20px"><button class="primary" type="submit">Projeyi kaydet</button></div>'; $("content").append(form);
let autoCode=!p;
for(const [id,key] of [["pName","name"],["pCode","code"],["pDistrict","district"],["pBlock","block"],["pParcel","parcel"]]){$(id).value=d[key]||"";$(id).oninput=()=>{d[key]=$(id).value;if(key==="code")autoCode=false;if(key==="name"&&autoCode){d.code=initials(d.name);$("pCode").value=d.code}change()}}
async function showAsset(key,target){const n=$(target);n.replaceChildren();if(!d[key])return;try{const s=await asset(d[key]);if(!n.isConnected)return;n.append(img(s,"thumb"),btn("Kaldır",()=>{d[key]="";change();showAsset(key,target)},"danger"))}catch(e){notice(e.message,true)}}
for(const [id,key,target] of [["pCover","cover_path","pCoverPreview"],["pLogo","logo_path","pLogoPreview"]]){$(id).onchange=()=>task(async()=>{const f=$(id).files[0];if(f){d[key]=await processImage(f,true);change();await showAsset(key,target)}$(id).value=""},"Görsel hazırlanıyor…");showAsset(key,target)}
form.onsubmit=e=>{e.preventDefault();task(async()=>{if(!d.name.trim()||!d.code.trim())throw Error("Proje adı ve kısaltması zorunludur.");const created=[];try{const data={user_id:user.id,name:d.name.trim(),code:d.code.trim().toLocaleUpperCase("tr-TR").replace(/[\\/:*?"<>|]/g,"-"),district:d.district.trim(),block:d.block.trim(),parcel:d.parcel.trim(),cover_path:d.cover_path,logo_path:d.logo_path,updated_at:new Date().toISOString()};for(const key of ["cover_path","logo_path"])if(data[key].startsWith("data:"))data[key]=await upload(data[key],"projects",created);if(p)checked(await sb.from("dr_projects").update(data).eq("id",p.id).select("id").single());else checked(await sb.from("dr_projects").insert(data).select("id").single());}catch(err){await cleanup(created);throw err}dirty=false;await refresh();go("projects",true);notice("Proje kaydedildi.")},"Proje kaydediliyor…")};
}
function snapshot(p){return {name:p.name,code:p.code,district:p.district,block:p.block,parcel:p.parcel,cover_path:p.cover_path||"",logo_path:p.logo_path||""}}
function newReportScreen(){const h=heading("YENİ RAPOR","Proje seç","Proje bilgileri otomatik doldurulacak.",[btn("+ Proje ekle",()=>editProject(null))]);const c=el("div","cards");projects.forEach(p=>c.append(renderProjectCard(p)));content(h,projects.length?c:empty("Rapor oluşturmadan önce proje eklemen gerekiyor."))}
async function loadImages(d){d.cover=await asset(d.snapshot.cover_path);d.logo=await asset(d.snapshot.logo_path);for(let i=0;i<d.photos.length;i+=6){await Promise.all(d.photos.slice(i,i+6).map(async p=>p.src=await asset(p.path)))}}
function startReport(id){if(!leave())return;task(async()=>{const p=projects.find(p=>p.id===id);if(!p)throw Error("Proje bulunamadı.");draft={id:null,project_id:id,snapshot:snapshot(p),date:today(),works:"",staff:"",notes:"",per:2,photos:[]};await loadImages(draft);dirty=false;editor()},"Proje hazırlanıyor…")}
function openReport(r,download=false){if(!leave())return;task(async()=>{draft={id:r.id,project_id:r.project_id,snapshot:{...r.snapshot},date:r.report_date,works:r.works,staff:r.staff,notes:r.notes,per:r.photos_per_page,photos:r.photos.map(x=>({...x}))};await loadImages(draft);dirty=false;editor();if(download)notice("PDF indir düğmesiyle dosyanı indirebilirsin.")},"Rapor açılıyor…")}

function deleteReport(r){
 if(!confirm(filename({snapshot:r.snapshot,date:r.report_date})+" silinsin mi? Drive fotoğrafları korunacak."))return;
 task(async()=>{
  const latest=checked(await sb.from("dr_reports").select("*").eq("id",r.id).single());
  for(const p of latest.photos)await driveRequest("sync",{path:p.path});
  checked(await sb.from("dr_reports").delete().eq("id",r.id).eq("updated_at",latest.updated_at).select("id").single());
  await refresh();go(view==="home"?"home":"reports",true);
  notice("Rapor silindi. Drive fotoğrafları korundu.");
 },"Rapor siliniyor…");
}

function editor(){view="editor";prepared=null;const d=draft;for(const k of ["works","staff","notes"])d[k]=formatReportText(d[k],k);const h=heading("RAPOR DÜZENLEYİCİ",d.snapshot.name,address(d.snapshot),[btn("Arşive dön",()=>go("reports")),btn("Kaydet",saveReport,"primary")]);const grid=el("div","editor");const form=el("div","editorform");form.innerHTML='<section class="panel"><h3>01 · Rapor tarihi</h3><input type="date" id="rDate"><p id="rFile" class="muted small" style="margin-top:8px"></p></section><section class="panel"><h3>02 · Yapılan işler</h3><textarea id="rWorks" placeholder="Her yeni satır ayrı madde"></textarea></section><section class="panel"><h3>03 · Puantaj</h3><textarea id="rStaff" placeholder="5 Kalıpçı&#10;11 Demirci"></textarea><p class="muted small" id="staffCount"></p></section><section class="panel"><h3>04 · Notlar</h3><textarea id="rNotes" placeholder="Her yeni satır ayrı madde"></textarea></section><section class="panel"><h3>05 · Şantiye fotoğrafları</h3><label>Sayfa düzeni</label><select id="rPer"><option value="1">Sayfada 1 fotoğraf</option><option value="2">Sayfada 2 fotoğraf</option></select><label>Fotoğraf ekle</label><input type="file" id="rPhotos" accept="image/*" multiple><div id="photoList"></div></section><div class="actions"><button class="primary" id="save2">Raporu kaydet</button><button id="pdf">PDF indir</button><button id="share">WhatsApp için hazırla</button><button id="shareReady" class="primary" hidden>PDF paylaş / WhatsApp</button></div>';
const pre=el("div","previewbox");pre.innerHTML='<div class="toolbar"><strong>Canlı A4 önizleme</strong><span class="muted small" id="pageCount"></span></div><div class="previewscroll" id="previewScroll"><div class="pages" id="pages"></div></div>';grid.append(form,pre);content(h,grid);
for(const [id,key] of [["rDate","date"],["rWorks","works"],["rStaff","staff"],["rNotes","notes"],["rPer","per"]]){$(id).value=String(d[key]);$(id).oninput=()=>{if(key==="date"&&!$(id).value)return;d[key]=key==="per"?Number($(id).value):$(id).value;change();schedule()}}
for(const [id,key] of [["rWorks","works"],["rStaff","staff"],["rNotes","notes"]]){
 $(id).onblur=()=>{
  const formatted=formatReportText(d[key],key);
  if(formatted!==d[key]){
   d[key]=formatted;
   $(id).value=formatted;
   change();
   schedule();
  }
 };
}
$("save2").onclick=saveReport;$("pdf").onclick=()=>makePdf(true);$("share").onclick=()=>makePdf(false);$("shareReady").onclick=sharePdf;
$("rPhotos").onchange=()=>task(async()=>{let fail=0;for(const f of Array.from($("rPhotos").files)){try{d.photos.push({path:"",src:await processImage(f,false),caption:""})}catch(e){fail++}}$("rPhotos").value="";change();photoList();render();if(fail)notice(fail+" fotoğraf okunamadı. JPG veya PNG deneyin.",true)},"Fotoğraflar hazırlanıyor…");
photoList();render()}
function photoList(){const list=$("photoList");list.replaceChildren();list.append(el("p","muted small",draft.photos.length+" fotoğraf"));draft.photos.forEach((p,i)=>{const item=el("div","photoitem");const cap=el("input");cap.placeholder="Açıklama (isteğe bağlı)";cap.maxLength=180;cap.value=p.caption||"";cap.oninput=()=>{p.caption=cap.value;change();schedule()};const actions=el("div","actions");const move=n=>{const j=i+n;if(j<0||j>=draft.photos.length)return;[draft.photos[i],draft.photos[j]]=[draft.photos[j],draft.photos[i]];change();photoList();render()};const up=btn("↑",()=>move(-1)),down=btn("↓",()=>move(1));up.disabled=i===0;down.disabled=i===draft.photos.length-1;actions.append(el("span","muted small",p.number?photoArchive.photoName(p,draft.date,i):"#"+(i+1)),up,down,btn("Sil",()=>{draft.photos.splice(i,1);change();photoList();render()},"danger"));item.append(img(p.src),cap,actions);list.append(item)})}
const icons={works:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="none" stroke="#19bf41" stroke-width="3"/><path d="M8 16l5 5L25 9" fill="none" stroke="#19bf41" stroke-width="3" stroke-linecap="round"/></svg>',staff:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M4 23V16a12 12 0 0124 0v7l3 2v3H1v-3z" fill="#ffe364" stroke="#c8b13c"/><path d="M16 4v13" stroke="#d5b933" stroke-width="2"/></svg>',notes:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3" y="3" width="22" height="26" rx="2" fill="#fff" stroke="#555" stroke-width="2"/><path d="M7 9h14M7 14h14M7 19h14M7 24h9M20 22L29 8" stroke="#555" stroke-width="2"/></svg>'};
function fullHeader(d){const h=el("div","reporthead");const date=el("div","reportdate",dateLabel(d.date));date.append(el("small","",weekday(d.date)));const title=el("div","reporttitle");title.append(el("span","","GÜNLÜK RAPOR"));const row=el("div","projectband");if(d.cover)row.append(img(d.cover));const info=el("div","projectinfo",d.snapshot.name);info.append(el("small","",address(d.snapshot)));row.append(info);h.append(date,title,row);return h}
function contHeader(d,title){const h=el("div","conthead"),left=el("div"),date=el("div","date",dateLabel(d.date));left.append(el("strong","",title),el("small","",d.snapshot.name+" "+address(d.snapshot)));date.append(el("small","",weekday(d.date)));h.append(left,date);return h}
function footer(d){const f=el("div","reportfoot");if(d.logo)f.append(img(d.logo));return f}
function addTextPage(d,first){const sheet=el("article","sheet"),body=el("div","reportbody");sheet.append(first?fullHeader(d):contHeader(d,"GÜNLÜK RAPOR — DEVAM"),body,footer(d));$("pages").append(sheet);if(first){const title=sheet.querySelector(".reporttitle span");const w=title.getBoundingClientRect().width;title.style.transform="scaleX("+Math.min(1.5,365/Math.max(1,w))+")";const info=sheet.querySelector(".projectinfo");let size=36;while(info.scrollHeight>151&&size>17){info.style.fontSize=(--size)+"px";info.querySelector("small").style.fontSize=Math.max(15,size-5)+"px"}}return body}
function section(body,k,t){const s=el("section","reportsection");s.dataset.k=k;const heading=el("div","reportheading");heading.innerHTML=icons[k];heading.append(el("span","",t));const list=el("ul");s.append(heading,list);body.append(s);return list}
function fits(b){return b.scrollHeight<=b.clientHeight+1}
function render(){if(!draft||!$("pages"))return;clearTimeout(renderTimer);const d=draft,pages=$("pages");pages.style.zoom="1";pages.replaceChildren();let b=addTextPage(d,true);
for(const [k,t,entries] of [["works","Yapılan İşler:",lines(formatReportText(d.works,"works"))],["staff","Puantaj:",lines(formatReportText(d.staff,"staff"))],["notes","Notlar:",lines(formatReportText(d.notes,"notes"))]]){
if(!entries.length){const u=section(b,k,t);if(!fits(b)){u.parentElement.remove();b=addTextPage(d,false);section(b,k,t)}continue}
for(const entry of entries){let rest=entry;while(rest){const last=b.lastElementChild;let u=last?.dataset.k===k?last.querySelector("ul"):section(b,k,t);const li=el("li","",rest);u.append(li);if(fits(b)){rest="";continue}li.remove();if(!u.children.length)u.parentElement.remove();if(b.children.length){b=addTextPage(d,false);continue}u=section(b,k,t);const part=el("li");u.append(part);let lo=1,hi=rest.length,best=0;while(lo<=hi){const mid=Math.floor((lo+hi)/2);part.textContent=rest.slice(0,mid);if(fits(b)){best=mid;lo=mid+1}else hi=mid-1}best=Math.max(1,best);const space=rest.lastIndexOf(" ",best-1);if(space>best*.7)best=space;part.textContent=rest.slice(0,best);rest=rest.slice(best).trimStart();if(rest)b=addTextPage(d,false)}}}
const per=d.per===1?1:2;
for(let i=0;i<d.photos.length;i+=per){const items=d.photos.slice(i,i+per),page=el("article","sheet"),photoBody=el("div","photosheet");photoBody.style.gridTemplateRows="repeat("+items.length+",minmax(0,1fr))";items.forEach(p=>{const s=el("div","photoslot");s.append(img(p.src));if(p.caption)s.append(el("p","",p.caption));photoBody.append(s)});page.append(contHeader(d,"ŞANTİYE FOTOĞRAFLARI"),photoBody,footer(d));pages.append(page)}
sizeReportPhotos(pages);$("pageCount").textContent=pages.children.length+" A4 sayfa";$("rFile").textContent=filename(d);$("staffCount").textContent="Toplam personel: "+lines(d.staff).reduce((a,x)=>a+Number(x.match(/^\d+/)?.[0]||0),0);zoom()}
function zoom(){const p=$("pages"),v=$("previewScroll");if(p&&v)p.style.zoom=String(Math.min(1,Math.max(.15,v.clientWidth/794)))}
function schedule(){clearTimeout(renderTimer);renderTimer=setTimeout(render,120)}
window.addEventListener("resize",zoom);

function saveReport(){
 if(!draft)return;
 task(async()=>{
  const d=draft;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date))throw Error("Geçerli bir tarih girin.");
  const old=reports.find(r=>r.id===d.id);
  if(old){
   for(const p of old.photos){
    if(!d.photos.some(x=>x.path===p.path))await driveRequest("sync",{path:p.path});
   }
  }
  const created=[];
  for(const p of d.photos){
   if(!p.path)p.path=await upload(p.src,"reports",created);
  }
  const data={
   user_id:user.id,project_id:d.project_id,snapshot:d.snapshot,report_date:d.date,
   works:formatReportText(d.works,"works"),staff:formatReportText(d.staff,"staff"),
   notes:formatReportText(d.notes,"notes"),photos_per_page:d.per,
   photos:d.photos.map(p=>({path:p.path,caption:p.caption||""})),
   updated_at:new Date().toISOString()
  };
  const query=d.id?sb.from("dr_reports").update(data).eq("id",d.id).eq("updated_at",old.updated_at):sb.from("dr_reports").insert(data);
  const saved=checked(await query.select("*").single());
  d.id=saved.id;
  d.photos.forEach((p,i)=>p.number=saved.photos[i]?.number);
  dirty=false;photoList();
  let failed=0;
  for(let i=0;i<d.photos.length;i++){
   $("busyText").textContent="Drive klasörleri düzenleniyor: "+(i+1)+"/"+d.photos.length;
   try{await driveRequest("sync",{path:d.photos[i].path})}
   catch(e){console.error(e);failed++}
  }
  await refresh();
  notice(failed?"Rapor kaydedildi. "+failed+" fotoğrafın Drive düzenlemesi bekliyor. Arşivde aktarımı tekrar çalıştırın.":"Rapor ve Drive fotoğrafları kaydedildi.",failed>0);
 },"Rapor ve fotoğraflar kaydediliyor…");
}

function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
async function makePdf(download){if(!draft)return;await task(async()=>{if(!window.html2canvas||!window.jspdf)throw Error("PDF kütüphanesi yüklenemedi. İnternet bağlantısını kontrol edin.");render();const pages=$("pages");pages.style.zoom="1";try{await document.fonts.ready;await Promise.all([...pages.querySelectorAll("img")].map(n=>n.decode()));const pdf=new window.jspdf.jsPDF({orientation:"portrait",unit:"mm",format:"a4",compress:true});const sheets=[...pages.children];for(let i=0;i<sheets.length;i++){$("busyText").textContent="PDF hazırlanıyor: "+(i+1)+"/"+sheets.length;const canvas=await captureReportSheet(sheets[i]);if(i)pdf.addPage();pdf.addImage(canvas.toDataURL("image/jpeg",.94),"JPEG",0,0,210,297);canvas.width=1;canvas.height=1}prepared={blob:pdf.output("blob"),name:filename(draft)};if(download){downloadBlob(prepared.blob,prepared.name);notice("PDF hazırlandı.")}else{$("shareReady").hidden=false;notice("PDF hazır. PDF paylaş düğmesine basıp WhatsApp'ı seç.")}}finally{zoom()}},"PDF hazırlanıyor…")}
async function sharePdf(){if(!prepared)return;const file=new File([prepared.blob],prepared.name,{type:"application/pdf"});try{if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:prepared.name});return}downloadBlob(prepared.blob,prepared.name);notice("Bu tarayıcı dosya paylaşımını desteklemiyor. İndirilen PDF'yi WhatsApp'a ekleyin.")}catch(e){if(e.name!=="AbortError"){downloadBlob(prepared.blob,prepared.name);notice("Paylaşım başarısız. PDF indirildi; WhatsApp'a ekleyebilirsiniz.",true)}}}
function accountScreen(){const h=heading("HESAP","Hesabım","Şifreni güvenli şekilde güncelle.");const p=el("form","panel projectedit");p.innerHTML='<label>Yeni şifre</label><input id="newPassword" type="password" autocomplete="new-password" minlength="8" required><label>Yeni şifre tekrar</label><input id="confirmPassword" type="password" autocomplete="new-password" minlength="8" required><button class="primary" style="margin-top:15px" type="submit">Şifreyi değiştir</button><p class="muted small" style="margin-top:12px">Kullanıcı adıyla giriş kullanılır. E-posta doğrulaması ve e-posta ile şifre kurtarma bu sürümde yoktur.</p>';content(h,p);p.onsubmit=e=>{e.preventDefault();task(async()=>{const pw=$("newPassword").value;if(pw.length<8||pw!==$("confirmPassword").value)throw Error("Şifreler aynı ve en az 8 karakter olmalı.");checked(await sb.auth.updateUser({password:pw}));p.reset();notice("Şifren güncellendi.")},"Şifre güncelleniyor…")}}
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
task(async()=>{const {session}=checked(await sb.auth.getSession());if(session)await activate(session.user);else $("auth").hidden=false},"Oturum kontrol ediliyor…");
})();
