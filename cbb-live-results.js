/* CBB Hub preview (Dec 20, 2026): live scores from the shared live feed, bottom Results & Accuracy section,
   floating-control overlap cleanup, and Analyst Desk date / pregame wording. Display only; additive. */
(function(){'use strict';
var BL='https://betlab.sportslabshq.com/data/';
var LIVE={}, LIVE_SRC='', LIVE_AT='', NAMES={};
var E=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};

/* ---------- styles (scoped additions) ---------- */
var css=document.createElement('style');
css.textContent=[
'.sl-tog.cbb-docked{position:static!important;top:auto;left:auto;margin:0 8px 0 0;width:38px;height:38px;border-radius:10px}',
'body.cbb-side .w>h2{scroll-margin-top:90px}',
'.sl-intel-pill.cbb-pill-clear{bottom:calc(var(--cbb-bar-h,0px) + 14px + env(safe-area-inset-bottom))!important}',
'@media(max-width:520px){.sl-bar.cbb-bar-compact{padding:8px 10px!important;gap:8px!important;align-items:center!important}.sl-bar.cbb-bar-compact small{display:none!important}.sl-bar.cbb-bar-compact>div:first-child{flex:1 1 auto;min-width:0}.sl-bar.cbb-bar-compact>div:first-child b{font-size:12.5px;line-height:1.25;display:block}.sl-bar.cbb-bar-compact .sl-acts{flex:none;flex-wrap:nowrap!important}.sl-bar.cbb-bar-compact .sl-btn{padding:8px 10px!important;font-size:12px!important;white-space:nowrap}}',
'.cbb-live-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff5d6c;margin-right:5px;box-shadow:0 0 0 3px #ff5d6c33;vertical-align:1px}',
'.sched-status.cbb-live{color:#fda4af}.sched-status.cbb-final{color:#8ee04a}',
'.game-state .role-pill.cbb-live{background:#ff5d6c26;color:#fda4af;border:1px solid #ff5d6c77}',
'.cbb-live-note{margin:4px 0 6px}',
'#cbb-results{margin:18px 0 10px}#cbb-results>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-weight:800;font-size:14px;padding:12px 14px;border-radius:12px;background:linear-gradient(180deg,#101a31,#0d1629);border:1px solid var(--line);min-height:44px}',
'#cbb-results>summary::-webkit-details-marker{display:none}#cbb-results>summary .cbb-res-caret{margin-left:auto;color:#7dd3fc;font-size:12px}',
'#cbb-results[open]>summary .cbb-res-caret::after{content:"Hide"}#cbb-results:not([open])>summary .cbb-res-caret::after{content:"Show"}',
'.cbb-res-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:800;background:#13233f;border:1px solid #2b4570;color:#cfe3ff}',
'.cbb-res-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px;margin-top:10px}',
'.cbb-res-card{background:var(--panel2,#0d1629);border:1px solid var(--line);border-radius:12px;padding:12px}',
'.cbb-res-card h4{margin:0 0 8px;font-size:13px;color:#e6e9f5}',
'.cbb-counters{display:flex;flex-wrap:wrap;gap:8px}.cbb-counter{flex:1 1 90px;min-width:84px;background:#0b1326;border:1px solid #22304f;border-radius:10px;padding:8px 10px;text-align:center}',
'.cbb-counter .v{font-size:17px;font-weight:900;color:#fff}.cbb-counter .l{font-size:10.5px;color:#94a3b8;text-transform:uppercase;letter-spacing:.04em;font-weight:800;margin-top:2px}',
'.cbb-counter.ok .v{color:#8ee04a}.cbb-counter.bad .v{color:#ff8a95}',
'.cbb-desk-date{display:inline-block;margin:0 0 4px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:800;background:#13233f;border:1px solid #2b4570;color:#7dd3fc}'
].join('\n');
document.head.appendChild(css);

/* ---------- 1. live scores ---------- */
function etKey(d){return new Date(d).toLocaleDateString('en-CA',{timeZone:'America/New_York'})}
function loadNames(){return fetch('data/schedule_snapshot.json').then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(s){
 if(!s||!s.games)return; Object.keys(s.games).forEach(function(id){var g=s.games[id];NAMES[id]={away:g.awayName,home:g.homeName}})})}
