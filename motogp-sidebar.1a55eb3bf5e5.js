(()=>{
 const main=document.querySelector('main.wrap');if(!main)return;
 let shell=main.closest('.site-shell');if(!shell){shell=document.createElement('div');shell.className='site-shell';main.before(shell);shell.append(main);}
 const panel=document.createElement('aside');panel.className='motogp-panel';panel.id='motogpPanel';shell.prepend(panel);
 panel.innerHTML='<div class="mg-series" role="group"><button type="button" data-series="motogp" aria-controls="racingSeriesContent" aria-pressed="true">MotoGP</button><button type="button" data-series="wsbk" aria-controls="racingSeriesContent" aria-pressed="false">WorldSBK</button></div><div class="mg-content" id="racingSeriesContent"></div>';
 const content=panel.querySelector('.mg-content');
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
 const strings={
  tr:{panel:'Yarış takvimi ve puan durumu',select:'Yarış serisini seç',next:'Sıradaki yarış',last:'Son yarış · Podyum',calendar:'Takvim & podyumlar',races:'etap',riders:'Pilotlar',teams:'Takımlar',constructors:'Üreticiler',points:'Puan',name:'Ad',all:'Tümünü göster',less:'Daha az göster',pending:'Yarış bekleniyor',waiting:'Sonuç bekleniyor',cancelled:'İptal edildi',source:'Resmî veri',checked:'Güncelleme',auto:'Saatlik otomatik kontrol',sprint:'Puanlara Sprint yarışları dahildir.',sbkPoints:'Race 1, Superpole Race ve Race 2 puanları dahildir.',asof:'Puan durumu',stale:'Son doğrulanan veri gösteriliyor.',results:'Resmî sonuç',upcoming:'Sezon tamamlandı',loading:'Veriler yükleniyor…',error:'Veriler şu an yüklenemiyor.',r1:'Race 1',spr:'Superpole Race',r2:'Race 2'},
  en:{panel:'Racing calendar and standings',select:'Choose racing series',next:'Next race',last:'Latest race · Podium',calendar:'Calendar & podiums',races:'rounds',riders:'Riders',teams:'Teams',constructors:'Manufacturers',points:'Pts',name:'Name',all:'Show all',less:'Show less',pending:'Upcoming race',waiting:'Awaiting results',cancelled:'Cancelled',source:'Official data',checked:'Updated',auto:'Automatic hourly check',sprint:'Standings include Sprint points.',sbkPoints:'Standings include Race 1, Superpole Race and Race 2.',asof:'Standings after',stale:'Showing last verified data.',results:'Official result',upcoming:'Season complete',loading:'Loading data…',error:'Data is temporarily unavailable.',r1:'Race 1',spr:'Superpole Race',r2:'Race 2'},
  jp:{panel:'レース日程とランキング',select:'レースシリーズを選択',next:'次のレース',last:'最新レース · 表彰台',calendar:'日程と表彰台',races:'ラウンド',riders:'ライダー',teams:'チーム',constructors:'メーカー',points:'得点',name:'名前',all:'すべて表示',less:'折りたたむ',pending:'開催予定',waiting:'結果待ち',cancelled:'中止',source:'公式データ',checked:'更新',auto:'毎時自動確認',sprint:'得点にはスプリントも含まれます。',sbkPoints:'レース1、スーパーポールレース、レース2の得点を含みます。',asof:'ランキング更新',stale:'最後に確認したデータを表示中。',results:'公式結果',upcoming:'シーズン終了',loading:'読み込み中…',error:'データを読み込めません。',r1:'レース1',spr:'スーパーポールレース',r2:'レース2'}
 };
 const names={THA:['タイ','Tayland','Thailand'],BRA:['ブラジル','Brezilya','Brazil'],USA:['アメリカ','Amerika','Americas'],SPA:['スペイン','İspanya','Spain'],FRA:['フランス','Fransa','France'],CAT:['カタルーニャ','Katalunya','Catalunya'],ITA:['イタリア','İtalya','Italy'],HUN:['ハンガリー','Macaristan','Hungary'],CZE:['チェコ','Çekya','Czechia'],NED:['オランダ','Hollanda','Netherlands'],GER:['ドイツ','Almanya','Germany'],GBR:['イギリス','Britanya','Great Britain'],ARA:['アラゴン','Aragon','Aragon'],RSM:['サンマリノ','San Marino','San Marino'],AUT:['オーストリア','Avusturya','Austria'],JPN:['日本','Japonya','Japan'],INA:['インドネシア','Endonezya','Indonesia'],AUS:['オーストラリア','Avustralya','Australia'],MAL:['マレーシア','Malezya','Malaysia'],QAT:['カタール','Katar','Qatar'],POR:['ポルトガル','Portekiz','Portugal'],VAL:['バレンシア','Valensiya','Valencia']};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const lang=()=>typeof language!=='undefined'&&strings[language]?language:'tr';
 const locale=l=>({tr:'tr-TR',en:'en-GB',jp:'ja-JP'}[l]);
 const date=(day,l,opts={day:'numeric',month:'short'})=>new Intl.DateTimeFormat(locale(l),{...opts,timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
 const updated=(value,l)=>{const parts=new Intl.DateTimeFormat(locale(l),{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Etc/GMT-1'}).formatToParts(new Date(value)),part=type=>parts.find(p=>p.type===type)?.value||'';return `${part('day')} ${part('month')} ${part('year')} - ${part('hour')}:${part('minute')} (CET)`;};
 const link=u=>typeof u==='string'&&/^https:\/\/(?:www|resources)\.(?:motogp|worldsbk)\.com\//.test(u)?esc(u):'https://www.motogp.com/en/results';
 // The requested default is applied on every page opening; series is not persisted.
 let series='motogp';const datasets={},unavailable={},views={};
 for(const key of ['motogp','wsbk'])try{datasets[key]=JSON.parse(document.getElementById(key+'-seed').textContent)}catch{}
 const gp=(e,l)=>series==='wsbk'?(e.displayName||e.circuit||e.name):(names[e.code]?.[{jp:0,tr:1,en:2}[l]]||e.name);
 const raceLabel=(r,t)=>({R1:t.r1,SPR:t.spr,R2:t.r2}[r.type]||r.type);
 function table(rows,t,kind,collapsed){return `<table class="mg-table" id="mg-${series}-${kind}-table"><thead><tr><th scope="col">#</th><th scope="col">${t.name}</th><th scope="col">${t.points}</th></tr></thead><tbody>${rows.map((r,i)=>`<tr ${i>=5?`data-extra-row ${collapsed?'hidden':''}`:''} class="${r.position===1?'is-leader ':''}${r.name.includes('Toprak')?'is-turkish':''}"><td>${r.position}</td><td>${esc(r.name)}${kind==='rider'&&r.manufacturer?`<span class="mg-team-note">${esc(r.manufacturer)}</span>`:''}</td><td>${r.points}</td></tr>`).join('')}</tbody></table>`;}

 function remember(){views[series]={open:new Set([...content.querySelectorAll('[data-standing-toggle][aria-expanded="true"]')].map(d=>d.dataset.standingToggle)),scroll:content.querySelector('.mg-calendar')?.scrollTop};}
 function miniPodium(podium){return `<ol class="mg-mini-podium">${podium.map(r=>`<li><b>${r.position}</b><span>${esc(r.name)}</span></li>`).join('')}</ol>`;}
 function render(initial=false){
  const l=lang(),t=strings[l],data=datasets[series],sbk=series==='wsbk';panel.setAttribute('aria-label',t.panel);panel.dataset.series=series;
  panel.querySelector('.mg-series').setAttribute('aria-label',t.select);
  for(const button of panel.querySelectorAll('[data-series]'))button.setAttribute('aria-pressed',String(button.dataset.series===series));
  if(!data){content.innerHTML=`<p class="mg-meta" role="status">${unavailable[series]?t.error:t.loading}</p>`;return;}
  const view=views[series]||{},open=view.open||new Set();
  const calendar=data.calendar,last=calendar.filter(e=>e.podium&&e.raceStatus!=='CANCELLED').at(-1),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),next=calendar.find(e=>e.raceStatus!=='CANCELLED'&&(!e.podium||(sbk&&e.races?.length<3))&&e.end>=today),asof=calendar.find(e=>e.id===data.standingsEventId)||last;
  const podium=last?`<div class="mg-label">${t.last}${sbk&&last.races?.length?' · '+esc(raceLabel(last.races.at(-1),t)):''}</div><p class="mg-title">${esc(gp(last,l))}${sbk?'':' GP'}</p><p class="mg-meta">${esc(date(sbk?(last.races?.at(-1)?.date||last.end):last.end,l))}</p><ol class="mg-podium">${last.podium.map(r=>`<li><span class="mg-place mg-place-${r.position}">${r.position}</span><span class="mg-name">${esc(r.name)}</span><span class="mg-bike">${esc(r.manufacturer)}</span></li>`).join('')}</ol>`:'';
  content.innerHTML=`<div class="mg-heading"><strong>${sbk?'WorldSBK':'MotoGP'}</strong><span class="mg-year">${data.season}</span></div>
   ${next?`<div class="mg-next"><p class="mg-label">${t.next}</p><p class="mg-title">${esc(gp(next,l))}${sbk?'':' GP'}</p><p class="mg-meta">${esc(date(next.start,l))} – ${esc(date(next.end,l))}<br>${esc(next.circuit)}</p></div>`:`<p class="mg-meta">${t.upcoming}</p>`}
   ${podium}<div class="mg-divider"></div><h3 class="mg-section-title">${t.calendar}<span>${calendar.length} ${t.races}</span></h3>
   <div class="mg-calendar" tabindex="0" aria-label="${t.calendar}">${calendar.map(e=>`<div class="mg-race ${e.id===last?.id?'is-latest':''} ${e.id===next?.id?'is-next':''}" data-race="${esc(e.id)}"><div class="mg-race-date"><b>${new Date(e.end+'T12:00:00Z').getUTCDate()}</b>${esc(date(e.end,l,{month:'short'}))}</div><div><div class="mg-race-name">${esc(gp(e,l))}<span class="mg-country">${esc(e.country)}</span></div>${e.raceStatus==='CANCELLED'?`<p class="mg-pending mg-cancelled"><strong>${t.cancelled}</strong></p>`:sbk&&e.races?.length?e.races.map(r=>`<div class="mg-race-session"><span class="mg-session-label">${esc(raceLabel(r,t))}</span>${miniPodium(r.podium)}</div>`).join(''):e.podium?miniPodium(e.podium):`<p class="mg-pending">${e.end<today?t.waiting:t.pending}</p>`}${e.resultsUrl?`<a class="mg-result-link" href="${link(e.resultsUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(gp(e,l))} · ${t.results}">${t.results} ↗</a>`:''}</div></div>`).join('')}</div>
   <div class="mg-divider"></div><p class="mg-meta">${t.asof}: ${asof?esc(gp(asof,l))+' · '+esc(date(sbk?(asof.races?.at(-1)?.date||asof.end):asof.end,l)):data.season}<br>${sbk?t.sbkPoints:t.sprint}</p>
   ${[['rider',t.riders],['team',t.teams],['constructor',t.constructors]].map(([kind,title])=>{const rows=data.standings[kind]||[];return `<div class="mg-standings"><h3 class="mg-section-title">${title}</h3>${table(rows,t,kind,!open.has(kind))}${rows.length>5?`<button type="button" class="mg-more" data-standing-toggle="${kind}" data-count="${rows.length}" aria-controls="mg-${series}-${kind}-table" aria-expanded="${open.has(kind)}">${open.has(kind)?t.less:t.all+' ('+rows.length+')'}</button>`:''}</div>`}).join('')}
   <small class="mg-source">${t.source}: <a href="${link(data.sourceUrls.calendar)}" target="_blank" rel="noopener noreferrer">${sbk?'WorldSBK.com':'MotoGP.com'} ↗</a><span class="mg-status">${t.checked}: ${esc(updated(data.updatedAt,l))}</span></small>`;
  const list=content.querySelector('.mg-calendar');
  if(view.scroll!==undefined&&!initial)list.scrollTop=view.scroll;
  else {const current=list.querySelector('.is-latest')||list.querySelector('.is-next');if(current)list.scrollTop=current.offsetTop-list.firstElementChild.offsetTop-8;}
 }
 content.addEventListener('click',event=>{
  const button=event.target.closest('[data-standing-toggle]');if(!button)return;
  const expanded=button.getAttribute('aria-expanded')!=='true',table=document.getElementById(button.getAttribute('aria-controls'));
  for(const row of table.querySelectorAll('[data-extra-row]'))row.hidden=!expanded;
  button.setAttribute('aria-expanded',String(expanded));
  const t=strings[lang()];button.textContent=expanded?t.less:t.all+' ('+button.dataset.count+')';remember();
 });
 panel.querySelector('.mg-series').addEventListener('click',event=>{const button=event.target.closest('[data-series]');if(!button||button.dataset.series===series)return;remember();series=button.dataset.series;render();update(series);});
 render(true);
 if(typeof changeLanguage==='function'){const original=changeLanguage;changeLanguage=function(l){remember();original(l);render();};}
 async function update(key=series){if(location.protocol==='file:')return;try{const r=await fetch(key+'-seed.json',{cache:'no-cache'});if(!r.ok)throw Error();const fresh=await r.json();if(fresh.schema!==1||!Array.isArray(fresh.calendar)||!fresh.standings)throw Error();datasets[key]=fresh;unavailable[key]=false;if(series===key){remember();render();}}catch{unavailable[key]=true;if(series===key){remember();render();}}}
 update();setInterval(()=>{if(!document.hidden)update()},5*60*1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
})();
