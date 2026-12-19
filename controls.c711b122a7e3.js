(()=>{
const $=id=>document.getElementById(id),root=document.documentElement;
const text={tr:{size:'Yazı boyutu',down:'Yazıyı küçült',up:'Yazıyı büyüt',dark:'Koyu tema',light:'Açık tema',note:'Noktalı günlerde bülten var.',back:'Son sayıya dön',loading:'Bülten yükleniyor…',error:'Bülten yüklenemedi. Yeniden deneyin.'},en:{size:'Text size',down:'Smaller text',up:'Larger text',dark:'Dark theme',light:'Light theme',note:'Dotted days have a bulletin.',back:'Back to latest',loading:'Loading bulletin…',error:'Could not load this edition. Please try again.'},jp:{size:'文字サイズ',down:'文字を小さく',up:'文字を大きく',dark:'ダークテーマ',light:'ライトテーマ',note:'点の付いた日にはニュースがあります。',back:'最新号に戻る',loading:'読み込み中…',error:'読み込めませんでした。もう一度お試しください。'}};
const read=(key)=>{try{return localStorage.getItem(key)}catch{return null}},save=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
const scales=[.88,1,1.12,1.26,1.42];let index=2;
function photoPositions(){if(innerWidth<=600)return;document.querySelectorAll('article').forEach(a=>{const h=a.querySelector('h3');if(h)a.style.setProperty('--photo-top',(h.offsetTop+h.offsetHeight+10)+'px');const src=a.querySelector('.src');if(src)a.style.setProperty('--photo-bottom',(src.offsetHeight+14)+'px')})}
function applyScale(){root.style.setProperty('--fs',scales[index]);$('smaller').disabled=index===0;$('larger').disabled=index===4;requestAnimationFrame(photoPositions)}
$('smaller').onclick=()=>{index=Math.max(0,index-1);applyScale()};$('larger').onclick=()=>{index=Math.min(4,index+1);applyScale()};applyScale();addEventListener('resize',photoPositions);document.fonts.ready.then(photoPositions);
let theme=read('mb-theme');if(!['dark','light'].includes(theme))theme='light';
function applyTheme(){const dark=theme==='dark';root.dataset.theme=dark?'dark':'light';$('themeButton').setAttribute('aria-checked',String(dark));$('themeButton').title=text[language][dark?'light':'dark'];$('themeButton').setAttribute('aria-label',$('themeButton').title)}
$('themeButton').onclick=()=>{theme=root.dataset.theme==='dark'?'light':'dark';save('mb-theme',theme);applyTheme()};applyTheme();
let latest=document.querySelector('[data-current-edition]')?.dataset.currentEdition||'2026-10-12',current=latest,days=[latest],view=new Date(current+'T12:00:00Z'),busy=false;
let analyticsReady=false,lastBulletinView=null;
function trackEvent(name,parameters={}){
 if(typeof window.gtag!=='function')return;
 try{window.gtag('event',name,{send_to:'G-BY0GK7LW7C',bulletin_date:current,bulletin_language:language,...parameters})}catch{}
}
function trackBulletin(reason){
 const key=current+'|'+language;
 if(!analyticsReady||key===lastBulletinView)return;
 lastBulletinView=key;trackEvent('bulletin_view',{view_reason:reason});
}
const panes=[...document.querySelectorAll('[data-lang-pane]')],cache=new Map([[current,{panes:Object.fromEntries(panes.map(p=>[p.dataset.langPane,p.innerHTML])),images:{...images},mapping:[...mapping]}]]);
function dateLabel(day,options={day:'numeric',month:'long',year:'numeric'}){return new Intl.DateTimeFormat({tr:'tr-TR',en:'en-GB',jp:'ja-JP'}[language],{...options,timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'))}
function renderCalendar(){const y=view.getUTCFullYear(),m=view.getUTCMonth();$('calendarMonth').textContent=dateLabel(`${y}-${String(m+1).padStart(2,'0')}-01`,{month:'long',year:'numeric'});$('calendarGrid').replaceChildren();const weekday={tr:['Pt','Sa','Ça','Pe','Cu','Ct','Pz'],en:['Mo','Tu','We','Th','Fr','Sa','Su'],jp:['月','火','水','木','金','土','日']}[language];for(const name of weekday){const d=document.createElement('div');d.className='dow';d.textContent=name;$('calendarGrid').append(d)}const lead=(new Date(Date.UTC(y,m,1)).getUTCDay()+6)%7;for(let i=0;i<lead;i++)$('calendarGrid').append(document.createElement('span'));for(let n=1;n<=new Date(Date.UTC(y,m+1,0)).getUTCDate();n++){const day=`${y}-${String(m+1).padStart(2,'0')}-${String(n).padStart(2,'0')}`;const b=document.createElement('button');b.type='button';b.textContent=n;b.disabled=!days.includes(day);b.className=(days.includes(day)?'has ':'')+(current===day?'selected':'');b.setAttribute('aria-label',dateLabel(day));if(day===current)b.setAttribute('aria-current','date');b.onclick=()=>setDay(day);$('calendarGrid').append(b)}const month=`${y}-${String(m+1).padStart(2,'0')}`;const sorted=[...days].sort();$('calendarPrev').disabled=month<=sorted[0].slice(0,7);$('calendarNext').disabled=month>=sorted.at(-1).slice(0,7);$('dateNote').textContent=text[language].note}
function isArchive(day, now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 const today=Date.UTC(+v.year,+v.month-1,+v.day),issue=Date.parse(day+'T00:00:00Z');
 return Number.isFinite(issue)&&issue<=today-2*86400000;
}
function paint(){const t=text[language];$('archiveTag').parentElement.hidden=!isArchive(current);$('readingControls').setAttribute('aria-label',t.size);$('smaller').title=t.down;$('smaller').setAttribute('aria-label',t.down);$('larger').title=t.up;$('larger').setAttribute('aria-label',t.up);$('edition').textContent=dateLabel(current);$('dateButton').setAttribute('aria-label',dateLabel(current));$('selectEdition').textContent=dateLabel(latest);const active=panes.find(p=>p.dataset.langPane===language),count=active.querySelectorAll('article').length,sections=active.querySelectorAll('section').length;$('storyCount').textContent=language==='tr'?`${count} HABER · ${sections} BÖLÜM`:language==='en'?`${count} STORIES · ${sections} SECTIONS`:`${count} 件の記事 · ${sections} セクション`;$('archiveText').textContent=language==='tr'?`${dateLabel(current)} tarihli bülteni görüntülüyorsunuz.`:language==='en'?`You are viewing the ${dateLabel(current)} edition.`:`${dateLabel(current)}号を表示しています。`;$('archiveBack').hidden=current===latest;$('archiveBack').textContent=t.back;renderCalendar();applyTheme();requestAnimationFrame(photoPositions)}
const mastLines={tr:['CCemBoz.com'],en:['CCemBoz.com'],jp:['CCemBoz.com']};
const dateHints={tr:'Önceki sayılara erişmek için tıklayınız',en:'Click to view previous editions',jp:'過去の号を見るにはクリック'};
function paintFooter(){
 const time=$('lastUpdated'),date=new Date(time.dateTime);
 if(!Number.isFinite(date.getTime()))return;
 const locale={tr:'tr-TR',en:'en-GB',jp:'ja-JP'}[language];
 const parts=Object.fromEntries(new Intl.DateTimeFormat(locale,{timeZone:'Etc/GMT-1',day:'2-digit',month:'2-digit',year:'numeric',weekday:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
 time.textContent=`${parts.day}.${parts.month}.${parts.year} ${parts.weekday} ${parts.hour}:${parts.minute} (CET)`;
 $('footerUpdatedLabel').textContent={tr:'Son güncelleme:',en:'Last updated:',jp:'最終更新：'}[language];
 $('footerCopyright').textContent=`© ${parts.year} ccemboz.com. `+{tr:"Tüm hakları ccemboz.com'a aittir.",en:'All rights belong to ccemboz.com.',jp:'すべての権利はccemboz.comに帰属します。'}[language];
}
function paintHeader(){const lines=(mastLines[language]||mastLines.tr).map(line=>{const span=document.createElement('span');span.textContent=line;return span});$('mastname').replaceChildren(...lines);let hint=$('dateHint');if(!hint){hint=document.createElement('span');hint.id='dateHint';hint.className='date-hint';$('dateButton').append(hint)}hint.textContent=dateHints[language]||dateHints.tr;}
const originalLanguage=changeLanguage;changeLanguage=function(lang){const previous=language;originalLanguage(lang);paintHeader();paintFooter();paint();if(analyticsReady&&previous!==language){trackEvent('language_change',{previous_language:previous});trackBulletin('language')}};changeLanguage(read('moto-bulletin-language')||'tr');
$('dateButton').onclick=()=>{view=new Date(current+'T12:00:00Z');renderCalendar()};$('calendarPrev').onclick=()=>{view.setUTCMonth(view.getUTCMonth()-1);renderCalendar()};$('calendarNext').onclick=()=>{view.setUTCMonth(view.getUTCMonth()+1);renderCalendar()};$('archiveBack').onclick=()=>setDay(latest);$('selectEdition').onclick=()=>setDay(latest);
async function setDay(day){if(busy||!days.includes(day))return;closeDate();if(day===current)return;busy=true;const status=$('archiveStatus');status.hidden=false;status.textContent=text[language].loading;try{let entry=cache.get(day);if(!entry){const r=await fetch('b/'+day+'.json',{cache:'no-cache'});if(!r.ok)throw Error();entry=await r.json();if(!entry.panes?.tr)throw Error();cache.set(day,entry)}for(const p of panes)p.innerHTML=entry.panes[p.dataset.langPane]||entry.panes.tr;Object.assign(images,entry.images||{});if(entry.mapping){mapping.splice(0,mapping.length,...entry.mapping)}document.querySelectorAll('img[data-image]').forEach(i=>{if(images[i.dataset.image])i.src=images[i.dataset.image]});current=day;changeLanguage(language);const u=new URL(location.href);u.searchParams.set('date',day);history.replaceState(null,'',u);status.hidden=true;window.scrollTo(0,0);trackBulletin('archive')}catch{status.textContent=text[language].error}finally{busy=false}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-image-open]');if(!b)return;const id=b.dataset.imageOpen,img=$('largeImage');img.src=b.querySelector('img').src;img.alt=b.querySelector('img').alt;const item=mapping.find(m=>m.id===id);$('imageCredit').textContent=item?.credits?.[language]||item?.kaynak_kredi||'';$('lightbox').showModal()});
setInterval(()=>{$('archiveTag').parentElement.hidden=!isArchive(current)},60000);
fetch('b/index.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(async j=>{const valid=(Array.isArray(j)?j:j.days).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d));if(valid.length){days=[...new Set([current,...valid])].sort();latest=j.latest||days.at(-1);paint();const requested=new URL(location.href).searchParams.get('date');const target=(requested&&days.includes(requested))?requested:latest;if(target&&target!==current)await setDay(target)}analyticsReady=true;trackBulletin('initial')}).catch(()=>{analyticsReady=true;trackBulletin('initial')});
})();