function fromFeed(){return fetch(BL+'live_stats.json?t='+Math.floor(Date.now()/60000)).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(j){
 var out={},n=0; if(!j||!j.g)return null;
 Object.keys(j.g).forEach(function(k){if(k.indexOf('cbb|')!==0)return; var v=j.g[k]; if(!Array.isArray(v))return; n++;
  out[k.slice(4)]={state:v[0],clock:v[1],awayAb:v[2],as:v[3],homeAb:v[4],hs:v[5],start:v[6]}});
 return n?{map:out,at:j.updated}:null})}
function refreshLive(){return fromFeed().then(function(f){ if(f){LIVE=f.map;LIVE_SRC='feed';LIVE_AT=f.at} }).then(applyLive)}
function names(id,L){var n=NAMES[id]||{};return {away:n.away||L.awayName||L.awayAb||'Away',home:n.home||L.homeName||L.homeAb||'Home'}}
function scoreLine(id,L){var n=names(id,L);return n.away+' '+L.as+', '+n.home+' '+L.hs}
function clockText(L){return L.state==='post'?'Final':('Live · '+(L.clock||''))}
function applyLive(){
 /* schedule rows */
 var rows=document.querySelectorAll('#sched-out .sched-row');
 rows.forEach(function(row){
  var a=row.querySelector('a[href*="game.html?id="]'); if(!a)return;
  var id=decodeURIComponent((a.getAttribute('href').split('id=')[1]||'').split('&')[0]); var L=LIVE[id]; var st=row.querySelector('.sched-status'); if(!st)return;
  if(!L){ if(st.hasAttribute('data-cbb-live')){st.textContent=st.getAttribute('data-cbb-orig')||st.textContent;st.removeAttribute('data-cbb-live');st.classList.remove('cbb-live','cbb-final')} return }
  if(!st.hasAttribute('data-cbb-live')) st.setAttribute('data-cbb-orig',st.textContent);
  st.setAttribute('data-cbb-live',L.state);
  var txt=L.state==='in'?clockText(L)+' · '+scoreLine(id,L):'Final · '+scoreLine(id,L);
  if(st.textContent!==txt) st.innerHTML=(L.state==='in'?'<span class="cbb-live-dot"></span>':'')+E(txt);
  st.classList.toggle('cbb-live',L.state==='in'); st.classList.toggle('cbb-final',L.state==='post');
 });
 /* upset + featured matchup cards */
 document.querySelectorAll('[data-upset-id],[data-game-id]').forEach(function(card){
  var id=card.getAttribute('data-upset-id')||card.getAttribute('data-game-id'); var L=LIVE[id]; if(!L)return;
  var gs=card.querySelector(':scope > .game-state'); if(!gs)return;
  var pill=gs.querySelector('.role-pill'); if(!pill)return;
  var label=L.state==='in'?clockText(L):'Final';
  if(pill.textContent!==label) pill.textContent=label;
  pill.classList.toggle('cbb-live',L.state==='in'); if(L.state==='post'){pill.classList.remove('bn','tr');pill.classList.add('st')}
  var sc=gs.querySelector('.cbb-live-score'); if(!sc){sc=document.createElement('span');sc.className='cbb-live-score';gs.appendChild(sc)}
  var t=' '+scoreLine(id,L); if(sc.textContent!==t) sc.textContent=t;
  gs.querySelectorAll('.mut.sm').forEach(function(m){ if(/result not verified|score unavailable/.test(m.textContent)) m.style.display='none' });
 });
 /* live count note on the schedule card */
 var card=document.querySelector('#sched-out .card');
 if(card){ var live=Object.keys(LIVE).filter(function(k){return LIVE[k].state==='in'}).length;
  var note=card.querySelector('.cbb-live-note');
  if(!note){note=document.createElement('p');note.className='mut sm cbb-live-note';var h=card.querySelector('h3');if(h&&h.nextSibling)card.insertBefore(note,h.nextSibling);else card.appendChild(note)}
  var when=LIVE_AT?new Date(LIVE_AT):null; var wt=when&&!isNaN(when)?' · updated '+when.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET':'';
  var t=(live?live+' game'+(live===1?'':'s')+' live now. ':'')+'Live scores and finals refresh every minute'+wt+'.';
  if(note.textContent!==t) note.innerHTML=(live?'<span class="cbb-live-dot"></span>':'')+E(t);
 }
 fixDogLabels();
}
function fixDogLabels(){
 document.querySelectorAll('[data-upset-id] .role-pill').forEach(function(p){
  if(!/LIVE DOG/.test(p.textContent))return; var id=p.closest('[data-upset-id]').getAttribute('data-upset-id'); var L=LIVE[id];
  if(!(L&&L.state==='in')){ if(!p.hasAttribute('data-cbb-tier'))p.setAttribute('data-cbb-tier',p.textContent); p.textContent=p.textContent.replace('LIVE DOG','DOG') }
 });
}

