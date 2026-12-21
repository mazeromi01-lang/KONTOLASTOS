// Tambahan profil TikTok: foto profil, posting ulang, story, pengikut, mengikuti.
(()=>{
const note0=t=>h('p',{class:'mu',style:'margin-top:12px'},t);
function ttSites(handle){
  const out=h('div',{});
  async function run(site){
    out.replaceChildren(note0('Membuka situs di dalam Roti…'));sjShell.hidden=false;sjShell.scrollIntoView({behavior:'smooth'});
    try{
      const batch=await runScramjetSearch(handle,'tiktok',site);
      const r=batch.results.filter(x=>x.ok).sort((a,b)=>b.media.length-a.media.length)[0];
      if(!r){out.replaceChildren(note0('Belum ada hasil yang terbaca otomatis. Coba pilih satu situs, lalu lihat langsung di jendelanya.'));return}
      out.replaceChildren(note0(Object.entries(r.stats).map(([k,v])=>k+' '+fmt(v)).join(', ')),r.media.length?mediaGrid(r.media,'TikTok'):note0('Profil terbaca, tanpa media.'),note0('Sumber: '+r.site));
      out.scrollIntoView({behavior:'smooth'});
    }catch(e){out.replaceChildren(note0(e.message))}
  }
  return h('div',{},note0('Lihat juga lewat situs viewer'),h('div',{class:'acts'},['Otomatis','TokViewer','TikVib','TikLooker Repost'].map(n=>h('button',{class:'btn ghost',onclick:()=>run(n==='Otomatis'?'':n)},n))),out);
}
window.ttGagal=(q,e)=>{const u=handleOf(q);$('#out').replaceChildren(h('div',{class:'card'},h('p',{class:'t'},'@'+u),note0('Profil langsung belum bisa dimuat: '+e.message),ttSites(u)))};
const base=showProfile,API='https://www.tikwm.com/api';
const ab=u=>u&&u.startsWith('/')?'https://www.tikwm.com'+u:u;
let last=0;
async function tw(path){ // sumber gratis: jeda 1,2 detik per permintaan
  const d=Math.max(0,last+1200-Date.now());last=Date.now()+d;await new Promise(r=>setTimeout(r,d));
  const j=await(await fetch(API+path)).json();if(j.code!==0)throw new Error(j.msg||'gagal');return j.data||{};
}
function photo(src){
  const box=h('div',{style:'position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px'},
    h('img',{src,alt:'Foto profil',style:'width:min(100%,480px);max-height:75vh;object-fit:contain;border-radius:16px'}),
    h('div',{class:'acts'},h('a',{class:'btn',href:src,target:'_blank',rel:'noopener noreferrer'},'Buka ukuran penuh'),h('button',{class:'btn ghost',onclick:()=>box.remove()},'Tutup')));
  document.body.append(box);
}
function extras(u,card){
  const grid=card.querySelector('.grid'),av=card.querySelector('.av'),pane=h('div',{}),name=encodeURIComponent(u.handle);
  let id,turn=0;
  const src=ab(u.avatar),look=()=>photo(src);
  if(av){av.style.cursor='zoom-in';av.onclick=look}
  const note=t=>h('p',{class:'mu',style:'margin-top:12px'},t);
  const person=x=>h('button',{class:'btn ghost',style:'width:100%;justify-content:flex-start;margin-top:8px',onclick:()=>{$('#q').value=x.unique_id;go()}},
    h('img',{src:ab(x.avatar),alt:'',style:'width:36px;height:36px;border-radius:50%'}),(x.nickname||'')+' @'+x.unique_id);
  const post=x=>{const url='https://www.tiktok.com/@'+((x.author&&x.author.unique_id)||u.handle)+'/video/'+x.video_id,cover=ab(x.cover);
    return h('div',{class:'it',title:x.title,onclick:()=>previewPost(url,cover,x.title)},h('img',{src:cover,alt:''}),
      h('div',{class:'post-actions'},h('button',{class:'btn ghost',onclick:e=>{e.stopPropagation();downloadPost(url)}},'Download')))};
  async function load(kind,cursor,box,mine){
    const wait=note('Memuat…');box.after(wait);
    try{
      const people=kind!=='reposts';
      if(people&&!id)id=(await tw('/user/info?unique_id='+name)).user.id;
      const d=await tw(people?`/user/${kind}?user_id=${id}&count=50&time=${cursor}`:`/user/reposts?unique_id=${name}&count=18&cursor=${cursor}`);
      if(mine!==turn)return;
      const items=(people?d.followers||d.followings||d.following:d.videos)||[];
      box.append(...items.map(people?person:post));
      wait.remove();
      const next=people?d.time:d.cursor;
      if(d.hasMore&&next){const more=h('button',{class:'btn ghost',style:'margin-top:12px',onclick:()=>{more.remove();load(kind,next,box,mine)}},'Muat lagi');pane.append(more)}
      else if(!box.children.length)pane.append(note('Tidak ada data publik.'));
    }catch(e){if(mine===turn){wait.textContent='Belum bisa dimuat. Pesan sumber: '+e.message}}
  }
  function show(kind){
    const mine=++turn;pane.replaceChildren();if(grid)grid.style.display=kind?'none':'';
    if(!kind)return;
    if(u.priv){pane.append(note('Akun ini privat.'));return}
    const box=h('div',{class:kind==='reposts'?'grid':''});pane.append(box);load(kind,0,box,mine);
  }
  const tab=(t,fn)=>h('button',{class:'btn ghost',onclick:fn},t);
  const bar=h('div',{class:'acts'},tab('Lihat foto profil',look),tab('Posting',()=>show()),tab('Posting ulang',()=>show('reposts')),
    tab('Story',()=>{S.m='story';draw();$('#q').value=u.handle;go()}),tab('Pengikut',()=>show('followers')),tab('Mengikuti',()=>show('following')));
  if(grid)grid.before(bar,pane);else card.append(bar,pane);
  bar.after(ttSites(u.handle));
}
const sel=$('#sj-site'),chips=h('div',{class:'acts',style:'justify-content:center'});
const paint=()=>chips.replaceChildren(...[...sel.options].map(o=>h('button',{type:'button',class:sel.value===o.value?'btn':'btn ghost',style:'padding:8px 12px;font-size:13px',onclick:()=>{sel.value=o.value;sel.dispatchEvent(new Event('change'));paint();if($('#q').value)go()}},o.text)));
paint();$('#sj-pick').append(chips);
const hideBtn=h('button',{type:'button',class:'btn ghost'});
const setHide=v=>{sjFrame.style.cssText=v?'position:fixed;inset:0;opacity:0;pointer-events:none;z-index:-1':'';hideBtn.textContent=v?'Tampilkan penelusuran':'Sembunyikan penelusuran';try{localStorage.setItem('rm_hide',v?'1':'')}catch{}};
hideBtn.onclick=()=>setHide(!sjFrame.style.opacity);
let hidden=false;try{hidden=!!localStorage.getItem('rm_hide')}catch{}
setHide(hidden);$('#sj-auto-cancel').before(hideBtn);
showProfile=d=>{base(d);if(S.p==='tiktok'&&!d.officialOnly)extras(d.user,$('#out').querySelector('.card'))};
})();