/* ---------- 2. results & accuracy (bottom, collapsible) ---------- */
function pct(x){return x==null?'—':(x*100).toFixed(1)+'%'}
function counter(v,l,cls){return '<div class="cbb-counter '+(cls||'')+'"><div class="v">'+E(v)+'</div><div class="l">'+E(l)+'</div></div>'}
function when(s){ if(!s)return ''; var d=new Date(/Z$|[+-]\d\d:?\d\d$/.test(s)?s:s+'Z'); return isNaN(d)?'':d.toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET'}
function buildResults(){
 if(document.getElementById('cbb-results'))return;
 var foot=document.querySelector('.w > footer'); var det=document.createElement('details'); det.id='cbb-results';
 det.innerHTML='<summary><span>📊 Results &amp; Accuracy</span><span id="cbb-res-chips"></span><span class="cbb-res-caret" aria-hidden="true"></span></summary><div id="cbb-res-body" class="cbb-res-grid"><div class="mut sm">Loading results…</div></div>';
 if(foot) foot.parentNode.insertBefore(det,foot); else (document.querySelector('.w')||document.body).appendChild(det);
 var get=function(f){return fetch(BL+f+'?t='+Math.floor(Date.now()/6e5)).then(function(r){return r.ok?r.json():null}).catch(function(){return null})};
 Promise.all([get('cbb_clv_record.json'),get('cbb_live_record.json')]).then(function(r){
  var C=r[0],V=r[1],chips='',body='';
  if(C&&C.w!=null){ var n=(C.w||0)+(C.l||0)+(C.p||0);
   chips+='<span class="cbb-res-chip">Line value '+C.w+'–'+C.l+(C.p?'–'+C.p:'')+' · '+pct(n?C.w/n:null)+'</span>';
   body+='<div class="cbb-res-card"><h4>Pregame line value (closing line)</h4><div class="cbb-counters">'
    +counter(C.w+'–'+C.l+(C.p?'–'+C.p:''),'Record (W–L)')
    +counter(pct(n?C.w/n:null),'Win rate')
    +counter((C.mean_clv_pts>0?'+':'')+(C.mean_clv_pts!=null?(+C.mean_clv_pts).toFixed(2):'—'),'Avg closing-line value (pts)',C.mean_clv_pts>0?'ok':'')
    +counter(pct(C.pct_beat_close),'Beat the close')
    +counter(C.with_close!=null?C.with_close:'—','Games with a close')
    +'</div><p class="mut sm" style="margin:8px 0 0">'+(C.ci95_mean_clv?'Likely range for the average: '+(+C.ci95_mean_clv[0]).toFixed(2)+' to '+(+C.ci95_mean_clv[1]).toFixed(2)+' pts. ':'')+(C.watches!=null?C.watches+' tracked. ':'')+(C.updated?'Updated '+E(when(C.updated))+'.':'')+'</p></div>';
  }
  if(V&&V.n){
   chips+='<span class="cbb-res-chip">Live alerts '+V.ats_w+'–'+V.ats_l+(V.ats_p?'–'+V.ats_p:'')+' vs spread</span>';
   body+='<div class="cbb-res-card"><h4>Live alerts · cold-shooting home favorite trailing</h4><div class="cbb-counters">'
    +counter(V.n,'Graded alerts')
    +counter(V.home_win+'–'+(V.n-V.home_win),'Home team won')
    +counter(V.ats_w+'–'+V.ats_l+(V.ats_p?'–'+V.ats_p:''),'Vs pregame spread',V.ats_w>=V.ats_l?'ok':'bad')
    +counter(V.won_rest+'/'+V.n,'Won rest of game')
    +counter(V.beat_proxy+'/'+V.n,'Beat live line (proxy)')
    +'</div><p class="mut sm" style="margin:8px 0 0">Forward record from the alert point. Hit rates only, no units.'+(V.updated?' Updated '+E(when(V.updated))+'.':'')+'</p></div>';
  }
  document.getElementById('cbb-res-chips').innerHTML=chips;
  document.getElementById('cbb-res-body').innerHTML=body||'<div class="mut sm">Results are not available right now.</div>';
 });
}

/* ---------- 3. floating controls overlap cleanup ---------- */
function dockToggle(){
 var tog=document.querySelector('.sl-tog.sl-float'),bar=document.querySelector('#v2bar .in');
 if(tog&&bar){tog.classList.remove('sl-float');tog.classList.add('cbb-docked');bar.insertBefore(tog,bar.firstChild);document.body.style.paddingTop=''}
}
function clearPill(){
 var pill=document.querySelector('.sl-intel-pill'),bar=document.querySelector('.sl-bar');
 if(!pill)return;
 var h=bar?Math.ceil(bar.getBoundingClientRect().height):0;
 document.documentElement.style.setProperty('--cbb-bar-h',h+'px');
 pill.classList.toggle('cbb-pill-clear',!!bar);
 if(bar&&innerWidth<=520) bar.classList.add('cbb-bar-compact'); else if(bar) bar.classList.remove('cbb-bar-compact');
 /* keep the pill clear of the banner's buttons: if still overlapping, lift it above the banner */
 if(bar){var p=pill.getBoundingClientRect(),b=bar.getBoundingClientRect();
  if(p.bottom>b.top+2){document.documentElement.style.setProperty('--cbb-bar-h',Math.ceil(innerHeight-b.top)+'px')}}
}

/* ---------- 4. Analyst Desk: visible, dated, pregame wording ---------- */
var GS=null;
function loadGolden(){ if(GS)return Promise.resolve(GS); return fetch(BL+'golden_source.json?v='+Math.floor(Date.now()/6e5)).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(j){GS=j;return j})}
function dateLabel(iso){ if(!iso)return ''; var d=new Date(iso); if(isNaN(d))return '';
 return d.toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET'}
function fixDesk(){
 var desk=document.getElementById('sl-lab-inline-intel'); if(!desk)return;
 var w=document.querySelector('body > .w, .w');
 if(w&&desk.parentNode!==w){ var h2=w.querySelector(':scope > h2'); if(h2&&h2.nextSibling) w.insertBefore(desk,h2.nextSibling); else w.insertBefore(desk,w.firstChild) }
 loadGolden().then(function(g){
  var list=((g&&g.game_scripts)||{}).ncaamb||[]; if(!list.length)return;
  var box=desk.querySelector('#sl-lab-inline-cards'); if(!box)return;
  var cards=[].slice.call(box.children).filter(function(c){return c.querySelector('b')});
  var gi=0;
  cards.forEach(function(c){
   var head=c.querySelector('b'); if(!head)return; var t=head.textContent;
   var gs=list.filter(function(x){return t.indexOf(x.matchup)===0||t.indexOf(x.headline)===0})[0]; if(!gs)return;
   var live=LIVE_BY_MATCH(gs);
   if(!c.querySelector('.cbb-desk-date')&&gs.time){ var dl=document.createElement('div'); dl.className='cbb-desk-date'; dl.textContent=dateLabel(gs.time)+(live?'':' · Pregame'); head.parentNode.parentNode.insertBefore(dl,head.parentNode.nextSibling) }
   if(!live){ walkText(c,function(s){return s.replace(/Live Win Prob/g,'Win Prob').replace(/LIVE DOG/g,'DOG')}) }
  });
 });
}
function LIVE_BY_MATCH(gs){ /* live only if a live feed game matches by start time is not reliable; use state by id when present */
 var ids=Object.keys(LIVE); for(var i=0;i<ids.length;i++){ var L=LIVE[ids[i]]; if(L.state==='in'&&gs.time&&L.start&&Math.abs(new Date(L.start)-new Date(gs.time))<60000){ var nm=names(ids[i],L); if(nm.home&&gs.home&&nm.home.indexOf(gs.home)===0) return true } } return false }
function walkText(root,fn){ var wlk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),n; while((n=wlk.nextNode())){ var v=fn(n.nodeValue); if(v!==n.nodeValue)n.nodeValue=v } }

/* ---------- boot ---------- */
var pending=false;
function schedule(){ if(pending)return; pending=true; setTimeout(function(){pending=false; dockToggle(); clearPill(); fixDesk(); applyLive(); buildResults()},120) }
function boot(){
 loadNames().then(refreshLive);
 buildResults(); dockToggle(); clearPill();
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
 addEventListener('resize',clearPill);
 setInterval(refreshLive,60000);
 setTimeout(schedule,1500); setTimeout(schedule,4000);
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot):boot();
})();
