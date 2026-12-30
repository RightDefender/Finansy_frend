/* Финансы — логика приложения. Данные хранятся в файле в памяти приложения на телефоне и синхронизируются с Google Таблицей через Apps Script. */
(async()=>{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const NATIVE=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
const P=(window.Capacitor&&window.Capacitor.Plugins)||{};
const K='fin.v1';
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>iso(new Date());
const curYM=()=>today().slice(0,7);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LANG=(()=>{try{return JSON.parse(localStorage.getItem('fin.v1')||'{}').lang||localStorage.getItem('fin.lang')||''}catch(e){return ''}})()||'ru',LOC=LANG==='uk'?'uk-UA':'ru-RU';
const UKR=LANG==='uk';document.documentElement.lang=UKR?'uk':'ru';
const L2=(ru,uk)=>UKR?uk:ru;
/* перевод интерфейса на украинский: заменяем готовые фразы в тексте страницы */
const TR=(()=>{if(!UKR||!window.UK)return null;const keys=Object.keys(window.UK).sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));let re;
 try{re=new RegExp('(?<![А-Яа-яЁёІіЇїЄєҐґ\'])('+keys.join('|')+')(?![А-Яа-яЁёІіЇїЄєҐґ])','g')}catch(e){re=new RegExp('('+keys.join('|')+')','g')}
 return t=>t&&/[А-Яа-яЁё]/.test(t)?t.replace(re,m=>window.UK[m]||m):t})();
function trNode(n){if(!TR)return;if(n.nodeType===3){const p=n.parentNode;if(p&&(p.closest&&p.closest('[data-nt],script,style,textarea')))return;const v=n.nodeValue,t=TR(v);if(t!==v)n.nodeValue=t;return}
 if(n.nodeType!==1||n.closest('[data-nt]'))return;['placeholder','aria-label','title'].forEach(a=>{const v=n.getAttribute&&n.getAttribute(a);if(v){const t=TR(v);if(t!==v)n.setAttribute(a,t)}});
 const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let c;while((c=w.nextNode())){if(c.nodeType===3)trNode(c);else['placeholder','aria-label','title'].forEach(a=>{const v=c.getAttribute(a);if(v){const t=TR(v);if(t!==v)c.setAttribute(a,t)}})}}
if(TR){const mo=new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData')trNode(m.target);else m.addedNodes.forEach(trNode)}});document.addEventListener('DOMContentLoaded',()=>trNode(document.body));trNode(document.body);mo.observe(document.documentElement,{childList:true,subtree:true,characterData:true});document.title=TR(document.title)}
const CUR={EUR:{s:'€',n:['Евро','Євро']},UAH:{s:'₴',n:['Гривна','Гривня']},USD:{s:'$',n:['Доллар США','Долар США']},PLN:{s:'zł',n:['Польский злотый','Польський злотий']}};
const MAIN=(()=>{try{const c=JSON.parse(localStorage.getItem('fin.v1')||'{}').cur;return CUR[c]?c:'EUR'}catch(e){return 'EUR'}})(),CS=CUR[MAIN].s;
const curFmt={};const fmtC=(n,c)=>(curFmt[c]||(curFmt[c]=new Intl.NumberFormat(LOC,{style:'currency',currency:c,currencyDisplay:'narrowSymbol'}))).format(n||0);
const money=new Intl.NumberFormat(LOC,{style:'currency',currency:MAIN,currencyDisplay:'narrowSymbol'});
const money0=new Intl.NumberFormat(LOC,{style:'currency',currency:MAIN,currencyDisplay:'narrowSymbol',maximumFractionDigits:0});
const fmt=n=>money.format(n||0), fmt0=n=>money0.format(n||0);
const fmtS=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
const sum=a=>a.reduce((s,i)=>s+i.amt,0);
const r2=v=>Math.round(v*100)/100;
const parseAmt=v=>parseFloat(String(v).replace(/\s/g,'').replace(',','.'));
const daysIn=ym=>new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate();
const addM=(ym,k)=>{const d=new Date(+ym.slice(0,4),+ym.slice(5,7)-1+k,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const mName=(ym,o={month:'long',year:'numeric'})=>{const s=new Date(+ym.slice(0,4),+ym.slice(5,7)-1,1).toLocaleDateString(LOC,o).replace(/ (г|р)\.?$/,'').replace(' г.','').replace('.','');return s[0].toUpperCase()+s.slice(1)};
const dayName=d=>new Date(d+'T00:00').toLocaleDateString(LOC,{weekday:'short',day:'numeric',month:'long'});
const BOOK={p:'Личное',b:'Бизнес'};
const PAYS=['Наличные','Карта'];
const CORR='Корректировка';

/* ---------- иконки (линейные, 24×24) ---------- */
const ICONS={user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2c2.1.7 3.5 2.6 3.5 5.8"/>',
cart:'<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h8a2 2 0 0 0 2-1.6L21 7H6"/>',
coffee:'<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 2v3M12 2v3"/>',
home:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
wifi:'<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
sofa:'<path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/><path d="M5 19v2M19 19v2"/>',
bag:'<path d="M5 7h14l-1 14H6L5 7z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
fuel:'<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M3 21h12M4 10h10"/><path d="M14 8l3 2v8a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
car:'<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M3 12h18M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
bus:'<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21v-3M16 21v-3"/><circle cx="8" cy="14.5" r=".8"/><circle cx="16" cy="14.5" r=".8"/>',
shirt:'<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
pill:'<path d="M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z"/><path d="m7 7 7 7"/>',
shield:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
dumbbell:'<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
book:'<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h8"/>',
cigarette:'<rect x="2" y="13" width="17" height="4" rx="1"/><path d="M15 13v4M21 13v4M18 3c0 3 3 3 3 6M15 5c0 2 2 2 2 4"/>',
wine:'<path d="M8 3h8l-1 7a3 3 0 0 1-6 0z"/><path d="M12 13v8M8 21h8"/>',
gift:'<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8C10 4 6 4 7 7s5 1 5 1 4 2 5-1-3-3-5 1"/>',
alert:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
piggy:'<path d="M5 11a7 6 0 0 1 13-2h2v4h-2a7 6 0 0 1-3 4v3h-3v-2H9v2H6v-3a6 6 0 0 1-1-6z"/><circle cx="15" cy="10" r=".8"/><path d="M10 7h3"/>',
dots:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 13.5h2"/>',
briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
coins:'<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 14v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0-1.7-2.7-3-6-3"/>',
undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
spool:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',
wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
hammer:'<path d="m15 12-8.5 8.5a2.1 2.1 0 0 1-3-3L12 9"/><path d="M17.6 15 22 10.6M20 8l-4-4-3 1-2 2 6 6 2-2z"/>',
box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
truck:'<path d="M2 6h12v10H2zM14 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
store:'<path d="M3 9l2-5h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v9h14v-9M10 21v-5h4v5"/>',
percent:'<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
bank:'<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
megaphone:'<path d="M3 11v3l12 5V6L3 11z"/><path d="M15 9a3 3 0 0 1 0 6M6 14l1 6h3l-1-5"/>',
paperclip:'<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L14.5 7"/>',
cash:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
card:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
handshake:'<path d="M2 11l4-5 5 2 2-1 4 1 5 4"/><path d="M6 6l-4 5 9 8a1.5 1.5 0 0 0 2-2"/><path d="M13 17l1 1a1.5 1.5 0 0 0 2-2l-1-1M15 15l1 1a1.5 1.5 0 0 0 2-2l-4-4-3 2a1.5 1.5 0 0 1-2-2l3-3"/>',
scale:'<path d="M12 3v18M7 21h10M5 7h14"/><path d="m5 7-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
printer:'<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
heart:'<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
plane:'<path d="M10 14 3 11l1-2 8 1 5-6a2 2 0 0 1 3 3l-6 5 1 8-2 1-3-7"/>',
paw:'<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="9" r="2"/><path d="M8 18a4 4 0 0 1 8 0c0 2-2 3-4 2-2 1-4 0-4-2z"/>',
laptop:'<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
tv:'<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M8 21h8M12 17v4"/>',
headph:'<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
camera:'<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
watch:'<circle cx="12" cy="12" r="5.5"/><path d="M12 9.5V12l1.5 1.5"/><path d="M9 7 9.7 2.5h4.6L15 7M9 17l.7 4.5h4.6L15 17"/>',
washer:'<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7 6.5h1.5M11 6.5h1"/>',
bike:'<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5h1.5L15 9M8 6h3M15 9l-1-3h2.5"/>',
scooter:'<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M5 18h10l3-12h2.5M18 6h-2.5"/>',
roller:'<rect x="3" y="3" width="15" height="6" rx="1.5"/><path d="M18 6h2.5v5H11v3"/><rect x="9.5" y="14" width="3" height="7" rx="1"/>',
key:'<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 20 3M16 7l3 3M18.5 4.5 21 7"/>',
ski:'<path d="M4 20 20 4M8 21 21 8"/><circle cx="17" cy="3.5" r="1.2"/><path d="M3 18.5 5.5 21M6.5 20.5l2 1"/>',
tent:'<path d="M12 4 2 20h20L12 4z"/><path d="M12 4v16M9 20l3-6 3 6"/>',
beach:'<path d="M12 21V11"/><path d="M3 11a9 7 0 0 1 18 0H3z"/><path d="M12 4v-1"/><path d="M3 21h18"/>',
guitar:'<path d="M19.5 2.5 22 5l-2 1-5.5 5.5"/><path d="M14.5 9.5a3 3 0 0 0-4.2.3c-.8.9-.5 2-1.7 2.6-1.6.8-4 .6-5.1 2.4-1.2 2 .4 4.6 2.4 5.6 1.9 1 4.2.4 5.1-1.4.6-1.2 1.7-1 2.6-1.8a3 3 0 0 0 .9-4.6z"/><circle cx="9" cy="15" r="1.3"/>',
ticket:'<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V7z"/><path d="M14 7v10" stroke-dasharray="1.5 2"/>',
shoe:'<path d="M3 17V8l4 1 3 3 4 1.5 5 1.5a3 3 0 0 1 2 2.8V18H3z"/><path d="M3 18h18M8 12l1.5-1.5M10.5 13.5 12 12"/>',
ring:'<circle cx="12" cy="15" r="6"/><path d="M9.5 9.5 8 6l2-3h4l2 3-1.5 3.5"/><path d="M10 3l2 3 2-3"/>',
grad:'<path d="M2 9l10-5 10 5-10 5L2 9z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/>',
tooth:'<path d="M12 5.5C10 3.5 6 3 4.7 5.5 3.3 8.3 5 11 5.5 14c.4 2.6 1 6.5 2.5 6.5S10 16 12 16s2.5 4.5 4 4.5 2.1-3.9 2.5-6.5c.5-3 2.2-5.7.8-8.5C18 3 14 3.5 12 5.5z"/>',
wedding:'<circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/><path d="M10.5 6 12 3.5 13.5 6"/>',
baby:'<circle cx="12" cy="8" r="5"/><path d="M10 8h.01M14 8h.01M10.5 10.5a2 2 0 0 0 3 0M6 21a6 6 0 0 1 12 0"/>',
game:'<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3M15 12h.01M18 13h.01"/>',
tag:'<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
leaf:'<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 14 10"/>',
/* интерфейс */
plus:'<path d="M12 5v14M5 12h14"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',chart:'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',cl:'<path d="m15 18-6-6 6-6"/>',cr:'<path d="m9 18 6-6-6-6"/>',up:'<path d="m18 15-6-6-6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
cam:'<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
finger:'<path d="M12 11v3a8 8 0 0 1-1.5 5M8.5 8.5A5 5 0 0 1 17 12v2a12 12 0 0 1-.8 4M6 11a6 6 0 0 1 .5-2.4M5.5 15.5A12 12 0 0 0 6 14v-2M14 21a16 16 0 0 0 .9-3M4 5.5A9 9 0 0 1 21 12v1"/>',
bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',cloud:'<path d="M17.5 19a4.5 4.5 0 0 0 0-9h-1.3A7 7 0 1 0 4 15.3"/><path d="M8 17h8M12 13v8"/>',
image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
data:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',check:'<path d="m5 12 5 5L20 7"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',flag:'<path d="M5 21V4h12l-2 4 2 4H5"/>',trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'};
const ic=(n,cls='i')=>`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]||ICONS.dots}</svg>`;
const CAT_ICONS=['cart','coffee','home','wifi','sofa','bag','fuel','car','bus','plane','shirt','pill','heart','shield','dumbbell','book','cigarette','wine','gift','game','music','phone','paw','baby','alert','piggy','briefcase','coins','undo','cash','card','wallet','spool','printer','wrench','hammer','box','truck','store','percent','bank','megaphone','paperclip','globe','handshake','tag','leaf','scale','dots'];
const COLS=['#50B892','#D9822B','#5AA9E6','#E26D7A','#A98AF0','#D9B43C','#3FB8B8','#E9775A','#8CBF4F','#C77DBA','#7A8BA8','#4F7BE0'];
function iconFor(n){const t=n.toLowerCase();const R=[[/продукт|супермар|еда/,'cart'],[/кафе|доставк|фастфуд/,'coffee'],[/жиль|аренд.*жил|квартир/,'home'],[/интернет|связь|подписк/,'wifi'],[/дом|быт|мебел/,'sofa'],[/покупк|вещ/,'bag'],[/топлив|бензин/,'fuel'],[/авто|машин/,'car'],[/транспорт|поездк|проезд/,'bus'],[/одежд|обув/,'shirt'],[/медик|здоров|аптек/,'pill'],[/страхов/,'shield'],[/спорт|уход|парикмах/,'dumbbell'],[/образован|курс/,'book'],[/курен/,'cigarette'],[/алког/,'wine'],[/отдых|развлеч/,'game'],[/подар/,'gift'],[/вынужд|разов|непредв/,'alert'],[/перевод|накоплен/,'piggy'],[/зарплат/,'briefcase'],[/подработ|кэшб/,'coins'],[/возврат|компенс/,'undo'],[/филамент|пластик/,'spool'],[/запчаст|ремонт|принтер/,'wrench'],[/оборудов|инструмент/,'hammer'],[/упаков|доставк/,'box'],[/рынк|trödel|ярмар/,'store'],[/комисс|налог/,'percent'],[/банк|счёт|счет/,'bank'],[/реклам|софт/,'megaphone'],[/канцеляр|офис/,'paperclip'],[/нал\)|наличн/,'cash'],[/онлайн|etsy/,'globe'],[/b2b|фирм/,'handshake'],[/корректир/,'scale'],[/продаж/,'tag']];for(const[r,i]of R)if(r.test(t))return i;return 'dots'}
const DEF={p:{exp:['Продукты и супермаркеты','Кафе, доставка и фастфуд','Жилье и аренда','Интернет, связь и подписки','Дом, быт и мебель','Покупки и вещи','Авто: топливо','Авто: мойка и уход','Авто: обслуживание, страховка и налог','Транспорт и поездки','Одежда и обувь','Медикаменты и здоровье','Страховки','Спорт, уход и парикмахер','Образование и курсы','Курение','Алкоголь','Отдых, подарки и развлечения','Вынужденные / разовые траты','Переводы и накопления','Прочие расходы'],inc:['Зарплата','Подработки / Кэшбэк / Продажа вещей','Подарки и прочие поступления','Возвраты и компенсации']},
b:{exp:['Филамент и расходники','Запчасти и ремонт принтеров','Оборудование и инструменты','Упаковка и доставка','Рынки и аренда мест (Trödelmarkt)','Комиссии и налоги (Etsy, PayPal, сборы)','Банк и обслуживание счёта','Реклама и софт','Канцелярия и офис','Прочие расходы фирмы'],inc:['Продажи на рынках (нал)','Онлайн-продажи и заказы','Заказы от фирм (B2B)']}};
const mkCat=(n,k)=>({n,i:iconFor(n),c:COLS[k%COLS.length],h:false});
const defCats=()=>{const o={};for(const b in DEF){o[b]={};for(const t in DEF[b])o[b][t]=DEF[b][t].map((n,k)=>mkCat(n,k+(t==='inc'?3:0)))}return o};

/* ---------- состояние ---------- */
function seed(){const t=new Date(),out=[];let n=1;const add=(off,book,type,amt,cat,pay,note)=>{const d=new Date(t.getFullYear(),t.getMonth(),t.getDate()-off);out.push({id:'s'+n,ts:n++,book,type,amt,cat,pay,date:iso(d),note,sample:true})};
 [[40,'p','inc',2400,'Зарплата','Карта',''],[34,'p','exp',540,'Жилье и аренда','Карта','Квартплата'],[38,'b','exp',89,'Оборудование и инструменты','Карта','Шпатели'],[30,'b','exp',62,'Филамент и расходники','Карта','PLA 3 катушки'],[20,'b','inc',240,'Продажи на рынках (нал)','Наличные','Trödelmarkt'],[16,'p','exp',27,'Отдых, подарки и развлечения','Наличные','Кино'],[12,'p','exp',64.9,'Продукты и супермаркеты','Карта','Rewe'],[11,'b','exp',58,'Рынки и аренда мест (Trödelmarkt)','Карта','Место на рынке'],[9,'p','inc',2400,'Зарплата','Карта',''],[6,'p','exp',35,'Интернет, связь и подписки','Карта','Телефон'],[5,'b','exp',26,'Филамент и расходники','Наличные','PETG'],[3,'p','exp',58,'Транспорт и поездки','Карта','Проездной'],[2,'b','inc',180,'Заказы от фирм (B2B)','Карта','Verschlussstopfen'],[1,'p','exp',4.2,'Кафе, доставка и фастфуд','Наличные','Кофе'],[0,'p','exp',23.4,'Продукты и супермаркеты','Карта','Lidl']].forEach(a=>add(...a));return out}
/* журнал ошибок */
const ERRK='fin.err';
function logErr(msg,stack){try{const a=JSON.parse(localStorage.getItem(ERRK)||'[]');a.push({t:new Date().toISOString(),v:window.APP_VER||'preview',m:String(msg).slice(0,300),s:String(stack||'').slice(0,800)});localStorage.setItem(ERRK,JSON.stringify(a.slice(-40)))}catch(e){}}
window.addEventListener('error',e=>logErr(e.message,(e.error&&e.error.stack)||(e.filename+':'+e.lineno)));
window.addEventListener('unhandledrejection',e=>logErr('Promise: '+((e.reason&&e.reason.message)||e.reason),e.reason&&e.reason.stack));
const errList=()=>{try{return JSON.parse(localStorage.getItem(ERRK)||'[]')}catch(e){return []}};

/* хранилище: файл в памяти приложения (Android не чистит его вместе с данными браузера), запасная копия — localStorage */
const FS=P.Filesystem,DIR='DATA',SF='fin-state.json';
async function fsRead(path){try{const r=await FS.readFile({path,directory:DIR,encoding:'utf8'});return r.data}catch(e){return null}}
async function fsWrite(path,data){await FS.writeFile({path,directory:DIR,encoding:'utf8',data,recursive:true})}
async function fsDel(path){if(path&&path.startsWith('idb:'))return idb('delete',path.slice(4));try{await FS.deleteFile({path,directory:DIR})}catch(e){}}
function idb(op,key,val){return new Promise(res=>{try{const o=indexedDB.open('fin-photos',1);o.onupgradeneeded=()=>o.result.createObjectStore('p');o.onsuccess=()=>{const tx=o.result.transaction('p',op==='get'?'readonly':'readwrite'),st=tx.objectStore('p');const q=op==='get'?st.get(key):op==='put'?st.put(val,key):st.delete(key);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)};o.onerror=()=>res(null)}catch(e){res(null)}})}
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
let S=null;
if(FS&&NATIVE){const t=await fsRead(SF);if(t){try{S=JSON.parse(t)}catch(e){logErr('Файл данных повреждён',e.stack);const b=await fsRead('fin-state.bak.json');if(b)try{S=JSON.parse(b)}catch(e2){}}}}
if(!S){try{S=JSON.parse(localStorage.getItem(K))}catch(e){}if(S&&FS&&NATIVE)S._migrated=true}
if(!S||!Array.isArray(S.items))S={items:[]};
S.v=2;S.book=S.book==='b'?'b':'p';if(!S.cats||!S.cats.p)S.cats=defCats();S.url=S.url||'';S.queue=S.queue||[];S.wallets=S.wallets||{};S.limits=S.limits||{};S.recur=S.recur||[];
S.bg=S.bg||{mode:'season',fixed:'w1',custom:[]};if(!S.ui||S.ui.biz!==true){S.book='p'}S.ui=S.ui||{ga:.38,gb:18};S.snd=S.snd||{on:true,vib:true};if(S.snd.vol==null)S.snd.vol=.8;if(!S.snd.inc)S.snd.inc='cash';S.limHit=S.limHit||{};S.reports=S.reports||{};S.mail=S.mail||{on:false,hour:8};S.lock=S.lock||{pin:null,bio:false};S.remind=S.remind||{on:false,time:'21:00'};
S.items.forEach((i,k)=>{if(!i.ts)i.ts=k+1});
S.mov=S.mov||[];S.goals=S.goals||[];S.savCfg=S.savCfg||{pct:10};S.debts=S.debts||[];S.trip=S.trip||null;S.trips=S.trips||[];S.weeks=S.weeks||{};S.week=S.week||{on:true,time:'19:00'};if(!S.anim)S.anim='full';S.bk=S.bk||{};
let saveErr=false,saveT=null,writing=false,again=false;
async function writeFile(){if(writing){again=true;return}writing=true;try{const j=JSON.stringify(S);await fsWrite('fin-state.tmp.json',j);try{await FS.deleteFile({path:'fin-state.bak.json',directory:DIR})}catch(e){}try{await FS.rename({from:SF,to:'fin-state.bak.json',directory:DIR})}catch(e){}await FS.rename({from:'fin-state.tmp.json',to:SF,directory:DIR})}catch(e){logErr('Не удалось сохранить файл: '+e.message,e.stack)}writing=false;if(again){again=false;writeFile()}}
function save(){
 if(FS&&NATIVE){clearTimeout(saveT);saveT=setTimeout(writeFile,250);try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}return true}
 try{localStorage.setItem(K,JSON.stringify(S));saveErr=false;return true}catch(e){if(!saveErr)toast('Память для приложения заполнена. Удалите старые фото или включите синхронизацию.');saveErr=true;return false}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&saveT){clearTimeout(saveT);saveT=null;writeFile()}});

const cats=(b,t)=>S.cats[b][t==='pot'?'exp':t];
const catObj=(b,t,n)=>cats(b,t).find(c=>c.n===n)||(n===CORR?{n,i:'scale',c:'#7A8BA8'}:{n,i:iconFor(n||''),c:'#7A8BA8'});
const icBox=(c,cls='ic')=>`<span class="${cls}" style="background:${esc(c.c)}">${ic(c.i)}</span>`;
const items=b=>S.items.filter(i=>i.book===b&&(typeof whoOk!=='function'||whoOk(i)));
const inMonth=(b,ym)=>S.items.filter(i=>i.book===b&&i.date.startsWith(ym)&&(typeof whoOk!=='function'||whoOk(i)));
const inc=a=>sum(a.filter(i=>i.type==='inc')), exp=a=>sum(a.filter(i=>i.type==='exp'));

let cur=curYM(), view='list', anTab='month', q='', qCat='', qLimit=150, lastBig=0, prevView='list';

/* ---------- фон ---------- */
const BG_OLD=['w1','w2','w3','sp1','sp2','sp3','su1','su2','su3','au1','au2','au3'],BG_TOD=['w_m','w_d','w_e','sp_m','sp_d','sp_e','su_m','su_d','su_e','au_m','au_d','au_e'],BG_ALL=[...BG_TOD,...BG_OLD];
const BGI={"au1":[0.02,"#25170d","#281a10"],"au2":[0.26,"#2a2f2d","#131411"],"au3":[0.2,"#262827","#1b140e"],"au_d":[0.18,"#534025","#352a20"],"au_e":[0,"#0f0c0d","#130c07"],"au_m":[0.27,"#514539","#231910"],"sp1":[0.27,"#3a3536","#171812"],"sp2":[0.2,"#2a2f2d","#111504"],"sp3":[0.21,"#252828","#060805"],"sp_d":[0.51,"#3c3f42","#121505"],"sp_e":[0.42,"#4d4443","#121309"],"sp_m":[0.47,"#4d4b49","#1b1c11"],"su1":[0.25,"#2f2e2d","#0d0c0a"],"su2":[0.17,"#282d2d","#110f0a"],"su3":[0.23,"#203347","#0b0f05"],"su_d":[0.18,"#393c2d","#17190a"],"su_e":[0,"#020c19","#050603"],"su_m":[0.49,"#3e4043","#141a1b"],"w1":[0.05,"#12263b","#152332"],"w2":[0.13,"#1d2425","#1f262a"],"w3":[0,"#0d1d2d","#1c2531"],"w_d":[0.42,"#363f48","#32383f"],"w_e":[0.07,"#13273a","#253241"],"w_m":[0.49,"#3f4045","#313338"]};
const tod=()=>{const h=new Date().getHours();return h>=5&&h<11?'m':h>=11&&h<17?'d':'e'};const night=()=>{const h=new Date().getHours();return h>=22||h<5};
const BG_NAMES={w_m:'Зимнее утро',w_d:'Зимний день',w_e:'Зимний вечер',sp_m:'Весеннее утро',sp_d:'Весенний день',sp_e:'Весенний вечер',su_m:'Летнее утро',su_d:'Летний день',su_e:'Летний вечер',au_m:'Осеннее утро',au_d:'Осенний день',au_e:'Осенний вечер',w1:'Зимний лес',w2:'Ледяное озеро',w3:'Деревня в снегу',sp1:'Сакура',sp2:'Радуга',sp3:'Тюльпаны',su1:'Лаванда',su2:'Море',su3:'Альпы',au1:'Осенний лес',au2:'Озеро осенью',au3:'Виноградники'};
const seasonKey=()=>{const m=new Date().getMonth();return m<2||m===11?'w':m<5?'sp':m<8?'su':'au'};
const weekNo=()=>Math.floor((Date.now()/864e5+3)/7);
function bgSrc(){const w=weekNo(),m=S.bg.mode;
 if(m==='fixed'){if(S.bg.fixed.startsWith('c')){const d=localStorage.getItem('fin.bg.'+S.bg.fixed);if(d)return d}else return `bg/${S.bg.fixed}.webp`}
 if(m==='custom'&&S.bg.custom.length){const id=S.bg.custom[w%S.bg.custom.length];const d=localStorage.getItem('fin.bg.'+id);if(d)return d}
 if(m==='week')return `bg/${BG_OLD[w%12]}.webp`;
 return `bg/${seasonKey()}_${tod()}.webp`}
let lastBg='',lastFxKey='';
function setBars(top,bot){const E=P.EdgeToEdge;if(!E)return;(E.setStatusBarColor?E.setStatusBarColor({color:top}):Promise.reject()).catch(()=>E.setBackgroundColor&&E.setBackgroundColor({color:top}).catch(()=>{}));if(E.setNavigationBarColor)E.setNavigationBarColor({color:bot}).catch(()=>{})}
function drawBg(){const s=bgSrc();const k=(s.match(/^bg\/(.+)\.webp$/)||[])[1],inf=BGI[k]||[.25,'#1d2b2a','#1d2b2a'],dim=Math.min(.7,inf[0]+(night()&&S.bg.mode==='season'?.18:0));
 const B=$('#bg');B.style.setProperty('--dim',dim);setBars(inf[1],inf[2]);
 const fk=seasonKey()+tod()+(document.documentElement.dataset.anim||'')+(S.ui.fx!==false);if(fk!==lastFxKey){lastFxKey=fk;drawFx()}
 if(s!==lastBg){const first=!lastBg;lastBg=s;if(first||!animOn())B.style.backgroundImage=`url("${s}")`;else{const im=new Image();im.onload=()=>{const o=$('#bg2');o.style.backgroundImage=B.style.backgroundImage;o.style.setProperty('--dim',B.style.getPropertyValue('--dim'));o.style.transition='none';o.style.opacity='1';B.style.backgroundImage=`url("${s}")`;void o.offsetWidth;o.style.transition='opacity 2.4s ease';o.style.opacity='0'};im.src=s}}}

/* ---------- общие окна ---------- */
let tt;
function toast(msg,undo,ms,cls){const t=$('#toast');t.className='toast '+(cls||'');t.querySelector('span').textContent=msg;const b=t.querySelector('button');b.hidden=!undo;b.onclick=()=>{undo();t.hidden=true};t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,ms||(undo?6000:2800))}
function ask(html,btns){return new Promise(res=>{$('#dm').innerHTML=html;$('#da').innerHTML=btns.map((b,k)=>`<button type="button" class="btn ${b.cls||''}" data-k="${k}">${esc(b.t)}</button>`).join('');$('#dlg').hidden=false;$('#da').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('#dlg').hidden=true;res(btns[+b.dataset.k].v)}})}
/* звуки, вибрация, вид стекла */
const AUD={};
function play(n){if(!S.snd.on)return;try{const a=AUD[n]||(AUD[n]=new Audio('snd/'+n+'.wav'));a.volume=Math.max(0,Math.min(1,S.snd.vol));a.currentTime=0;a.play().catch(()=>{})}catch(e){}}
function vib(x){if(!S.snd.vib)return;const d=Array.isArray(x)?x:[x];try{if(P.Haptics){P.Haptics.vibrate({duration:d[0]});if(d.length>2)setTimeout(()=>P.Haptics.vibrate({duration:d[2]}),d[0]+d[1])}else if(navigator.vibrate)navigator.vibrate(d)}catch(e){}}
function applyUI(){const st=document.documentElement.style;st.setProperty('--ga',S.ui.ga);st.setProperty('--gb',S.ui.gb+'px')}
let SH=null;
function openSheet(html,h={},tint){$('#sb').innerHTML=html;SH=h;const sh=$('#sheet .sh');sh.style.setProperty('--tint',tint||'transparent');sh.scrollTop=0;$('#sheet').hidden=false}
function closeSheet(){$('#sheet').hidden=true;SH=null;$('#add').classList.remove('rot');if(typeof setKb==='function')setKb(0);const sh=$('#sheet .sh');sh.style.transform=''}
function attachSwipe(sh,close){let y0=null,dy=0,t0=0,ok=false;
 sh.addEventListener('touchstart',e=>{if(sh.scrollTop>2||e.target.closest('.np,input,select,textarea,.rng')){y0=null;return}y0=e.touches[0].clientY;dy=0;t0=Date.now();ok=false},{passive:true});
 sh.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(!ok){if(dy>10&&sh.scrollTop<=0)ok=true;else{if(dy<-4)y0=null;return}}e.preventDefault();sh.classList.add('drag');sh.style.transform=`translateY(${Math.max(0,dy)}px)`},{passive:false});
 sh.addEventListener('touchend',()=>{if(y0==null)return;y0=null;sh.classList.remove('drag');if(!ok)return;const v=dy/Math.max(1,Date.now()-t0);sh.classList.add('back');
  if(dy>110||v>.6){sh.style.transform='translateY(110%)';setTimeout(()=>{close();sh.classList.remove('back');sh.style.transform=''},240)}else{sh.style.transform='';setTimeout(()=>sh.classList.remove('back'),260)}})}
attachSwipe($('#sheet .sh'),()=>closeSheet());
{let ny=null,nd=0;const sb=$('#sheet');
 sb.addEventListener('touchstart',e=>{const np=e.target.closest('.np');ny=np?e.touches[0].clientY:null;nd=0},{passive:true});
 let raf=0;
 sb.addEventListener('touchmove',e=>{if(ny==null)return;nd=e.touches[0].clientY-ny;const np=$('#np');if(!np)return;np.classList.add('drag');if(!raf)raf=requestAnimationFrame(()=>{raf=0;np.style.transform=`translate3d(0,${Math.max(0,nd)}px,0)`})},{passive:true});
 sb.addEventListener('touchend',()=>{if(ny==null)return;ny=null;const np=$('#np');if(!np)return;cancelAnimationFrame(raf);raf=0;np.classList.remove('drag');
  if(nd>55){np.style.transform='translate3d(0,110%,0)';np.addEventListener('transitionend',()=>{np.hidden=true;np.style.transform='';drawAmt()},{once:true});setTimeout(()=>{if(!np.hidden){np.hidden=true;np.style.transform='';drawAmt()}},320);vib(8)}else np.style.transform=''})}
let H0=window.innerHeight,kbNow=0;
window.addEventListener('orientationchange',()=>setTimeout(()=>{H0=window.innerHeight;setKb(0)},400));
function setKb(h){h=Math.max(0,Math.round(h||0));if(typeof IOSW!=='undefined'&&IOSW)h=0;if(h<40)h=0;kbNow=h;document.documentElement.style.setProperty('--kb',h+'px');
 if(!h){window.scrollTo(0,window.scrollY);if(window.innerHeight>H0)H0=window.innerHeight;return}
 const a=document.activeElement;if(a&&a.matches('input,textarea'))setTimeout(()=>a.scrollIntoView({block:'center',behavior:'smooth'}),80)}
const kbFrom=i=>setKb((i&&i.keyboardHeight||0)-Math.max(0,H0-window.innerHeight));
if(P.Keyboard){P.Keyboard.addListener('keyboardDidShow',kbFrom);P.Keyboard.addListener('keyboardWillHide',()=>setKb(0));P.Keyboard.addListener('keyboardDidHide',()=>setKb(0))}
// iPhone (Safari и приложение с экрана «Домой») сам сдвигает страницу над клавиатурой.
// Поэтому на iOS окно не поднимаем вручную, а подгоняем под видимую часть экрана.
const IOSW=!P.Keyboard&&(/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
if(IOSW&&window.visualViewport){const vv=visualViewport,R=document.documentElement;R.classList.add('ios');
 const fit=()=>{R.style.setProperty('--vvh',vv.height+'px');R.style.setProperty('--vvt',vv.offsetTop+'px');const open=vv.height<window.innerHeight*0.85;R.classList.toggle('kbo',open);
  if(open){const a=document.activeElement;if(a&&a.matches('input,textarea'))setTimeout(()=>a.scrollIntoView({block:'nearest'}),60)}};
 vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit);fit()}
if(window.visualViewport&&!IOSW)visualViewport.addEventListener('resize',()=>{const vh=visualViewport.height;if(vh>=H0*0.85||vh>=window.innerHeight*0.98&&!P.Keyboard){if(kbNow)setKb(0)}else if(!P.Keyboard)setKb(window.innerHeight-vh)});
document.addEventListener('focusout',()=>setTimeout(()=>{const a=document.activeElement;if(!a||!a.matches('input,textarea,select'))setKb(0)},250));
window.addEventListener('resize',()=>{if(window.innerHeight>=H0*0.9&&kbNow)setKb(0);if(window.innerHeight>H0)H0=window.innerHeight});
$('#sheet').addEventListener('focusin',e=>{if(e.target.matches('input.fld')&&$('#np')&&!$('#np').hidden){$('#np').hidden=true;drawAmt()}});
let sheetGuard=0;
$('#sheet').addEventListener('click',e=>{if(Date.now()<sheetGuard){e.preventDefault();return}if(e.target.id==='sheet')return closeSheet();const b=e.target.closest('[data-a]');if(b&&SH&&SH.click)SH.click(b.dataset.a,b,e);});
$('#sheet').addEventListener('change',e=>{SH&&SH.change&&SH.change(e)});
$('#sheet').addEventListener('input',e=>{SH&&SH.input&&SH.input(e)});
$('#pv').onclick=()=>$('#pv').hidden=true;
const sw=(id,on)=>`<button type="button" class="sw" role="switch" data-a="${id}" aria-checked="${!!on}"></button>`;

/* ---------- свои окна выбора: календарь, категории, списки ---------- */
let PK=null;
function openPick(html,h){$('#pkb').innerHTML=html;PK=h||{};const sh=$('#pk .sh');sh.scrollTop=0;sh.style.transform='';$('#pk').hidden=false}
function closePick(){$('#pk').hidden=true;PK=null}
$('#pk').addEventListener('click',e=>{if(e.target.id==='pk')return closePick();const b=e.target.closest('[data-a]');if(b&&PK&&PK.click)PK.click(b.dataset.a,b,e)});
attachSwipe($('#pk .sh'),()=>closePick());
const fmtDate=d=>{const s2=new Date(d+'T00:00').toLocaleDateString(LOC,{day:'numeric',month:'long',year:'numeric'}).replace(/ (г|р)\.?$/,'').replace(' г.','');return s2};
const fmtDateS=d=>new Date(d+'T00:00').toLocaleDateString(LOC,{day:'numeric',month:'short'}).replace('.','');
const dateBtn=(a,v,ph)=>`<button type="button" class="fld selb" data-a="${a}">${ic('cal')}<span>${v?esc(fmtDate(v)):esc(ph||'Выбрать дату')}</span></button>`;
function calPick(o){
 let ym=((o.range?o.from:o.value)||today()).slice(0,7),mode='d',A=o.range?o.from:null,B=o.range?o.to:null,yy=+ym.slice(0,4);
 const has=new Set(S.items.map(i=>i.date));
 const draw=()=>{let h=`<h2>${esc(o.title||(o.range?'Выберите период':'Выберите дату'))}</h2>`;
  if(mode==='m'){const ys=[...new Set(S.items.map(i=>+i.date.slice(0,4)).concat(new Date().getFullYear(),yy))].sort();
   h+=`<div class="tabs">${ys.map(v=>`<button type="button" data-a="y" data-v="${v}" aria-pressed="${v===yy}">${v}</button>`).join('')}</div><div class="mgrid">${[...Array(12)].map((_,k)=>{const m=`${yy}-${pad(k+1)}`;return `<button type="button" data-a="mm" data-v="${m}" aria-pressed="${m===ym}">${esc(mName(m,{month:'short'}))}</button>`}).join('')}</div>`}
  else{const y=+ym.slice(0,4),m=+ym.slice(5,7),off=(new Date(y,m-1,1).getDay()+6)%7,n=daysIn(ym),T=today(),lo=A&&B?(A<B?A:B):A,hi=A&&B?(A<B?B:A):A;
   h+=`<div class="calh"><button type="button" class="ib" data-a="pm" aria-label="Предыдущий месяц">${ic('cl')}</button><button type="button" class="calt" data-a="mode">${esc(mName(ym))} ${ic('down')}</button><button type="button" class="ib" data-a="nm" aria-label="Следующий месяц">${ic('cr')}</button></div>
   <div class="calg">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(w=>`<span class="wd">${w}</span>`).join('')}${'<span></span>'.repeat(off)}${[...Array(n)].map((_,k)=>{const d=`${ym}-${pad(k+1)}`,sel=o.range?(d===lo||d===hi):d===o.value,inr=o.range&&lo&&hi&&d>lo&&d<hi;return `<button type="button" data-a="d" data-v="${d}" class="${sel?'sel':''}${inr?' inr':''}${d===T?' tod':''}">${k+1}${has.has(d)?'<i></i>':''}</button>`}).join('')}</div>`;
   if(o.range)h+=`<p class="lab" style="text-align:center">${A?(B?`${esc(fmtDateS(lo))} — ${esc(fmtDateS(hi))}`:`с ${esc(fmtDateS(A))} — выберите конец`):'Нажмите на первый день'}</p><div class="chips cq">${[['tm','Этот месяц'],['lm','Прошлый месяц'],['ty','Этот год']].map(([k,n2])=>`<button type="button" data-a="q" data-v="${k}">${n2}</button>`).join('')}</div><button type="button" class="btn wide" data-a="ok" ${A&&B?'':'disabled'}>Готово</button>`;
   else h+=`<div class="chips cq">${[['0','Сегодня'],['1','Вчера'],['2','Позавчера']].map(([k,n2])=>`<button type="button" data-a="q" data-v="${k}">${n2}</button>`).join('')}</div>`}
  openPick(h,{click(a,b){
   if(a==='pm'||a==='nm'){ym=addM(ym,a==='pm'?-1:1);draw()}else if(a==='mode'){mode='m';yy=+ym.slice(0,4);draw()}else if(a==='y'){yy=+b.dataset.v;draw()}else if(a==='mm'){ym=b.dataset.v;mode='d';draw()}
   else if(a==='d'){const d=b.dataset.v;if(!o.range){closePick();o.onPick(d);return}if(!A||(A&&B)){A=d;B=null}else B=d;draw()}
   else if(a==='q'){const k=b.dataset.v;if(!o.range){const dt=new Date();dt.setDate(dt.getDate()-+k);closePick();o.onPick(iso(dt));return}
    const c=curYM();if(k==='tm'){A=c+'-01';B=today()}else if(k==='lm'){const l=addM(c,-1);A=l+'-01';B=`${l}-${pad(daysIn(l))}`}else{A=c.slice(0,4)+'-01-01';B=today()}ym=A.slice(0,7);draw()}
   else if(a==='ok'&&A&&B){closePick();o.onRange(A<B?A:B,A<B?B:A)}}})};
 draw()}
function catPick(o){let t=o.type||'exp';
 const draw=()=>{const list=cats(o.book,t).filter(c=>!c.h||c.n===o.value);
  openPick(`<h2>${esc(o.title||'Категория')}</h2>${o.both?`<div class="seg"><button type="button" data-a="t" data-v="exp" aria-pressed="${t==='exp'}">Расходы</button><button type="button" data-a="t" data-v="inc" aria-pressed="${t==='inc'}">Доходы</button></div>`:''}
  ${o.allowAll?`<button type="button" class="btn ${o.value?'ghost':''} wide" data-a="all" style="margin:0 0 12px">${ic('grid')} Все категории</button>`:''}
  <div class="cg">${list.map(c=>`<button type="button" data-a="c" data-v="${esc(c.n)}" aria-pressed="${c.n===o.value}">${icBox(c)}${esc(c.n)}</button>`).join('')}</div>`,{click(a,b){if(a==='t'){t=b.dataset.v;draw()}else if(a==='all'){closePick();o.onPick('')}else if(a==='c'){closePick();o.onPick(b.dataset.v,t)}}})};draw()}
function listPick(o){openPick(`<h2>${esc(o.title)}</h2><div class="${o.grid?'mgrid':'lst'}">${o.items.map(x=>o.grid?`<button type="button" data-a="v" data-v="${esc(x.v)}" aria-pressed="${String(x.v)===String(o.value)}">${esc(x.l)}</button>`:`<button type="button" class="li" data-a="v" data-v="${esc(x.v)}">${x.i?ic(x.i):''}<span class="tx"><b>${esc(x.l)}</b>${x.s?`<small>${esc(x.s)}</small>`:''}</span>${String(x.v)===String(o.value)?`<span class="chev" style="color:var(--pos)">${ic('check')}</span>`:''}</button>`).join('')}</div>`,{click(a,b){if(a==='v'){closePick();o.onPick(b.dataset.v)}}})}
function timePick(o){let [h,m]=(o.value||'21:00').split(':').map(Number);
 const draw=()=>openPick(`<h2>${esc(o.title||'Время')}</h2><p class="big" style="text-align:center">${pad(h)}:${pad(m)}</p><p class="lab">Часы</p><div class="tgrid">${[...Array(24)].map((_,k)=>`<button type="button" data-a="h" data-v="${k}" aria-pressed="${k===h}">${pad(k)}</button>`).join('')}</div>
  <p class="lab">Минуты</p><div class="tgrid">${[0,5,10,15,20,25,30,35,40,45,50,55].map(k=>`<button type="button" data-a="m" data-v="${k}" aria-pressed="${k===m}">${pad(k)}</button>`).join('')}</div><button type="button" class="btn wide" data-a="ok">Готово</button>`,{click(a,b){if(a==='h'){h=+b.dataset.v;draw()}else if(a==='m'){m=+b.dataset.v;draw()}else if(a==='ok'){closePick();o.onPick(`${pad(h)}:${pad(m)}`)}}});draw()}


/* ---------- главный рендер ---------- */
$('#add').innerHTML=ic('plus');$('#tripb').innerHTML=ic('plane');$('#syncl').innerHTML=ic('leaf');$('#tripb').onclick=()=>openTrip();
$$('.nav button').forEach(b=>{const m={list:['list','Записи'],an:['chart','Аналитика'],set:['gear','Настройки']}[b.dataset.v];b.innerHTML=ic(m[0])+m[1]});
function render(){
 drawBg();
 $('#book').hidden=!S.ui.biz;$$('#book button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.b===S.book));
 $$('.nav button').forEach(b=>b.dataset.v===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 for(const v of ['list','an','set'])$('#v-'+v).hidden=v!==view;
 if(prevView!==view){const el=$('#v-'+view);el.classList.remove('enter');void el.offsetWidth;el.classList.add('enter');prevView=view}
 $('#tripb').hidden=!(S.trip&&S.trip.on);
 $('#add').hidden=view==='set';
 if(view==='list')renderList();else if(view==='an')renderAn();else renderSet();
}

/* ---------- записи ---------- */
$('#v-list').innerHTML=`<div id="whoc"></div><div id="payc" class="payc"></div><div class="hero gl" id="hero"></div><div id="wal"></div>
<div class="sbar"><input id="q" type="search" placeholder="Поиск по комментарию" autocomplete="off" aria-label="Поиск"><button type="button" id="qc" class="selb gl" aria-label="Категория"></button></div><div id="lst"></div>`;
function movEffect(m,p){// влияние движения (накопления/долги) на кошелёк p
 switch(m.kind){case 'sin':if(m.pay==='before')return 0;return (m.pay===p?-m.amt:0)+(m.place==='card'&&p==='Карта'?m.amt:0);
  case 'sback':return m.place==='env'&&p==='Наличные'?m.amt:0;
  case 'dgive':case 'drepay':return m.pay===p?-m.amt:0;
  case 'dret':case 'dtake':return m.pay===p?m.amt:0;default:return 0}}
function walletBal(b,p){const w=S.wallets[b+'|'+p];if(!w)return null;let s=w.amt;for(const i of S.items)if(i.book===b&&i.pay===p&&i.date>=w.date&&!i.savEnv&&!isMir(i))s+=i.type==='inc'?i.amt:-i.amt;if(b==='p')for(const m of S.mov)if(m.date>=w.date)s+=movEffect(m,p);return r2(s)}
const potBal=(pot,place)=>r2(S.mov.reduce((t,m)=>m.pot&&(pot==null||m.pot===pot)&&(!place||m.place===place)?t+(m.kind==='sin'?m.amt:m.kind==='sout'||m.kind==='sback'?-m.amt:0):t,0)-S.items.reduce((t,i)=>i.sav&&(pot==null||i.sav===pot)&&(!place||(place==='env')===!!i.savEnv)?t+i.amt:t,0));
const nzAvailTxt=()=>{const e=potBal('nz','env'),c=potBal('nz','card');return [e>0?fmt0(e)+' отдельно':'',c>0?fmt0(c)+' на карте':''].filter(Boolean).join(' · ')||'пусто'};
// сколько всего отложено на цель за вычетом возвратов, без учёта покупок
const potIn=pot=>S.mov.reduce((a,m)=>a+(m.pot!==pot?0:m.kind==='sin'?m.amt:m.kind==='sback'?-m.amt:0),0);
function movLocked(m){if(!m||m.kind!=='sin'||!m.pot||m.pot==='nz'||potBal(m.pot,m.place)-m.amt>=-0.005)return false;toast('Эти деньги уже потрачены или возвращены. Сначала удалите ту запись.',null,5000);return true}
function addMov(m){S.mov.push(m);enqueue('mupsert',m);mirrorMov(m)}
function delMov(id){const m=S.mov.find(x=>x.id===id);if(!m)return;S.mov=S.mov.filter(x=>x.id!==id);enqueue('mdelete',m);unmirror(id);mirrorPot(m.pot)}
const debtBal=d=>r2(S.mov.reduce((t,m)=>m.debt===d.id?t+(m.kind==='dgive'||m.kind==='dtake'?m.amt:m.kind==='dret'||m.kind==='drepay'?-m.amt:0):t,0));
const newId=()=>'A'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
function row(i){const c=catObj(i.book,i.type,i.cat);const sub=[i.orig?fmtO(i.orig)+(i.orig.approx?' ≈':''):'',i.sav?(i.sav==='nz'?'из НЗ':'из копилки'):i.pay,i.note,i.photo||i.photoUrl?'чек':'',i.book==='b'&&i.type==='inc'&&i.paid===false?'не оплачено':'',i.auto?L2('не подтверждено','не підтверджено'):'',S.shared&&i.by&&i.by!==S.me?'👤 '+i.by:'',i.lit?String(i.lit).replace('.',',')+' л':''].filter(Boolean).join(' · ');
 return `<li class="sw-li${i.id===flashId?' flash':''}"><span class="sbg" aria-hidden="true">${ic('trash')}${ic('trash')}</span><button type="button" class="sedit" data-ed="${esc(i.id)}" aria-label="Редактировать">${ic('edit')}</button><button type="button" class="sdel" data-del="${esc(i.id)}" aria-label="Удалить">${ic('trash')}</button><button type="button" class="it" data-id="${esc(i.id)}">${icBox(c)}<span class="tx"><b>${esc(i.cat)}</b><small>${esc(sub||'—')}</small></span><span class="am ${i.type}">${i.type==='inc'||i.amt<0?'+':'−'}${fmt(Math.abs(i.amt))}</span></button></li>`}
function dayGroups(list){const by={};list.forEach(i=>(by[i.date]??=[]).push(i));return Object.entries(by).map(([d,a])=>`<div class="dcard" id="d-${d}"><h3 class="day"><span>${esc(dayName(d))}</span><span>${fmtS(inc(a)-exp(a))}</span></h3><ul>${a.map(row).join('')}</ul></div>`).join('')}
const sortD=a=>a.slice().sort((x,y)=>y.date.localeCompare(x.date)||y.ts-x.ts);
function spark(its){const D=daysIn(cur),v=[...Array(D)].map((_,k)=>exp(its.filter(i=>+i.date.slice(8)===k+1)));const mx=Math.max(...v);if(!(mx>0))return '';
 const td=cur===curYM()?new Date().getDate():D+1;
 return `<div class="spark" aria-label="Траты по дням">${v.map((x,k)=>`<button type="button" data-day="${cur}-${pad(k+1)}" class="${k+1>td?'fut':''}${x?'':' z'}" style="--h:${x?Math.max(6,x/mx*100).toFixed(0):3}%" aria-label="${k+1}: ${esc(fmt0(x))}"></button>`).join('')}</div>`}
function goDay(d){const its=inMonth(S.book,cur);if(listN<its.length){listN=its.length;renderLst()}const el=document.getElementById('d-'+d);if(!el){toast('В этот день записей нет');return}
 const y=el.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st'))||0)-70;scrollTo({top:y,behavior:S.anim==='off'?'auto':'smooth'});el.classList.remove('hl');void el.offsetWidth;el.classList.add('hl')}
function renderList(){
 const its=inMonth(S.book,cur),I=inc(its),E=exp(its);
 $('#hero').innerHTML=`<div class="mn"><button type="button" data-m="-1" aria-label="Предыдущий месяц">${ic('cl')}</button><span class="pick" data-pick="1">${mName(cur)}</span><button type="button" data-m="1" aria-label="Следующий месяц">${ic('cr')}</button></div>
 <p class="lab2">Итог за месяц</p><p class="big" id="bigv" data-v="${lastBig}">${fmtS(lastBig)}</p><div class="io"><div><small>Доходы</small><b>${fmt(I)}</b></div><div><small>Расходы</small><b>${fmt(E)}</b></div></div>${spark(its)}`;
 countTo($('#bigv'),r2(I-E));lastBig=r2(I-E);if(typeof drawPayC==='function')try{drawPayC()}catch(e){}if(typeof drawWho==='function')try{drawWho()}catch(e){}
 $('#mini').innerHTML=`<span>${esc(mName(cur,{month:'long'}))}</span><b>${fmtS(r2(I-E))}</b><small>−${fmt0(E)}</small>`;
 const wb=PAYS.map(p=>walletBal(S.book,p)),pr=pendingRep(),pw=pendingWeek();
 const yd=cur===curYM()?yearDue().filter(r=>r.book===S.book):[];
 $('#wal').innerHTML=(yd.length?`<div class="ybar gl">${ic('cal')}<span><b>${yd.length>1?'Годовые платежи в этом месяце':'Годовой платёж в этом месяце'}</b>${yd.map(r=>`<small>${r.day} ${MONG[r.month-1]} — ${esc(r.name)}, ${fmt(r.amt)} · спишется</small>`).join('')}</span></div>`:'')+(pw?`<button type="button" class="banner gl" data-week="${pw}">${ic('cal')}<span><b>Итоги недели ждут</b><small>${esc(weekText(pw)||'Нажмите, чтобы посмотреть')}</small></span></button>`:'')+(pr?`<button type="button" class="banner gl" data-rep="${pr}">${ic('chart')}<span><b>Итоги: ${esc(mName(pr,{month:'long'}))} ждут</b><small>Нажмите, чтобы посмотреть и отметить</small></span></button>`:'')+(wb.some(v=>v!==null)?`<div class="wal">${PAYS.map((p,k)=>{const sv=S.book==='p'?potBal(null,k?'card':'env'):0;return `<button type="button" class="gl" data-w="${p}">${ic(k?'card':'cash')}<span><small>${p}</small><b class="wb">${wb[k]===null?'не задано':fmt(wb[k])}</b>${sv>0?`<em class="wsv">${k?'из них отложено':'отложено отдельно'} ${fmt0(sv)}</em>`:''}</span></button>`}).join('')}</div>`:`<button type="button" class="setw gl" data-w="setup">${ic('wallet')} Настроить кошельки для сверки</button>`)+goalStrip();
 $('#qc').innerHTML=qCat?`${icBox(catObj(S.book,qcT,qCat),'ic sm')}<span>${esc(qCat)}</span>`:`${ic('grid')}<span>Все категории</span>`;
 renderLst();
}
let listN=60,lmIO=null,lastCur='';
{let on=false;const upd=()=>{const h=$('#hero'),mb=$('#mini');if(!h||!mb)return;const show=view==='list'&&h.getBoundingClientRect().bottom<($('#mini').offsetHeight+10);if(show!==on){on=show;mb.classList.toggle('on',show)}};addEventListener('scroll',upd,{passive:true});
 document.addEventListener('click',e=>{if(e.target.closest('#mini'))scrollTo({top:0,behavior:'smooth'})})}
function renderLst(){let stag=false;if(lastCur!==cur+S.book){lastCur=cur+S.book;listN=60;stag=true}
 const done=()=>{const lm=$('#lmore');if(!lm)return;lmIO&&lmIO.disconnect();lmIO=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting)){lmIO.disconnect();listN+=60;renderLst()}},{rootMargin:'600px'});lmIO.observe(lm)};setTimeout(done,0);
 const el=$('#lst');
 if(q||qCat){const t=q.toLowerCase();const res=sortD(items(S.book).filter(i=>(!qCat||i.cat===qCat)&&(!t||(i.note||'').toLowerCase().includes(t)||i.cat.toLowerCase().includes(t))));
  el.innerHTML=`<div class="sres gl"><span>Найдено: ${res.length}</span><span>${exp(res)?'−'+fmt(exp(res)):''} ${inc(res)?'+'+fmt(inc(res)):''}</span></div>`+(res.length?dayGroups(res.slice(0,qLimit))+(res.length>qLimit?`<button type="button" class="more gl" data-more="1">Показать ещё</button>`:''):'<p class="empty gl">Ничего не найдено</p>');return}
 const its=sortD(inMonth(S.book,cur)),cut=its.slice(0,listN);el.classList.toggle('stag',stag&&animOn());
 el.innerHTML=(S.items.some(i=>i.sample)?'<p class="note">Это пример данных. Удалить его можно в настройках, в разделе «Данные».</p>':'')+(its.length?dayGroups(cut)+(its.length>listN?'<div id="lmore" class="lmore"></div>':''):'<p class="empty gl">В этом месяце записей нет.<br>Нажмите «+», чтобы добавить.</p>');
}
$('#v-list').addEventListener('click',e=>{
 const sdy=e.target.closest('[data-day]');if(sdy){vib(8);goDay(sdy.dataset.day);return}
 const m=e.target.closest('[data-m]');if(m){cur=addM(cur,+m.dataset.m);renderList();return}
 if(e.target.closest('[data-pick]'))return openMonthPick();
 const rp=e.target.closest('[data-rep]');if(rp)return openReport(rp.dataset.rep);
 const wk=e.target.closest('[data-week]');if(wk)return openWeek(wk.dataset.week);
 const sd=e.target.closest('[data-del]');if(sd){delAnim(sd);return}
 const se=e.target.closest('[data-ed]');if(se){closeSwipes();openEntry(S.items.find(i=>i.id===se.dataset.ed));return}
 const it=e.target.closest('.it');if(it&&lpFired){lpFired=false;return}
 const open=$('#lst .sw-li.open,#lst .sw-li.acts');if(open){closeSwipes();return}
 if(it){return openEntry(S.items.find(i=>i.id===it.dataset.id))}
 const gs=e.target.closest('[data-goal]');if(gs)return openGoal(gs.dataset.goal);
 const w=e.target.closest('[data-w]');if(w)return w.dataset.w==='setup'?openWallets():openRecon(w.dataset.w);
 if(e.target.closest('[data-more]')){qLimit+=150;renderLst()}
});
{const H=$('#hero');let x0=null,y0=0,dx=0,hz=false;
 H.addEventListener('touchstart',e=>{if(e.target.closest('button'))return;x0=e.touches[0].clientX;y0=e.touches[0].clientY;dx=0;hz=false},{passive:true});
 H.addEventListener('touchmove',e=>{if(x0==null)return;dx=e.touches[0].clientX-x0;const dy=e.touches[0].clientY-y0;if(!hz){if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy))hz=true;else if(Math.abs(dy)>12){x0=null;return}else return}e.preventDefault();H.style.transition='none';H.style.transform=`translateX(${dx*.6}px)`;H.style.opacity=String(1-Math.min(.5,Math.abs(dx)/400))},{passive:false});
 H.addEventListener('touchend',()=>{if(x0==null)return;x0=null;H.style.transition='';if(hz&&Math.abs(dx)>60){const k=dx<0?1:-1;cur=addM(cur,k);renderList();H.style.transition='none';H.style.transform=`translateX(${k*60}px)`;H.style.opacity='0';void H.offsetWidth;H.style.transition='';H.style.transform='';H.style.opacity='';vib(8)}else{H.style.transform='';H.style.opacity=''}});}
$('#q').addEventListener('input',e=>{q=e.target.value.trim();qLimit=150;renderLst()});
let qcT='exp';$('#qc').addEventListener('click',()=>catPick({book:S.book,both:true,allowAll:true,value:qCat,title:'Показать категорию',onPick:(v,t)=>{qCat=v;if(t)qcT=t;qLimit=150;renderList()}}));

/* ---------- удержание и свайп по записи ---------- */
let lpFired=false;
let flashId='';
function closeSwipes(except){$$('#lst .sw-li.open,#lst .sw-li.acts,#lst .sw-li.lid').forEach(li=>{if(li!==except){li.classList.remove('open','acts','reveal','lid');li.querySelector('.it').style.transform=''}})}
function delAnim(btn){const li=btn.closest('li'),id=btn.dataset.del;if(S.anim==='off'||!li){delItem(id);return}li.style.height=li.offsetHeight+'px';void li.offsetWidth;li.classList.add('gone');vib(20);setTimeout(()=>delItem(id),280)}
function delItem(id){const it=S.items.find(i=>i.id===id);if(!it)return;
 if(foreign(it)&&(it.type==='pot'||isMir(it)))return toast(L2('Это накопления партнёра, изменить их может только он','Це заощадження партнера, змінити їх може лише він'),null,4000);
 if(isMir(it)){const m=S.mov.find(x=>'S'+x.id===id);if(m){if(movLocked(m))return;delMov(m.id);save();render();vib(20);return toast('Взнос удалён',()=>{addMov(m);save();render()})}}const k=S.items.indexOf(it);S.items.splice(k,1);enqueue('delete',it);if(it.type==='pot'){const g=S.goals.find(x=>x.id===it.sav);if(g)g.done=false}save();render();remind();vib(20);
 toast('Запись удалена',()=>{S.items.splice(k,0,it);enqueue('upsert',it);save();render()})}
function dupItem(id){const it=S.items.find(i=>i.id===id);if(!it)return;const rec={...it,id:'A'+Date.now().toString(36),ts:Date.now(),date:today()};delete rec.photo;delete rec.photoUrl;delete rec.sample;
 S.items.push(rec);enqueue('upsert',rec);save();cur=curYM();render();remind();if(!limitWarn(rec)){toast('Повторено на сегодня');play(rec.type==='inc'?S.snd.inc:'tap');vib(12)}}
function itemMenu(id){const it=S.items.find(i=>i.id===id);if(!it)return;const c=catObj(it.book,it.type,it.cat);
 openSheet(`<div class="row" style="margin:4px 0 14px">${icBox(c)}<div class="b"><div class="bl"><b style="white-space:normal">${esc(it.cat)}</b><b class="am ${it.type}">${it.type==='inc'?'+':'−'}${fmt(it.amt)}</b></div><div class="sub">${esc(dayName(it.date))}${it.note?' · '+esc(it.note):''}</div></div></div>
 <div class="lst"><button type="button" class="li" data-a="ed">${ic('edit')}<span class="tx"><b>Редактировать</b></span></button><button type="button" class="li" data-a="dup">${ic('copy')}<span class="tx"><b>Повторить на сегодня</b><small>та же сумма и категория, сегодняшняя дата</small></span></button><button type="button" class="li" data-a="del" style="color:var(--neg)">${ic('trash')}<span class="tx"><b>Удалить</b></span></button></div>`,{click(a){
  if(a==='ed')openEntry(it);else if(a==='dup'){closeSheet();dupItem(id)}else if(a==='del'){closeSheet();delItem(id)}}},c.c)}
{const L=$('#v-list');let st=null;
 L.addEventListener('touchstart',e=>{const it=e.target.closest('.it');if(!it){closeSwipes();return}const li=it.parentElement,t=e.touches[0];
  st={it,li,x:t.clientX,y:t.clientY,dx:0,dir:'',base:li.classList.contains('acts')?-156:li.classList.contains('open')?-88:0,tm:setTimeout(()=>{if(st&&!st.dir){lpFired=true;setTimeout(()=>lpFired=false,700);vib(25);closeSwipes(li);li.classList.remove('open');li.classList.add('acts','reveal');it.style.transform='translateX(-156px)';st=null}},460)}},{passive:true});
 L.addEventListener('touchmove',e=>{if(!st)return;const t=e.touches[0],dx=t.clientX-st.x,dy=t.clientY-st.y;
  if(!st.dir){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;clearTimeout(st.tm);st.dir=Math.abs(dx)>Math.abs(dy)?'h':'v';if(st.dir==='h')closeSwipes(st.li)}
  if(st.dir!=='h')return;e.preventDefault();st.dx=dx;if(st.base&&!st.wasActs){st.wasActs=1;st.li.classList.remove('acts','reveal');st.base=0}
  const W=st.li.offsetWidth,x=st.base+dx,far=Math.abs(x)>W*.35;st.li.classList.add('swiping');st.li.dataset.side=x<0?'r':'l';st.li.classList.toggle('far',far);
  if(far!==!!st.far){st.far=far;if(far)vib(10)}st.it.style.transition='none';st.it.style.transform=`translate3d(${x}px,0,0)`},{passive:false});
 const end=()=>{if(lpFired&&Date.now()<sheetGuard)sheetGuard=Date.now()+400;if(!st)return;clearTimeout(st.tm);
  if(st.dir==='h'){const li=st.li,it=st.it,W=li.offsetWidth,x=st.base+st.dx;it.style.transition='';
   if(Math.abs(x)>W*.35){const id=it.dataset.id;it.style.transform=`translate3d(${x<0?-W*1.15:W*1.15}px,0,0)`;li.style.height=li.offsetHeight+'px';
    setTimeout(()=>{if(S.anim==='off')return delItem(id);void li.offsetWidth;li.classList.add('gone');setTimeout(()=>delItem(id),260)},S.anim==='off'?0:180);vib(20)}
   else{it.style.transform='';li.classList.remove('far');setTimeout(()=>li.classList.remove('swiping'),220)}
   lpFired=true;setTimeout(()=>lpFired=false,350)}st=null};
 L.addEventListener('touchend',end);L.addEventListener('touchcancel',end);
 L.addEventListener('contextmenu',e=>{if(e.target.closest('.it'))e.preventDefault()});}
document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});

/* ---------- окно записи ---------- */
let F=null;
const evalEx=ex=>String(ex||'').split('+').map(parseAmt).filter(v=>!isNaN(v)).reduce((t,v)=>t+v,0);
const KEYS=['1','2','3','bk','4','5','6','+','7','8','9','hide',',','0','00','ok'];
function openEntry(item,preset){
 if(item&&(item.type==='pot'||isMir(item))&&foreign(item))return toast(L2('Это накопления партнёра, изменить их может только он','Це заощадження партнера, змінити їх може лише він'),null,4000);
 if(item&&item.type==='pot'){toast(L2('Покупка из копилки. Чтобы изменить, удалите её и запишите заново в самой цели','Покупка зі скарбнички. Щоб змінити, видаліть її та запишіть заново в самій цілі'),null,5000);return openGoal(item.sav)}
 if(item&&isMir(item)){const m=S.mov.find(x=>'S'+x.id===item.id);return m?movEdit(m.id):openGoal(item.goal)}
 F=item?{...item,ex:String(item.orig?item.orig.amt:item.amt).replace('.',','),pay:item.sav==='nz'?'НЗ':item.pay,cur:item.orig?item.orig.cur:MAIN,rateManual:item.orig?item.orig.x:null}:{type:'exp',ex:'',cat:'',pay:PAYS.includes(S.ui.lastPay)?S.ui.lastPay:'Карта',date:today(),note:'',photo:null,book:S.book,cur:S.ui.lastCur&&CUR[S.ui.lastCur]?S.ui.lastCur:MAIN,...preset};
 const c=catObj(F.book,F.type,F.cat);
 openSheet(`<div class="wm" id="wm">${F.cat?ic(c.i):''}</div>
 <div class="seg" id="ft"><button type="button" data-a="t" data-t="exp">Расход</button><button type="button" data-a="t" data-t="inc">Доход</button>${!F.id&&F.book==='p'&&S.goals.some(g=>!g.done)?`<button type="button" data-a="t" data-t="sav">Отложить</button>`:''}</div>
 <button type="button" class="amtd" id="fa" data-a="amt"><span>Сумма · ${BOOK[F.book]}</span><b id="fav"></b><small id="fax"></small></button><div class="currow" id="fcr"></div><p class="err" id="fe"></p>
 <div class="chips payrow" id="fp"></div>
 <p class="lab">Категория</p><div class="cg" id="fc"></div>
 <div id="fx"></div>
 <label class="f">Дата</label><div id="fdw">${dateBtn('date',F.date)}</div>
 <label class="f">Комментарий<input class="fld" id="fn" placeholder="Например, магазин или клиент" value="${esc(F.note)}" enterkeyhint="done" autocomplete="off"></label><div class="hints" id="fnh"></div>
 <div class="ph"><label class="btn ghost">${ic('cam')} Фото чека<input type="file" accept="image/*" id="ff" hidden></label><span id="fi"></span></div>
 <div class="act">${item?'<button type="button" class="btn red" data-a="del">Удалить</button>':''}<button type="button" class="btn" data-a="save">Сохранить</button></div>
 <div class="np" id="np" hidden>${KEYS.map(k=>`<button type="button" data-a="k" data-k="${k}" class="${k==='+'?'op':k==='ok'?'ok':''}" aria-label="${({bk:'Стереть',hide:'Скрыть клавиатуру',ok:'Сохранить'})[k]||k}">${k==='bk'?ic('cl'):k==='hide'?ic('down'):k==='ok'?ic('check'):k}</button>`).join('')}</div>`,{click:entryClick,change:entryChange,input:entryInput},c.c);
 if(F._np){delete F._np;$('#np').hidden=false;const sh=$('#sheet .sh');requestAnimationFrame(()=>{sh.scrollTop=0})}drawEntry(false);drawAmt();$('#add').classList.add('rot');if(F.cur!==MAIN&&!F.rateManual)fetchRates(F.date||today()).then(()=>drawAmt());
}
function curRate(){if(F.cur===MAIN)return {x:1};if(F.rateManual)return {x:F.rateManual,manual:true};return rateOf(F.cur,F.date||today())}
function drawCur(){const e=$('#fcr');if(!e)return;const c=CUR[F.cur];const rt=F.cur===MAIN?null:curRate();
 e.innerHTML=`<button type="button" class="curb" data-a="cur">${c.s} ${F.cur} ${ic('down')}</button>${F.cur===MAIN?'':`<button type="button" class="rtb" data-a="rate">${rt?`1 ${CS} = ${String(rt.x).replace('.',',')} ${c.s}${rt.approx?' · '+L2('курс примерный','курс приблизний'):''}${rt.manual?' · '+L2('свой курс','свій курс'):''}`:L2('курс загружается…','курс завантажується…')} · <u>${L2('изменить','змінити')}</u></button>`}`}
function drawAmt(){const fa=$('#fa');if(!fa||!F)return;drawCur();const v=evalEx(F.ex),b=$('#fav'),multi=F.ex.includes('+'),cs=CUR[F.cur||MAIN].s,fx=F.cur&&F.cur!==MAIN;b.textContent=F.ex?(multi?fmtC(v,F.cur||MAIN):F.ex+' '+cs):fmtC(0,F.cur||MAIN);b.classList.toggle('ph',!F.ex);
 if(fx&&F.ex&&!multi){const rt=curRate();$('#fax').textContent=rt?'≈ '+fmt(v/rt.x):'';fa.classList.toggle('on',!$('#np').hidden);return}
 $('#fax').textContent=multi?F.ex.replace(/\+/g,' + ')+' =':(!F.ex&&$('#np').hidden?(F.cat?'нажмите, чтобы ввести сумму':'выберите категорию или нажмите сюда'):'');fa.classList.toggle('on',!$('#np').hidden)}
function key(k){let ex=F.ex;const last=ex.split('+').pop();
 if(k==='bk')ex=ex.slice(0,-1);
 else if(k==='+'){if(last&&!last.endsWith(','))ex+='+';else return}
 else if(k===','){if(last.includes(','))return;ex+=(last?'':'0')+','}
 else{if(k==='00'&&!last)return;if(last.includes(',')&&last.split(',')[1].length+k.length>2)return;if(last==='0')ex=ex.slice(0,-1);if(last.replace(',','').length>=9&&!last.includes(','))return;ex+=k}
 F.ex=ex;drawAmt();$('#fe').textContent='';const fv=$('#fav');if(fv&&animOn()){fv.classList.remove('bump');void fv.offsetWidth;fv.classList.add('bump')}}
function drawEntry(anim){
 $$('#ft button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===F.type));
 const list=cats(F.book,F.type).filter(c=>!c.h||c.n===F.cat);
 if(F.cat&&!list.some(c=>c.n===F.cat))F.cat='';
 const fcKey=F.book+F.type+list.map(c=>c.n).join('|');const fc=$('#fc');if(fc.dataset.k!==fcKey){fc.dataset.k=fcKey;const ym=(F.date||today()).slice(0,7),mi=F.type==='exp'&&S.ui.ring!==false?inMonth(F.book,ym):null;fc.classList.toggle('wave',animOn()&&!fc.dataset.w);fc.dataset.w=1;
  fc.innerHTML=list.map((c,k)=>{const L=mi&&S.limits[F.book+'|'+c.n];let rg='';if(L){const sp=exp(mi.filter(i=>i.cat===c.n&&i.id!==F.id)),pc=Math.min(100,sp/L*100);rg=` lim" style="--lp:${pc.toFixed(0)};--lc:${pc>=100?'#e5584f':pc>=80?'#e5b53a':'#5fd39c'};--k:${k}`}else rg=`" style="--k:${k}`;
   return `<button type="button" data-a="c" data-c="${esc(c.n)}" data-i="${c.i}" aria-pressed="${c.n===F.cat}" class="${rg}">${icBox(c)}<span class="cn${c.n.length>26?' long':''}">${esc(c.n)}</span></button>`}).join('')}else fc.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===F.cat));
 const nzOk=F.book==='p'&&F.type==='exp'&&(potBal('nz')>0||F.sav==='nz');if(!nzOk&&F.pay==='НЗ')F.pay=PAYS.includes(S.ui.lastPay)?S.ui.lastPay:'Карта';
 $('#fp').innerHTML=PAYS.map((p,k)=>`<button type="button" data-a="p" data-p="${p}" aria-pressed="${p===F.pay}">${ic(k?'card':'cash')}${p}</button>`).join('')+(nzOk?`<button type="button" data-a="p" data-p="НЗ" aria-pressed="${F.pay==='НЗ'}">${ic('piggy')}НЗ</button>`:'')+(F.pay==='НЗ'?`<small class="nzh">в НЗ: ${nzAvailTxt()}</small>`:'');
 const lastOdo=(()=>{const f=S.items.filter(i=>i.odo&&i.id!==F.id).sort((a,b)=>b.odo-a.odo)[0];return f?f.odo:0})();
 $('#fx').innerHTML=(F.book==='p'&&F.type==='exp'&&isFuel(F.cat)?`<div class="fuel"><label class="f">Литры<input class="fld" id="flit" inputmode="decimal" placeholder="42,5" value="${F.lit?String(F.lit).replace('.',','):''}"></label><label class="f">Пробег, км<input class="fld" id="fodo" inputmode="numeric" placeholder="${lastOdo?'больше '+lastOdo:'187 430'}" value="${F.odo||''}"></label></div><div class="tg"><span>Полный бак<br><small class="sub">для расчёта расхода</small></span>${sw('full',F.full!==false)}</div>`:'')+(!F.id&&F.book==='p'&&S.trip&&S.trip.on?`<div class="tg"><span>${ic('plane')} Трата в поездке</span>${sw('intrip',F.inTrip!==false)}</div>`:'')+(F.book==='b'?(F.type==='exp'?`<div class="tg"><span>Чек сохранён</span>${sw('rcpt',F.rcpt)}</div>`:`<label class="f">Номер счёта<input class="fld" id="finv" value="${esc(F.inv||'')}" placeholder="2027-001"></label><div class="tg"><span>Оплачено</span>${sw('paid',F.paid!==false)}</div>`):'');
 const src=F.photo||F.thumb||'';$('#fi').innerHTML=(src?`<img class="zoom" data-a="zoom" src="${src}" alt="Фото чека"> `:'')+(F.photoUrl?`<a class="btn ghost" href="${esc(F.photoUrl)}" target="_blank" rel="noopener">${ic('cloud')} Оригинал на Диске</a> `:F.pfile?'<span class="sub">отправится на Google Диск</span> ':'')+(src||F.photoUrl?'<button type="button" class="btn ghost" data-a="nophoto">Убрать</button>':'');
 const c=catObj(F.book,F.type,F.cat),wm=$('#wm');wm.innerHTML=F.cat?ic(c.i):'';$('#sheet .sh').style.setProperty('--tint',F.cat?c.c:'#50B892');
 if(anim){wm.classList.remove('pop');void wm.offsetWidth;wm.classList.add('pop')}
}
function shrink(file,max=1000,q=.6){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),img=new Image();img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',q))};img.onerror=rej;img.src=u})}
function noteHints(q){q=q.trim().toLowerCase();if(q.length<1)return [];const f={};for(const i of S.items){if(i.book!==F.book||!i.note||i.sample||isMir(i)||i.type==='pot')continue;const n=i.note.replace(/\s*\((регулярный|годовой)\)$/,'').trim();if(!n||/^Из таблицы|из НЗ|из копилки/.test(n))continue;const l=n.toLowerCase();if(l===q)continue;if(l.startsWith(q)||l.includes(' '+q))f[n]=(f[n]||0)+(l.startsWith(q)?3:1)}
 return Object.entries(f).sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0])}
function entryInput(e){if(e.target.id==='flit'){F.lit=numIn(e.target.value);return}if(e.target.id==='fodo'){F.odo=numIn(e.target.value);return}if(e.target.id!=='fn')return;const h=noteHints(e.target.value);$('#fnh').innerHTML=h.map(n=>`<button type="button" data-a="hint" data-v="${esc(n)}">${esc(n)}</button>`).join('')}
async function entryChange(e){if(e.target.id==='ff'&&e.target.files[0]){try{F.photo=await shrink(e.target.files[0]);F.thumb=await shrink(e.target.files[0],220,.6);delete F.photoUrl;delete F.pfile;drawEntry()}catch(err){toast('Не удалось прочитать фото')}}}
function entryClick(a,b){
 if(a==='k'){const k=b.dataset.k;if(k==='hide'){$('#np').hidden=true;drawAmt()}else if(k==='ok')entryClick('save');else key(k)}
 else if(a==='amt'){if(document.activeElement)document.activeElement.blur();$('#np').hidden=false;drawAmt();$('#fa').scrollIntoView({block:'nearest'})}
 else if(a==='t'){if(b.dataset.t==='sav'){const v=evalEx(F.ex||'')||0,d=F.date;closeSheet();setTimeout(()=>openQuickSave(v,d),60);return}F.type=b.dataset.t;drawEntry(true)}
 else if(a==='c'){F.cat=b.dataset.c;$('#fe').textContent='';drawEntry(true);{const npx=$('#np');if(npx&&npx.hidden){npx.hidden=false;drawAmt()}$('#sheet .sh').scrollTo({top:0,behavior:S.anim==='off'?'auto':'smooth'})}{$$('#fc .pop').forEach(x=>x.classList.remove('pop'));const pb=$('#fc button[aria-pressed=true]');if(pb){void pb.offsetWidth;pb.classList.add('pop')}}if(!F.id&&$('#np').hidden){$('#np').hidden=false;drawAmt();$('#sheet .sh').scrollTo({top:0,behavior:S.anim==='off'?'auto':'smooth'})}}
 else if(a==='p'){F.pay=b.dataset.p;drawEntry()}
 else if(a==='date')calPick({value:F.date,onPick:d=>{F.date=d;$('#fdw').innerHTML=dateBtn('date',d);if(F.cur!==MAIN&&!F.rateManual)fetchRates(d).then(()=>drawAmt())}})
 else if(a==='intrip'){F.inTrip=F.inTrip===false;b.setAttribute('aria-checked',F.inTrip!==false)}
 else if(a==='full'){F.full=F.full===false;b.setAttribute('aria-checked',F.full!==false)}
 else if(a==='rcpt'||a==='paid'){const v=b.getAttribute('aria-checked')!=='true';b.setAttribute('aria-checked',v);F[a]=v}
 else if(a==='nophoto'){if(F.pfile)fsDel(F.pfile);F.photo=null;delete F.thumb;delete F.pfile;delete F.photoUrl;drawEntry()}
 else if(a==='cur'){listPick({title:L2('Валюта','Валюта'),value:F.cur,items:Object.keys(CUR).map(k=>({v:k,l:`${CUR[k].s}  ${CUR[k].n[UKR?1:0]}`})),onPick:v=>{F.cur=v;F.rateManual=null;if(v!==MAIN)fetchRates(F.date||today()).then(()=>drawAmt());drawAmt()}})}
 else if(a==='rate'){const rt=curRate();const v=prompt(L2(`Сколько ${CUR[F.cur].s} за 1 ${CS}?`,`Скільки ${CUR[F.cur].s} за 1 ${CS}?`),rt?String(rt.x).replace('.',','):'');if(v!=null){const x=parseAmt(v);if(x>0){F.rateManual=r4(x)}else if(v.trim()===''){F.rateManual=null}drawAmt()}}
 else if(a==='hint'){$('#fn').value=b.dataset.v;F.note=b.dataset.v;$('#fnh').innerHTML='';vib(8)}
 else if(a==='zoom'){if(F.photo){$('#pv img').src=F.photo;$('#pv').hidden=false}else if(F.pfile&&F.pfile.startsWith('idb:')){idb('get',F.pfile.slice(4)).then(u=>{$('#pv img').src=u||F.thumb;$('#pv').hidden=false})}else if(F.pfile&&FS){FS.getUri({path:F.pfile,directory:DIR}).then(u=>{$('#pv img').src=window.Capacitor.convertFileSrc(u.uri);$('#pv').hidden=false}).catch(()=>{})}else if(F.photoUrl)window.open(F.photoUrl,'_blank');else{$('#pv img').src=F.thumb;$('#pv').hidden=false}}
 else if(a==='del'){const it=S.items.find(i=>i.id===F.id),k=S.items.indexOf(it);S.items.splice(k,1);enqueue('delete',it);save();closeSheet();render();remind();toast('Запись удалена',()=>{S.items.splice(k,0,it);enqueue('upsert',it);save();render()})}
 else if(a==='save'){
  const v=evalEx(F.ex);if(!(v>0)){$('#fe').textContent='Введите сумму больше нуля';$('#np').hidden=false;drawAmt();$('#sheet .sh').scrollTop=0;return}
  if(!F.cat){$('#fe').textContent='Выберите категорию';$('#np').hidden=true;drawAmt();$('#fc').scrollIntoView({block:'center',behavior:'smooth'});return}
  if(F.pay!=='НЗ')S.ui.lastPay=F.pay;
  let amtMain=r2(v),orig=null;if(F.cur&&F.cur!==MAIN){const rt=curRate();if(!rt){$('#fe').textContent=L2('Нет курса: подключитесь к интернету или введите курс вручную («изменить»)','Немає курсу: підключіться до інтернету або введіть курс вручну («змінити»)');return}amtMain=r2(v/rt.x);orig={amt:r2(v),cur:F.cur,x:rt.x};if(rt.approx)orig.approx=1}
  S.ui.lastCur=F.cur;
  const rec={...F,amt:amtMain,date:F.date||today(),note:$('#fn').value.trim()};delete rec.ex;delete rec.sav;delete rec.savEnv;delete rec.cur;delete rec.rateManual;delete rec.orig;if(orig)rec.orig=orig;
  if(F.pay==='НЗ'){const own=F.id&&F.sav==='nz'?S.items.find(i=>i.id===F.id):null,env=potBal('nz','env')+(own&&own.savEnv?own.amt:0),card=potBal('nz','card')+(own&&!own.savEnv?own.amt:0);
   if(rec.amt>env+card+0.005){$('#fe').textContent=`В НЗ только ${fmt(env+card)}`;return}
   rec.sav='nz';if(env>=rec.amt-0.005){rec.savEnv=true;rec.pay='Наличные'}else rec.pay='Карта';}
  if(F.ex.includes('+')&&!rec.note)rec.note=F.ex.replace(/\+/g,' + ');
  if($('#finv'))rec.inv=$('#finv').value.trim();
  if($('#flit')){const L=numIn($('#flit').value),O=numIn($('#fodo').value);if(L>0)rec.lit=r2(L);else delete rec.lit;if(O>0)rec.odo=Math.round(O);else delete rec.odo;if(L>0||O>0)rec.full=F.full!==false;else delete rec.full}else{delete rec.lit;delete rec.odo;delete rec.full}
  if(rec.book==='b'&&rec.type==='inc'&&rec.paid===undefined)rec.paid=true;
  if(F.id){S.items[S.items.findIndex(i=>i.id===F.id)]=rec}else{rec.id=newId();rec.ts=Date.now();if(rec._w){S.pay.wait=S.pay.wait.filter(w=>w.id!==rec._w);setTimeout(payBadge,50)}delete rec._w;if(S.trip&&S.trip.on&&F.inTrip!==false&&rec.book==='p')rec.trip=S.trip.id;S.items.push(rec)}flashId=rec.id;setTimeout(()=>{flashId=''},2500);
  delete rec.sample;if(S.shared&&!rec.by)rec.by=S.me||'';if(S.shared)rec.shared=1;if(rec.auto){delete rec.auto;if(typeof payRemember==='function')payRemember(rec);setTimeout(()=>typeof payBadge==='function'&&payBadge(),50)}
  if(!NATIVE&&rec.photo){const ph=rec.photo,id=rec.id;idb('put',id,ph).then(()=>{const it=S.items.find(i=>i.id===id);if(it&&it.photo){it.pfile='idb:'+id;delete it.photo;save()}})}
  if(NATIVE&&FS&&rec.photo){const ph=rec.photo,id=rec.id;FS.writeFile({path:'photos/'+id+'.jpg',directory:DIR,data:ph.split(',')[1],recursive:true}).then(()=>{const it=S.items.find(i=>i.id===id);if(it&&it.photo){it.pfile='photos/'+id+'.jpg';delete it.photo;save()}}).catch(e=>logErr('Фото: '+e.message))}
  enqueue('upsert',rec);
  if(save()){cur=rec.date.slice(0,7);closeSheet();render();remind();if(rec.type==='inc'&&!F.id)coinBurst();doneTick();if(!limitWarn(rec)){toast(rec.type==='inc'?'Доход записан':rec.sav?'Записано, списано из НЗ':'Сохранено');play(rec.type==='inc'?S.snd.inc:'tap');vib(rec.type==='inc'?[20,60,20]:12)}}
 }
}
function limitWarn(r){if(r.type!=='exp')return false;const L=S.limits[r.book+'|'+r.cat];if(!L)return false;const ym=r.date.slice(0,7),s2=exp(inMonth(r.book,ym).filter(i=>i.cat===r.cat)),p=s2/L,k=r.book+'|'+r.cat+'|'+ym,lvl=p>=1?2:p>=.8?1:0;
 if(!lvl)return false;const first=(S.limHit[k]||0)<lvl;if(first){S.limHit[k]=lvl;save()}
 if(lvl===2)toast(`Лимит «${r.cat}» превышен на ${fmt0(s2-L)} (${fmt0(s2)} из ${fmt0(L)})`,null,6000,'red');else toast(`«${r.cat}»: уже ${Math.round(p*100)}% лимита (${fmt0(s2)} из ${fmt0(L)})`,null,5000,'ylw');
 if(first){play(lvl===2?'alarm':'warn');vib(lvl===2?[90,120,90]:60)}else{play('tap');vib(12)}
 return true}
{const V=$('#v-list'),PT=$('#ptr');let y0=null,d=0;
 V.addEventListener('touchstart',e=>{if(window.scrollY>0||!$('#sheet').hidden){y0=null;return}y0=e.touches[0].clientY;d=0},{passive:true});
 V.addEventListener('touchmove',e=>{if(y0==null)return;d=e.touches[0].clientY-y0;if(d<=0||window.scrollY>0){PT.hidden=true;return}PT.hidden=false;const k=Math.min(1,d/90);PT.style.transform=`translateY(${Math.min(70,d*.6)}px) rotate(${d*3}deg)`;PT.style.opacity=k},{passive:true});
 V.addEventListener('touchend',async()=>{if(y0==null)return;y0=null;if(d<90){PT.hidden=true;return}PT.classList.add('spin');vib(10);
  if(!S.url){toast('Google Таблица не подключена')}else{await flush();toast(S.queue.length?syncMsg:'Всё отправлено в таблицу')}
  setTimeout(()=>{PT.classList.remove('spin');PT.hidden=true},400)});
 PT.innerHTML=ic('leaf')}
let fabLP=false,fabT=null;
$('#add').onclick=()=>{if(fabLP){fabLP=false;return}hideQA();openEntry()};
function recentCats(){const seen=new Set(),out=[];for(const i of sortD(items(S.book))){if(i.cat===CORR||i.sav)continue;const k=i.type+'|'+i.cat;if(seen.has(k))continue;seen.add(k);out.push([i.type,i.cat]);if(out.length>=3)break}return out}
function showQA(){const rc=recentCats();if(!rc.length)return;const q=$('#qa');q.innerHTML='<small>Быстрая запись</small>'+rc.map(([t,c])=>`<button type="button" data-t="${t}" data-c="${esc(c)}">${icBox(catObj(S.book,t,c),'ic sm')}<span>${esc(c)}</span>${t==='inc'?'<em>доход</em>':''}</button>`).join('');q.hidden=false;q.classList.remove('in');void q.offsetWidth;q.classList.add('in');vib(25)}
function hideQA(){$('#qa').hidden=true}
$('#add').addEventListener('touchstart',()=>{fabLP=false;clearTimeout(fabT);fabT=setTimeout(()=>{fabLP=true;showQA()},480)},{passive:true});
['touchend','touchcancel','touchmove'].forEach(ev=>$('#add').addEventListener(ev,()=>clearTimeout(fabT),{passive:true}));
$('#qa').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;hideQA();openEntry(null,{type:b.dataset.t,cat:b.dataset.c,_np:true})});
document.addEventListener('touchstart',e=>{if(!$('#qa').hidden&&!e.target.closest('#qa,#add'))hideQA()},{passive:true});
function doneTick(){if(!animOn())return;const d=document.createElement('div');d.className='dtick';d.innerHTML='<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg>';document.body.appendChild(d);setTimeout(()=>d.remove(),1000)}
function piggyDrop(){if(!animOn())return;const d=document.createElement('div');d.className='pdrop';d.innerHTML=`<span class="pc"></span>${ic('piggy')}`;document.body.appendChild(d);setTimeout(()=>d.remove(),1300)}
$('#book').onclick=e=>{const b=e.target.closest('button');if(b){S.book=b.dataset.b;qCat='';save();render()}};
$('.nav').onclick=e=>{const b=e.target.closest('button');if(b){view=b.dataset.v;render();scrollTo(0,0)}};

/* ---------- выбор месяца ---------- */
function openMonthPick(){let y=+cur.slice(0,4);const has=new Set(monthsWithData(S.book)),ys=[...new Set([...has].map(m=>+m.slice(0,4)).concat(new Date().getFullYear(),y))].sort();
 const draw=()=>openSheet(`<h2>Выберите месяц</h2><div class="tabs">${ys.map(v=>`<button type="button" data-a="y" data-v="${v}" aria-pressed="${v===y}">${v}</button>`).join('')}</div>
 <div class="mgrid">${[...Array(12)].map((_,k)=>{const m=`${y}-${pad(k+1)}`;return `<button type="button" data-a="m" data-v="${m}" aria-pressed="${m===cur}">${has.has(m)?'<i></i>':''}${esc(mName(m,{month:'short'}))}</button>`}).join('')}</div>
 <p class="sub" style="margin-top:8px">Точкой отмечены месяцы, в которых есть записи.</p><button type="button" class="btn ghost wide" data-a="now">Текущий месяц</button>`,{click(a,b){if(a==='y'){y=+b.dataset.v;draw()}else if(a==='m'||a==='now'){cur=a==='now'?curYM():b.dataset.v;anP.mode='month';closeSheet();render()}}});draw()}

/* ---------- итоги месяца ---------- */
function pendingRep(){const ym=addM(curYM(),-1);return S.items.some(i=>i.date.startsWith(ym))&&!S.reports[ym]?ym:''}
function repData(ym){const o={};for(const b of ['p','b']){const a=inMonth(b,ym),prev=fullMonthsBefore(b,ym,6);o[b]={I:inc(a),E:exp(a),n:a.length,avgE:prev.length?prev.reduce((t,m)=>t+exp(inMonth(b,m)),0)/prev.length:0,top:group(a.filter(i=>i.type==='exp'),'cat').slice(0,5),lim:Object.entries(S.limits).filter(([k])=>k.startsWith(b+'|')).map(([k,L])=>[k.slice(2),L,exp(a.filter(i=>i.cat===k.slice(2)))]).filter(x=>x[2]>x[1])}}return o}
function repHTML(ym){const d=repData(ym);return ['p','b'].filter(b=>d[b].n).map(b=>{const x=d[b];return `<section class="sec gl rep"><h2>${BOOK[b]}</h2><div class="kpis"><div><small>Доходы</small><b>${fmt0(x.I)}</b></div><div><small>Расходы</small><b>${fmt0(x.E)}</b></div><div><small>Итог</small><b>${fmt0(x.I-x.E)}</b></div></div>
 ${x.avgE?`<p class="h">Расходы ${x.E>x.avgE?'на '+Math.round((x.E/x.avgE-1)*100)+'% больше':'на '+Math.round((1-x.E/x.avgE)*100)+'% меньше'} обычного (в среднем ${fmt0(x.avgE)} в месяц).</p>`:''}
 ${x.top.length?`<h3>Больше всего потрачено</h3>${catRows(x.top,b,'exp')}`:''}${x.lim.length?`<h3>Превышенные лимиты</h3>${x.lim.map(([n,L,v])=>`<div class="bl"><span>${esc(n)}</span><b>${fmt0(v)} / ${fmt0(L)}</b></div>`).join('')}`:''}</section>`}).join('')||'<p class="empty gl">В этом месяце записей нет.</p>'}
function nzRepLine(ym){const x=nzStatus(ym);if(x.T<=0&&x.d<=0)return'';return `<section class="sec gl"><h2>Накопления</h2><p class="h" style="margin-top:0">${x.st==='ok'?'✓ Цель месяца выполнена':x.st==='part'?'Отложено частично':'В этом месяце в НЗ ничего не отложено'}: ${fmt0(x.d)} из ${fmt0(x.T)} (${S.savCfg.pct}% от личных доходов).</p></section>`}
function openReport(ym){const seen=S.reports[ym];
 openSheet(`<h2>Итоги: ${esc(mName(ym))}</h2>${seen?`<p class="seen">${ic('check')} Просмотрено ${esc(new Date(seen.seen).toLocaleDateString(LOC))}</p>`:''}${repHTML(ym)}${nzRepLine(ym)}
 <section class="sec gl"><h2>Сверьте кошельки</h2><p class="h" style="margin-top:0">Совпадают ли наличные и карта с приложением?</p><div class="wal">${PAYS.map((p,k)=>{const v=walletBal(S.book,p);return `<button type="button" class="gl" data-a="w" data-v="${p}">${ic(k?'card':'cash')}<span><small>${p} · ${BOOK[S.book]}</small><b>${v===null?'не задано':fmt(v)}</b></span></button>`}).join('')}</div></section>
 ${seen?'':`<button type="button" class="btn wide" data-a="ok">${ic('check')} Посмотрел</button>`}`,{click(a,b){
  if(a==='w')openRecon(b.dataset.v);
  else if(a==='ok'){const d=repData(ym);S.reports[ym]={seen:new Date().toISOString(),pI:r2(d.p.I),pE:r2(d.p.E),bI:r2(d.b.I),bE:r2(d.b.E)};S.queue.push({op:'report',ym,...S.reports[ym]});save();flush();closeSheet();render();toast('Отчёт сохранён в архив');play(S.snd.inc);vib([20,60,20])}}})}

/* ---------- кошельки ---------- */
function openWallets(){
 const b=S.book;
 openSheet(`<h2>Кошельки · ${BOOK[b]}</h2><p class="lab" style="margin-top:0">Введите, сколько денег у вас сейчас. Дальше приложение будет считать остаток само по записям с этим способом оплаты.</p>
 ${PAYS.map((p,k)=>{const w=S.wallets[b+'|'+p]||{};return `<div class="sec gl" style="margin-top:10px"><div class="tg" style="min-height:0"><b>${ic(k?'card':'cash')} ${p}</b></div><label class="f">Сумма сейчас, ${CS}<input class="fld" inputmode="decimal" id="wa${k}" value="${w.amt!=null?String(walletBal(b,p)).replace('.',','):''}" placeholder="0,00"></label></div>`}).join('')}
 <div class="act"><button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click(a){if(a!=='ok')return;PAYS.forEach((p,k)=>{const v=parseAmt($('#wa'+k).value);if(isNaN(v))delete S.wallets[b+'|'+p];else S.wallets[b+'|'+p]={amt:r2(v),date:today()}});
  // записи сегодняшнего дня уже включены в введённую сумму
  PAYS.forEach(p=>{const w=S.wallets[b+'|'+p];if(w){const t=S.items.filter(i=>i.book===b&&i.pay===p&&i.date===w.date);w.amt=r2(w.amt-(inc(t)-exp(t)))}});
  save();closeSheet();render();toast('Кошельки сохранены')}});
}
function openRecon(p){
 const b=S.book,bal=walletBal(b,p);if(bal===null)return openWallets();
 openSheet(`<h2>Сверка · ${p}</h2><p class="lab" style="margin-top:0">По приложению сейчас:</p><p class="big">${fmt(bal)}</p>
 <label class="f">Сколько по факту, ${CS}<input class="fld" id="ra" inputmode="decimal" placeholder="0,00"></label><p class="lab" id="rd"></p>
 <div class="act" style="flex-wrap:wrap"><button type="button" class="btn" data-a="corr">Записать разницу</button><button type="button" class="btn ghost" data-a="reset">Начать с этой суммы</button></div>
 <p class="sub" style="margin-top:12px">«Записать разницу» создаст запись «Корректировка», чтобы итог совпал. «Начать с этой суммы» просто примет фактический остаток за новую точку отсчёта.</p>
 <button type="button" class="btn ghost wide" data-a="set">Настроить кошельки</button>`,{
  input(e){if(e.target.id==='ra'){const v=parseAmt(e.target.value);$('#rd').textContent=isNaN(v)?'':Math.abs(v-bal)<.005?'Всё сходится':`Разница: ${fmtS(r2(v-bal))}`}},
  click(a){if(a==='set')return openWallets();const v=parseAmt($('#ra').value);if(isNaN(v)){$('#rd').textContent='Введите сумму';return}
   const d=r2(v-bal);
   if(a==='corr'&&Math.abs(d)>=.01){const rec={id:'A'+Date.now().toString(36),ts:Date.now(),book:b,type:d>0?'inc':'exp',amt:Math.abs(d),cat:CORR,pay:p,date:today(),note:'Сверка кошелька'};S.items.push(rec);enqueue('upsert',rec)}
   if(a==='reset'){S.wallets[b+'|'+p]={amt:v,date:today()};const t=S.items.filter(i=>i.book===b&&i.pay===p&&i.date===today());S.wallets[b+'|'+p].amt=r2(v-(inc(t)-exp(t)))}
   save();closeSheet();render();toast(Math.abs(d)<.01?'Всё сходится':'Готово, остаток обновлён')}});
}

/* ---------- аналитика ---------- */
function monthsWithData(b){const s=new Set(items(b).map(i=>i.date.slice(0,7)));return [...s].sort()}
/* курсы валют: S.rates[дата] = сколько единиц валюты за 1 евро */
async function fetchRates(date){S.rates=S.rates||{};if(S.rates[date]&&!S.rates[date]._approx)return S.rates[date];
 let R=null;try{const d=date.replace(/-/g,''),ctl=new AbortController();setTimeout(()=>ctl.abort(),8000);const j=await (await fetch(`https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?date=${d}&json`,{signal:ctl.signal})).json();const u={UAH:1};j.forEach(x=>{u[x.cc]=x.rate});if(u.EUR){R={EUR:1};for(const c in CUR)if(u[c])R[c]=r4(u.EUR/u[c])}}catch(e){}
 if(!R&&date===today()){try{const j=await (await fetch('https://open.er-api.com/v6/latest/EUR')).json();if(j&&j.rates){R={EUR:1};for(const c in CUR)if(j.rates[c])R[c]=j.rates[c]}}catch(e){}}
 if(R&&Object.keys(R).length===Object.keys(CUR).length){S.rates[date]=R;if(!S.rateLast||date>=S.rateLast)S.rateLast=date;const ks=Object.keys(S.rates).sort();while(ks.length>120)delete S.rates[ks.shift()];save();return R}return null}
const r4=v=>Math.round(v*10000)/10000;
function rateOf(cur,date){const R=(S.rates||{})[date],L=(S.rates||{})[S.rateLast];const X=R||L;if(!X||!X[cur]||!X[MAIN])return null;return {x:r4(X[cur]/X[MAIN]),approx:!R}}
const fmtO=o=>o?fmtC(o.amt,o.cur):'';
const statFrom=()=>S.statFrom||'2027-01';
const sfTxt=()=>{const [y,m]=statFrom().split('-');return MONG[+m-1]+' '+y};
const plur=(n,a,b,c)=>{const t=n%10,h=n%100;return t===1&&h!==11?a:t>=2&&t<=4&&(h<12||h>14)?b:c};
function fullMonthsBefore(b,ym,n){const ms=monthsWithData(b).filter(m=>m<ym&&m>=statFrom());return n?ms.slice(-n):ms}
function avgBy(b,months,type){const m={};const set=new Set(months);for(const i of S.items)if(i.book===b&&i.type===type&&!i.trip&&i.cat!==CORR&&set.has(i.date.slice(0,7)))m[i.cat]=(m[i.cat]||0)+i.amt;for(const k in m)m[k]/=Math.max(1,months.length);return m}
const group=(a,key)=>{const m={};a.forEach(i=>m[i[key]||'не указано']=(m[i[key]||'не указано']||0)+i.amt);return Object.entries(m).sort((x,y)=>y[1]-x[1])};
function donut(parts,total){const R=60,cx=75,cy=75,P=t=>{const a=(t-.25)*2*Math.PI;return[(cx+R*Math.cos(a)).toFixed(2),(cy+R*Math.sin(a)).toFixed(2)]};
 const arc=(t0,t1)=>{if(t1-t0>=.999){const[a,b]=P(0),[c,d]=P(.5);return`M${a} ${b}A${R} ${R} 0 1 1 ${c} ${d}A${R} ${R} 0 1 1 ${a} ${b}`}const[a,b]=P(t0),[c,d]=P(t1);return`M${a} ${b}A${R} ${R} 0 ${t1-t0>.5?1:0} 1 ${c} ${d}`};
 const L=parts.filter(x=>x[1]>0);let t=0;const segs=total>0?L.map(([n,v,c],k)=>{const f=v/total,t0=t,t1=Math.min(1,t+f+(k<L.length-1?.002:0));t+=f;return`<path d="${arc(t0,t1)}" pathLength="100" fill="none" stroke="${esc(c)}" stroke-width="18" style="animation-delay:${Math.round(k*60)}ms"/>`}).join(''):'';
 return `<svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="${R}" fill="none" stroke="rgb(255 255 255/.12)" stroke-width="18"/>${segs}<text x="75" y="72" text-anchor="middle" fill="#fff" font-size="13" opacity=".75">${L2('расходы','витрати')}</text><text x="75" y="92" text-anchor="middle" fill="#fff" font-size="17" font-weight="800">${esc(fmt0(total))}</text></svg>`}
function catRows(list,b,t,extra){const max=Math.max(1,...list.map(x=>x[1]));return list.map(([n,v])=>{const c=catObj(b,t,n);return `<div class="row">${icBox(c)}<div class="b"><div class="bl"><span>${esc(n)}</span><b>${fmt(v)}</b></div><div class="tr"><i class="${t==='inc'?'inc':''}" style="width:${Math.max(0,v/max*100).toFixed(1)}%"></i></div>${extra?extra(n,v):''}</div></div>`}).join('')}
const AN_MAIN=[['month','Этот месяц'],['avg','Обычно трачу'],['fc','Сколько уйдёт']];
function anMore(){const T=[['years','По годам'],['lim','Мои лимиты'],['rep','Итоги месяцев'],['shops','Где трачу'],['yr','Итоги года']];if(S.book==='p'&&(S.trips.length||(S.trip&&S.trip.on)))T.push(['trips','Мои поездки']);if(S.book==='p')T.push(['car','Машина']);if(S.book==='b')T.push(['roi','Окупаемость'],['eur','Для налоговой']);return T}
function anTabs(){const M=anMore();if(![...AN_MAIN,...M].some(t=>t[0]===anTab))anTab='month';const ex=M.find(t=>t[0]===anTab);
 return `<div class="tabs tabs3">${AN_MAIN.map(([k,n])=>`<button type="button" data-tab="${k}" aria-pressed="${k===anTab}">${n}</button>`).join('')}<button type="button" class="more" data-more="1" aria-pressed="${!!ex}">${ex?esc(ex[1]):'Ещё'} ${ic('down')}</button></div>`}
let avgN=6,eurY=new Date().getFullYear(),anP={mode:'month',y:new Date().getFullYear(),from:'',to:''};
function renderAn(){
 const b=S.book,el=$('#v-an');let h=anTabs();
 const mnav=`<div class="mn gl" style="margin-top:12px;padding:4px 8px;border-radius:18px"><button type="button" data-m="-1">${ic('cl')}</button><span class="pick" data-pick="1">${mName(cur)}</span><button type="button" data-m="1">${ic('cr')}</button></div>`;
 if(anTab==='month'){
  if(!anP.from){anP.from=cur+'-01';anP.to=today()}
  const yrs=[...new Set(items(b).map(i=>+i.date.slice(0,4)).concat(new Date().getFullYear()))].sort();
  h+=`<div class="pbar">${[['month','Месяц'],['year','Год'],['range','Свой период']].map(([k,n])=>`<button type="button" data-pm="${k}" aria-pressed="${anP.mode===k}">${n}</button>`).join('')}</div>`+(anP.mode==='month'?mnav:anP.mode==='year'?`<div class="tabs">${yrs.map(y=>`<button type="button" data-py="${y}" aria-pressed="${y===anP.y}">${y}</button>`).join('')}</div>`:`<button type="button" class="fld selb gl" data-prng="1" style="margin-top:12px">${ic('cal')}<span>${esc(fmtDate(anP.from))} — ${esc(fmtDate(anP.to))}</span></button>`);
  const isM=anP.mode==='month',T=today();
  const its=isM?inMonth(b,cur):anP.mode==='year'?items(b).filter(i=>i.date.startsWith(String(anP.y))):items(b).filter(i=>i.date>=anP.from&&i.date<=anP.to),E=exp(its),I=inc(its);
  const dn=isM?(cur===curYM()?new Date().getDate():daysIn(cur)):anP.mode==='year'?(anP.y===new Date().getFullYear()?Math.ceil((new Date()-new Date(anP.y,0,1))/864e5):(anP.y%4?365:366)):Math.max(1,Math.round((new Date((anP.to<T?anP.to:T)+'T00:00')-new Date(anP.from+'T00:00'))/864e5)+1);
  const prev=isM?fullMonthsBefore(b,cur,6):[],avgE=prev.length?prev.reduce((s,m)=>s+exp(inMonth(b,m)),0)/prev.length:0,avgC=avgBy(b,prev,'exp');
  const gc=group(its.filter(i=>i.type==='exp'),'cat');const top=gc.slice(0,7);if(gc.length>7)top.push(['Другое',gc.slice(7).reduce((s,x)=>s+x[1],0)]);
  const parts=top.map(([n,v])=>[n,v,n==='Другое'?'#7A8BA8':catObj(b,'exp',n).c]);
  h+=`<section class="sec gl"><div class="kpis"><div><small>Доходы</small><b>${fmt0(I)}</b></div><div><small>Расходы</small><b>${fmt0(E)}</b></div><div><small>Итог</small><b>${fmtS(Math.round(I-E)).replace(/,00/,'')}</b></div></div>
  <p class="h">В среднем ${fmt(E/dn)} в день${isM?'':`, ≈ ${fmt0(E/dn*30.44)} в месяц`}.${avgE?` Обычно за месяц уходит ${fmt0(avgE)}, ${E>avgE?`сейчас на ${Math.round((E/avgE-1)*100)}% больше`:`сейчас на ${Math.round((1-E/avgE)*100)}% меньше`}.`:''}</p></section>`;
  if(E&&b==='p')h+=mandBlock(its,b);
  if(E){h+=`<section class="sec gl"><h2>Расходы по категориям</h2><div class="donut">${donut(parts,E)}<div class="c">${parts.map(([n,v,c])=>`<div class="bl" style="margin-bottom:6px"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(c)};margin-right:8px"></i>${esc(n)}</span><b>${Math.round(v/E*100)}%</b></div>`).join('')}</div></div>
   <h3>Расходы по категориям</h3>${catRows(gc,b,'exp',n=>avgC[n]?`<div class="sub">обычно ${fmt0(avgC[n])} в месяц</div>`:'')}</section>`}
  const gi=group(its.filter(i=>i.type==='inc'),'cat');if(gi.length)h+=`<section class="sec gl"><h2>Доходы по категориям</h2>${catRows(gi,b,'inc')}</section>`;
  if(E)h+=`<section class="sec gl"><h2>Способ оплаты</h2>${group(its.filter(i=>i.type==='exp'),'pay').map(([n,v])=>`<div class="bar"><div class="bl"><span>${esc(n)}</span><b>${fmt(v)}</b></div><div class="tr"><i style="width:${(v/E*100).toFixed(1)}%"></i></div></div>`).join('')}</section>`;
 }
 else if(anTab==='avg'){
  const ms=fullMonthsBefore(b,curYM(),avgN===99?0:avgN),A=avgBy(b,ms,'exp'),Ai=avgBy(b,ms,'inc'),now=inMonth(b,curYM());
  const tE=Object.values(A).reduce((s,v)=>s+v,0),tI=Object.values(Ai).reduce((s,v)=>s+v,0);
  h+=`<div class="tabs">${[[3,'3 мес'],[6,'6 мес'],[12,'12 мес'],[99,'Всё время']].map(([k,n])=>`<button type="button" data-avg="${k}" aria-pressed="${k===avgN}">${n}</button>`).join('')}</div>`;
  const sfl=`<p class="h sfrom">Статистика считается с ${esc(sfTxt())}, поездки не учитываются. <button type="button" class="lnk" data-sfrom="1">Изменить</button></p>`;
  if(!ms.length)h+=`<p class="empty gl">Пока собираем данные. Первые средние появятся, когда закончится ${esc(mName(statFrom()>curYM()?statFrom():curYM(),{month:'long'}))}: нужен хотя бы один полный месяц.</p>${sfl}`;
  else{const D=daysIn(curYM()),dd=new Date().getDate(),f=dd/D,nowE=exp(now.filter(i=>!i.trip&&i.cat!==CORR)),expTo=tE*f,dp=expTo>0?Math.round((nowE-expTo)/expTo*100):0;
   const trend=(s2,v)=>{const e=v*f;if(s2<0.01)return `<span class="tq">пока без трат</span>`;if(e<1)return '';const p2=e>0?Math.round((s2-e)/e*100):100;if(Math.abs(p2)<5)return `<span class="tq">как обычно</span>`;return p2<0?`<span class="tdn">↓ на ${-p2}%</span>`:`<span class="tup">↑ на ${p2}%</span>`};
   h+=`<section class="sec gl"><h2>В среднем за месяц</h2><div class="kpis"><div><small>Доходы</small><b>${fmt0(tI)}</b></div><div><small>Расходы</small><b>${fmt0(tE)}</b></div><div><small>В день</small><b>${fmt(tE/30.4)}</b></div></div>
   ${tE>0?`<p class="tsum ${dp>5?'up':dp<-5?'dn':''}">${Math.abs(dp)<5?'Пока тратите как обычно для этого дня месяца.':dp<0?`Расходы в этом месяце на ${-dp}% ниже обычного к этому дню.`:`Расходы в этом месяце на ${dp}% выше обычного к этому дню.`}</p>`:''}
   <p class="h">Посчитано по ${ms.length} полным месяцам: ${esc(mName(ms[0],{month:'short',year:'numeric'}))} – ${esc(mName(ms[ms.length-1],{month:'short',year:'numeric'}))}. Белая черта на полосе показывает среднее, полоса — этот месяц. Стрелки сравнивают с обычными тратами к сегодняшнему дню.</p>${sfl}</section>
  <section class="sec gl"><h2>По категориям</h2>${Object.entries(A).sort((x,y)=>y[1]-x[1]).map(([n,v])=>{const c=catObj(b,'exp',n),s2=exp(now.filter(i=>i.cat===n&&!i.trip)),mx=Math.max(v,s2)*1.15;return `<div class="row">${icBox(c)}<div class="b"><div class="bl"><span>${esc(n)}</span><b>${fmt0(v)}/мес</b></div><div class="tr"><i class="${s2>v?'warn':''}" style="width:${(s2/mx*100).toFixed(1)}%"></i><em style="left:${(v/mx*100).toFixed(1)}%"></em></div><div class="sub">Сейчас ${fmt0(s2)} ${trend(s2,v)}</div></div></div>`}).join('')}</section>`}
 }
 else if(anTab==='years'){
  const ys=[...new Set(items(b).map(i=>i.date.slice(0,4)))].sort();
  const Y=ys.map(y=>{const a=items(b).filter(i=>i.date.startsWith(y));const ms=new Set(a.map(i=>i.date.slice(0,7))).size;return {y,I:inc(a),E:exp(a),ms,top:group(a.filter(i=>i.type==='exp'),'cat').slice(0,4)}});
  const mx=Math.max(1,...Y.flatMap(o=>[o.I,o.E]));
  h+=ys.length?`<section class="sec gl"><h2>Сравнение по годам</h2><div class="yrs">${Y.map(o=>`<div><div class="bl"><b>${o.y}</b><span>${fmtS(Math.round(o.I-o.E)).replace(/,00/,'')}</span></div><div class="tr"><i class="inc" style="width:${(o.I/mx*100).toFixed(1)}%"></i></div><div class="tr"><i style="width:${(o.E/mx*100).toFixed(1)}%"></i></div><div class="sub">доходы ${fmt0(o.I)} · расходы ${fmt0(o.E)} · в месяц ≈ ${fmt0(o.E/Math.max(1,o.ms))}</div></div>`).join('')}</div><div class="leg"><span>Доходы</span><span class="e">Расходы</span></div></section>`:'<p class="empty gl">Пока нет данных</p>';
  const last=[...Array(12)].map((_,k)=>addM(curYM(),k-11)).map(m=>{const a=inMonth(b,m);return {m,I:inc(a),E:exp(a)}});const mm=Math.max(1,...last.flatMap(o=>[o.I,o.E]));
  h+=`<section class="sec gl"><h2>Последние 12 месяцев</h2><div class="trend" style="--n:12">${last.map(o=>`<div class="col"><div class="pair"><i style="height:${(o.I/mm*100).toFixed(1)}%" title="${esc(fmt(o.I))}"></i><i class="e" style="height:${(o.E/mm*100).toFixed(1)}%" title="${esc(fmt(o.E))}"></i></div><small>${esc(mName(o.m,{month:'narrow'}))}</small></div>`).join('')}</div><div class="leg"><span>Доходы</span><span class="e">Расходы</span></div></section>`;
  h+=Y.slice().reverse().map(o=>o.top.length?`<section class="sec gl"><h2>${o.y}: больше всего</h2>${catRows(o.top,b,'exp')}</section>`:'').join('');
 }
 else if(anTab==='fc'){
  const ym=curYM(),d=new Date().getDate(),D=daysIn(ym),its=inMonth(b,ym),ms=fullMonthsBefore(b,ym,6),A=avgBy(b,ms,'exp'),Ai=avgBy(b,ms,'inc');
  const fut=[...S.recur.filter(r=>r.freq!=='y'&&r.book===b&&r.on!==false&&r.last!==ym&&r.day>d),...yearDue().filter(r=>r.book===b)];
  const catsAll=new Set([...Object.keys(A),...its.filter(i=>i.type==='exp').map(i=>i.cat)]);
  const rows=[...catsAll].map(n=>{const s=exp(its.filter(i=>i.cat===n)),fr=sum(fut.filter(r=>r.type==='exp'&&r.cat===n));return [n,s,Math.max(s+fr,A[n]||0)]}).sort((x,y)=>y[2]-x[2]);
  const E=exp(its),F2=rows.reduce((s,x)=>s+x[2],0),I=inc(its),FI=Math.max(I+sum(fut.filter(r=>r.type==='inc')),Object.values(Ai).reduce((s,v)=>s+v,0));
  h+=`<section class="sec gl"><h2>Прогноз на ${esc(mName(ym))}</h2>${ms.length?`<p class="lab2">Скорее всего, за месяц уйдёт</p><p class="fc">≈ ${fmt0(F2)}</p><div class="kpis" style="margin-top:10px"><div><small>Уже потрачено</small><b>${fmt0(E)}</b></div><div><small>Ещё примерно</small><b>${fmt0(Math.max(0,F2-E))}</b></div><div><small>В день до конца</small><b>${fmt0(Math.max(0,F2-E)/Math.max(1,D-d+1))}</b></div></div>
  <p class="h">Ожидаемые доходы ≈ ${fmt0(FI)}, значит в плюсе останется ≈ ${fmt0(FI-F2)}. Прогноз — это ваши средние траты по каждой категории за последние ${ms.length} мес. плюс регулярные платежи, которые ещё впереди.</p>`:`<p class="h">Для прогноза нужен хотя бы один полный месяц данных. Статистика считается с ${esc(sfTxt())}, так что первый прогноз появится после этого месяца.</p>`}</section>`;
  if(fut.length)h+=`<section class="sec gl"><h2>Впереди в этом месяце</h2>${fut.map(r=>`<div class="row">${icBox(catObj(r.book,r.type,r.cat))}<div class="b"><div class="bl"><span>${esc(r.name)}</span><b>${r.type==='inc'?'+':'−'}${fmt(r.amt)}</b></div><div class="sub">${r.day} числа</div></div></div>`).join('')}</section>`;
  if(rows.length)h+=`<section class="sec gl"><h2>По категориям</h2>${rows.map(([n,s,f])=>{const c=catObj(b,'exp',n);return `<div class="row">${icBox(c)}<div class="b"><div class="bl"><span>${esc(n)}</span><b>≈ ${fmt0(f)}</b></div><div class="tr"><i style="width:${(f?s/f*100:0).toFixed(1)}%"></i></div><div class="sub">потрачено ${fmt0(s)}</div></div></div>`}).join('')}</section>`;
 }
 else if(anTab==='lim'){
  const its=inMonth(b,cur),L=Object.entries(S.limits).filter(([k])=>k.startsWith(b+'|'));
  h+=mnav+`<section class="sec gl"><h2>Лимиты на месяц</h2>${L.length?L.map(([k,lim])=>{const n=k.slice(2),c=catObj(b,'exp',n),s=exp(its.filter(i=>i.cat===n)),p=s/lim;return `<div class="row">${icBox(c)}<div class="b"><div class="bl"><span>${esc(n)}</span><b>${fmt0(s)} / ${fmt0(lim)}</b></div><div class="tr"><i class="${p>=1?'over':p>=.8?'warn':'inc'}" style="width:${Math.min(100,p*100).toFixed(1)}%"></i></div><div class="sub">${p>=1?`превышено на ${fmt0(s-lim)}`:`осталось ${fmt0(lim-s)}`}</div></div></div>`}).join(''):'<p class="h" style="margin-top:0">Лимитов пока нет. Задайте их для категорий, на которых хотите экономить.</p>'}<button type="button" class="btn ghost wide" data-go="limits">${ic('target')} Настроить лимиты</button></section>`;
 }
 else if(anTab==='rep'){
  const ms=[...new Set(S.items.map(i=>i.date.slice(0,7)))].filter(m=>m<curYM()).sort().reverse().slice(0,36);
  const wks=[...Array(12)].map((_,k)=>addD(lastWeek(),-7*k)).filter(w=>S.items.some(i=>i.date>=w&&i.date<=addD(w,6)));
  h+=`<section class="sec gl lst"><h2>Итоги по неделям</h2>${wks.length?wks.map(w=>{const d=weekData(w,b);return `<button type="button" class="li" data-wk="${w}"><span class="ic" style="background:rgb(255 255 255/.14)">${ic(S.weeks[w]?'check':'cal')}</span><span class="tx"><b>${esc(fmtDateS(w))} — ${esc(fmtDateS(addD(w,6)))}</b><small>${S.weeks[w]?'просмотрено':'не просмотрено'} · расходы ${fmt0(d.E)}</small></span><span class="chev">${ic('cr')}</span></button>`}).join(''):'<p class="h">Пока нет завершённых недель.</p>'}</section>`;
  h+=`<section class="sec gl lst"><h2>Итоги по месяцам</h2>${ms.length?ms.map(m=>{const a=inMonth(b,m),sn=S.reports[m];return `<button type="button" class="li" data-orep="${m}"><span class="ic" style="background:rgb(255 255 255/.14)">${ic(sn?'check':'chart')}</span><span class="tx"><b>${esc(mName(m))}</b><small>${sn?'просмотрено':'не просмотрено'} · доходы ${fmt0(inc(a))} · расходы ${fmt0(exp(a))}</small></span><span class="chev">${ic('cr')}</span></button>`}).join(''):'<p class="h">Пока нет завершённых месяцев.</p>'}</section>`;
 }
 else if(anTab==='trips'){
  const list=S.trips.slice().reverse();h+=`<section class="sec gl lst"><h2>Поездки</h2>${S.trip&&S.trip.on?`<button type="button" class="li" data-trip="cur"><span class="ic" style="background:#50B892">${ic('plane')}</span><span class="tx"><b>Сейчас в поездке</b><small>с ${esc(fmtDate(S.trip.start))}</small></span><span class="am">${fmt0(exp(tripItems(S.trip.id)))}</span></button>`:''}${list.map(p=>`<button type="button" class="li" data-trip="${p.id}"><span class="ic" style="background:#5AA9E6">${ic('plane')}</span><span class="tx"><b>${esc(p.name)}</b><small>${esc(fmtDateS(p.start))} — ${esc(fmtDateS(p.end))}</small></span><span class="am">${fmt0(exp(tripItems(p.id)))}</span></button>`).join('')}</section>`;
 }
 else if(anTab==='eur'){
  const ys=[...new Set(items('b').map(i=>i.date.slice(0,4)).concat(String(new Date().getFullYear())))].sort();
  const a=items('b').filter(i=>i.date.startsWith(String(eurY))),E=exp(a),I=inc(a),noR=a.filter(i=>i.type==='exp'&&!i.rcpt),unpaid=a.filter(i=>i.type==='inc'&&i.paid===false);
  h+=`<div class="tabs">${ys.map(y=>`<button type="button" data-eur="${y}" aria-pressed="${+y===eurY}">${y}</button>`).join('')}</div>
  <section class="sec gl"><h2>Einnahmen-Überschuss-Rechnung ${eurY}</h2><div class="kpis"><div><small>Einnahmen</small><b>${fmt0(I)}</b></div><div><small>Ausgaben</small><b>${fmt0(E)}</b></div><div><small>Gewinn</small><b>${fmt0(I-E)}</b></div></div>
  <p class="h">Сводка для налоговой декларации. Это подсказка для учёта, а не налоговая консультация.</p>
  <h3>Расходы по категориям</h3>${catRows(group(a.filter(i=>i.type==='exp'),'cat'),'b','exp')}
  <h3>Доходы по категориям</h3>${catRows(group(a.filter(i=>i.type==='inc'),'cat'),'b','inc')}
  <button type="button" class="btn ghost wide" data-eurcsv="1">Скопировать таблицу за ${eurY}</button><div id="eurbox"></div></section>
  <section class="sec gl"><h2>Проверить</h2><p class="h" style="margin-top:0">Расходов без отметки «чек сохранён»: <b>${noR.length}</b>${noR.length?` на ${fmt(exp(noR))}`:''}.</p>${unpaid.length?`<h3>Неоплаченные счета</h3>${unpaid.map(i=>`<div class="bl"><span>${esc(i.inv||'без номера')} · ${esc(i.note||i.cat)}</span><b>${fmt(i.amt)}</b></div>`).join('')}`:'<p class="h">Неоплаченных счетов нет.</p>'}</section>`;
 }
 else if(anTab==='shops')h+=shopsTab(b);
 else if(anTab==='yr')h+=yrTab(b);
 else if(anTab==='car')h+=carTab();
 else if(anTab==='roi')h+=roiTab();
 el.innerHTML=h;
}
$('#v-an').addEventListener('click',e=>{
 const t=e.target.closest('[data-tab]');if(t){anTab=t.dataset.tab;renderAn();return}
 const mo=e.target.closest('[data-more]');if(mo){listPick({title:'Ещё разделы',value:anTab,items:anMore().map(([v,l])=>({v,l})),onPick:v=>{anTab=v;renderAn()}});return}
 const sf=e.target.closest('[data-sfrom]');if(sf){const all=monthsWithData(S.book);const ms=[];for(let m=all[0]||curYM();m<=curYM();m=addM(m,1))ms.push(m);listPick({title:'Учитывать данные с',value:statFrom(),items:ms.reverse().map(m=>({v:m,l:mName(m,{month:'long',year:'numeric'})})),onPick:v=>{S.statFrom=v;save();renderAn()}});return}
 const m=e.target.closest('[data-m]');if(m){cur=addM(cur,+m.dataset.m);renderAn();return}
 const a=e.target.closest('[data-avg]');if(a){avgN=+a.dataset.avg;renderAn();return}
 if(e.target.closest('[data-pick]'))return openMonthPick();
 if(e.target.closest('[data-prng]'))return calPick({range:true,from:anP.from,to:anP.to,onRange:(f,t)=>{anP.from=f;anP.to=t;renderAn()}});
 const pm=e.target.closest('[data-pm]');if(pm){anP.mode=pm.dataset.pm;renderAn();return}
 const py=e.target.closest('[data-py]');if(py){anP.y=+py.dataset.py;renderAn();return}
 const orp=e.target.closest('[data-orep]');if(orp)return openReport(orp.dataset.orep);
 const wk=e.target.closest('[data-wk]');if(wk)return openWeek(wk.dataset.wk);
 const tp=e.target.closest('[data-trip]');if(tp)return tp.dataset.trip==='cur'?openTrip():tripReport(tp.dataset.trip);
 const y=e.target.closest('[data-eur]');if(y){eurY=+y.dataset.eur;renderAn();return}
 const sn=e.target.closest('[data-shopn]');if(sn){shopN=+sn.dataset.shopn;renderAn();return}
 const yy2=e.target.closest('[data-yr]');if(yy2){yrY=+yy2.dataset.yr;renderAn();return}
 if(e.target.closest('[data-biz0]'))return openBiz0();
 if(e.target.closest('[data-go="limits"]'))return openLimits();
 if(e.target.closest('[data-eurcsv]')){const a2=items('b').filter(i=>i.date.startsWith(String(eurY))).sort((x,z)=>x.date.localeCompare(z.date));$('#eurbox').innerHTML=csvBox(a2)}
});
function csvLines(list){return [['Дата','Раздел','Тип','Категория','Сумма','Оплата','Комментарий','Чек сохранён','Номер счёта','Оплачено'].join(';')].concat(list.map(i=>[i.date,BOOK[i.book],i.type==='inc'?'Доход':i.type==='pot'?'Из копилки':'Расход',i.cat,String(i.amt).replace('.',','),i.pay||'','"'+(i.note||'').replace(/"/g,'""')+'"',i.rcpt?'да':'',i.inv||'',i.paid===false?'нет':i.type==='inc'&&i.book==='b'?'да':''].join(';'))).join('\n')}
function csvBox(list){setTimeout(()=>{const t=$('#csvT');if(t)t.value=csvLines(list)});return `<textarea class="fld" id="csvT" readonly></textarea><button type="button" class="btn wide" data-copy="1">Скопировать</button>`}
document.addEventListener('click',e=>{if(e.target.closest('[data-copy]')){const t=$('#csvT');navigator.clipboard.writeText(t.value).then(()=>toast('Скопировано — вставьте в Excel или Google Таблицу'),()=>{t.select();toast('Выделите текст и скопируйте')})}});

/* ---------- настройки ---------- */
function renderSet(){
 const pend=S.queue.length,sv=S.url?(pend?`ждут отправки: ${pend}`:'всё отправлено'):'не подключена';
 const L=[['sync','cloud','Google Таблица',sv],...(S.url?[['share','users',L2('Общая таблица','Спільна таблиця'),S.shared?L2('вместе: ','разом: ')+[S.me,...people().filter(p=>p!==S.me)].filter(Boolean).join(', '):L2('пригласить 1–2 человек','запросити 1–2 людей')],['apay','card','Apple Pay',L2('автоматическая запись оплат','автоматичний запис оплат')]]:[]),['cats','grid','Категории','добавить, переименовать, скрыть, значки'],['limits','target','Лимиты','на месяц по категориям'],['recur','repeat','Регулярные платежи',S.recur.filter(r=>r.freq!=='y').length?`${S.recur.filter(r=>r.freq!=='y').length} настроено`:'аренда, страховки, подписки'],['yearly','cal','Годовые платежи',(()=>{const y=S.recur.filter(r=>r.freq==='y'&&r.on!==false&&r.type==='exp');return y.length?`${y.length} ${plur(y.length,'платёж','платежа','платежей')} · ${fmt0(y.reduce((t,r)=>t+r.amt,0))} в год`:'Kfz-Steuer, страховки, раз в год'})()],['wallets','wallet','Кошельки','наличные и карта для сверки'],['sav','piggy','Накопления',(()=>{const t=potBal(null);return t>0?`отложено ${fmt0(t)}`:'НЗ и цели-копилки'})()],['debts','handshake','Долги',(()=>{const a=S.debts.filter(d=>d.dir==='they').reduce((t,d)=>t+debtBal(d),0),b=S.debts.filter(d=>d.dir==='me').reduce((t,d)=>t+debtBal(d),0);return a||b?`мне должны ${fmt0(a)} · я должен ${fmt0(b)}`:'кто кому должен'})()],['trip','plane','Поездка',S.trip&&S.trip.on?'вы в поездке':S.trips.length?`прошлых поездок: ${S.trips.length}`:'режим поездки и итоги'],['bg','image','Фон',{season:'по сезону, меняется каждую неделю',week:'новый каждую неделю',fixed:'один выбранный',custom:'мои фото'}[S.bg.mode]],['lock','lock','Защита',S.lock.pin?(S.lock.bio?'PIN и отпечаток':'PIN-код'):'выключена'],['remind','bell','Напоминания',[S.remind.on?`вечером в ${S.remind.time}`:'',S.week.on?`сводка в воскресенье ${S.week.time}`:''].filter(Boolean).join(' · ')||'выключены'],['anim','leaf','Анимации',{full:'полные',min:'минимальные',off:'выключены'}[S.anim]],['snd','music','Звуки и вибрация',[S.snd.on?'звуки вкл.':'звуки выкл.',S.snd.vib?'вибрация вкл.':'вибрация выкл.'].join(', ')],['data','data','Данные и копии',S.bk.at?`копия: ${new Date(S.bk.at).toLocaleDateString(LOC,{day:'numeric',month:'short'})}`:'копии, экспорт, журнал ошибок']];
 if(!NATIVE){const k=L.findIndex(x=>x[0]==='remind');if(k>=0)L.splice(k,1)}
 L.push(['biz','briefcase','Раздел «Бизнес»',S.ui.biz?'Включён':'Для подработки или своего дела'],['me','user','Профиль и язык',`${S.me||'Без имени'} · ${LANG==='uk'?'Українська':'Русский'}`],['about','info','Об iPhone-версии','Что работает иначе, чем на Android']);
 $('#v-set').innerHTML=`<section class="sec gl lst" style="margin-top:12px">${L.map(([k,i,n,s])=>`<button type="button" class="li" data-set="${k}"><span class="ic" style="background:rgb(255 255 255/.14)">${ic(i)}</span><span class="tx"><b>${n}</b><small>${esc(s)}</small></span><span class="chev">${ic('cr')}</span></button>`).join('')}</section><p class="note" style="text-align:center">Финансы · версия ${esc(window.APP_VER||'1.0')}</p>`;
}
$('#v-set').addEventListener('click',e=>{const b=e.target.closest('[data-set]');if(!b)return;({sync:()=>S.url?openSync():openSheetSetup(),apay:()=>openApplePay(),share:openInvite,cats:()=>openCats(),limits:openLimits,recur:openRecurList,yearly:openYearList,wallets:openWallets,bg:openBg,lock:openLock,remind:openRemind,snd:openSnd,data:openData,sav:openSavings,debts:openDebts,trip:openTrip,anim:openAnim,biz:openBiz,me:openMe,about:openAbout})[b.dataset.set]()});

/* категории */
let CE={b:'p',t:'exp'};
function openCats(){CE.b=S.book;drawCats()}
function drawCats(){const list=cats(CE.b,CE.t);
 openSheet(`<h2>Категории</h2><div class="seg" style="margin-bottom:8px"><button type="button" data-a="b" data-v="p" aria-pressed="${CE.b==='p'}">Личное</button><button type="button" data-a="b" data-v="b" aria-pressed="${CE.b==='b'}">Бизнес</button></div>
 <div class="seg"><button type="button" data-a="t" data-v="exp" aria-pressed="${CE.t==='exp'}">Расходы</button><button type="button" data-a="t" data-v="inc" aria-pressed="${CE.t==='inc'}">Доходы</button></div>
 <div class="lst">${list.map((c,k)=>`<div class="li" style="display:flex;align-items:center;gap:8px;min-height:56px;${k?'border-top:1px solid var(--line)':''}">${icBox(c)}<span class="tx" style="${c.h?'opacity:.5':''}"><b>${esc(c.n)}</b>${c.h?'<small>скрыта</small>':''}</span><button type="button" class="ib" data-a="up" data-k="${k}" aria-label="Выше">${ic('up')}</button><button type="button" class="ib" data-a="dn" data-k="${k}" aria-label="Ниже">${ic('down')}</button><button type="button" class="ib" data-a="ed" data-k="${k}" aria-label="Изменить">${ic('edit')}</button></div>`).join('')}</div>
 <button type="button" class="btn wide" data-a="new">${ic('plus')} Новая категория</button>`,{click(a,b){
  if(a==='b'){CE.b=b.dataset.v;drawCats()}else if(a==='t'){CE.t=b.dataset.v;drawCats()}
  else if(a==='up'||a==='dn'){const k=+b.dataset.k,j=k+(a==='up'?-1:1);if(j<0||j>=list.length)return;[list[k],list[j]]=[list[j],list[k]];save();enqueue('cats');drawCats()}
  else if(a==='ed')editCat(+b.dataset.k);else if(a==='new')editCat(-1)}});
}
function editCat(k){const list=cats(CE.b,CE.t),old=k>=0?list[k]:null;const C=old?{...old}:{n:'',i:'dots',c:COLS[list.length%COLS.length],h:false};
 const draw=()=>{openSheet(`<div class="wm">${ic(C.i)}</div><h2>${old?'Изменить категорию':'Новая категория'}</h2><p class="sub">${BOOK[CE.b]} · ${CE.t==='exp'?'расход':'доход'}</p>
 <label class="f">Название<input class="fld" id="cn" value="${esc(C.n)}" placeholder="Например, Кофе с собой"></label><p class="err" id="ce"></p>
 <p class="lab">Значок</p><div class="icg">${CAT_ICONS.map(i=>`<button type="button" data-a="i" data-v="${i}" aria-pressed="${i===C.i}">${ic(i)}</button>`).join('')}</div>
 <p class="lab">Цвет</p><div class="clg">${COLS.map(c=>`<button type="button" data-a="c" data-v="${c}" aria-pressed="${c===C.c}" style="background:${c}" aria-label="Цвет"></button>`).join('')}</div>
 ${CE.t==='exp'?`<div class="tg"><span>Обязательная трата<br><small class="sub">жильё, связь, страховки — то, что почти не урежешь</small></span>${sw('m',C.m!=null?C.m:MAND_RE.test(C.n||''))}</div>`:''}
 ${old?`<div class="tg"><span>Скрыть из выбора<br><small class="sub">старые записи останутся в отчётах</small></span>${sw('h',C.h)}</div>`:''}
 <div class="act"><button type="button" class="btn ghost" data-a="back">Назад</button><button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click:async(a,b)=>{
  if(a==='i'||a==='c'){C.n=$('#cn').value;C[a]=b.dataset.v;draw()}
  else if(a==='h'){C.n=$('#cn').value;C.h=!C.h;b.setAttribute('aria-checked',C.h)}
  else if(a==='m'){C.n=$('#cn').value;C.m=!(C.m!=null?C.m:MAND_RE.test(C.n||''));b.setAttribute('aria-checked',C.m)}
  else if(a==='back')drawCats();
  else if(a==='ok'){const n=$('#cn').value.trim();if(!n){$('#ce').textContent='Введите название';return}if(n!==(old&&old.n)&&list.some(c=>c.n===n)){$('#ce').textContent='Такая категория уже есть';return}
   C.n=n;
   if(old&&old.n!==n){const cnt=S.items.filter(i=>i.book===CE.b&&i.type===CE.t&&i.cat===old.n).length;
    if(cnt&&await ask(`<p>Переименовать категорию и в <b>${cnt}</b> старых записях?</p><p class="sub">Иначе старые записи останутся со старым названием.</p>`,[{t:'Только новую',v:false,cls:'ghost'},{t:'Да, везде',v:true}])){
     S.items.forEach(i=>{if(i.book===CE.b&&i.type===CE.t&&i.cat===old.n)i.cat=n});S.queue.push({op:'rename',book:CE.b,type:CE.t,from:old.n,to:n});
     for(const kk of Object.keys(S.limits))if(kk===CE.b+'|'+old.n){S.limits[CE.b+'|'+n]=S.limits[kk];delete S.limits[kk]}}}
   if(old)list[k]=C;else list.push(C);save();enqueue('cats');drawCats();toast('Категория сохранена')}}},C.c)};
 draw()}

/* лимиты */
function openLimits(){const b=S.book;
 openSheet(`<h2>Лимиты · ${BOOK[b]}</h2><p class="lab" style="margin-top:0">Сумма на месяц. Оставьте пустым, если лимит не нужен. Когда потратите 80% и 100%, приложение предупредит.</p>
 <div class="tg"><span>Колечко лимита на значках<small style="display:block;color:var(--mut);font-size:13px">В окне записи видно, сколько лимита уже потрачено</small></span>${sw('ring',S.ui.ring!==false)}</div>
 <div class="lst">${cats(b,'exp').filter(c=>!c.h).map(c=>`<div class="li" style="display:flex;align-items:center;gap:10px;min-height:60px">${icBox(c)}<span class="tx"><b>${esc(c.n)}</b></span><input class="fld" style="width:110px;margin:0" inputmode="decimal" data-lim="${esc(c.n)}" value="${S.limits[b+'|'+c.n]?String(S.limits[b+'|'+c.n]).replace('.',','):''}" placeholder="€"></div>`).join('')}</div>
 <div class="act"><button type="button" class="btn" data-a="ok">Готово</button></div>`,{change(e){const n=e.target.dataset.lim;if(n==null)return;const v=parseAmt(e.target.value);if(v>0)S.limits[b+'|'+n]=r2(v);else delete S.limits[b+'|'+n];save()},click(a,b){if(a==='ring'){S.ui.ring=!(S.ui.ring!==false);b.setAttribute('aria-checked',S.ui.ring);save()}if(a==='ok'){closeSheet();render()}}})}

/* регулярные платежи */
function openRecurList(){
 openSheet(`<h2>Регулярные платежи</h2><p class="lab" style="margin-top:0">Добавляются сами в выбранный день каждого месяца. Подходит для аренды, страховок, подписок, зарплаты.</p>
 <div class="lst">${S.recur.map((r,k)=>r.freq==='y'?'':`<button type="button" class="li" data-a="ed" data-k="${k}">${icBox(catObj(r.book,r.type,r.cat))}<span class="tx" style="${r.on===false?'opacity:.5':''}"><b>${esc(r.name)}</b><small>${BOOK[r.book]} · ${r.day} числа · ${esc(r.pay)}${r.on===false?' · на паузе':''}</small></span><span class="am ${r.type}">${r.type==='inc'?'+':'−'}${fmt(r.amt)}</span></button>`).join('')||'<p class="h">Пока ничего не настроено.</p>'}</div>
 <button type="button" class="btn wide" data-a="new">${ic('plus')} Добавить</button>`,{click(a,b){if(a==='new')editRecur(-1);if(a==='ed')editRecur(+b.dataset.k)}})}
const MONG=["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const yDate=r=>`${pad(r.month)}-${pad(Math.min(r.day,daysIn(curYM().slice(0,4)+'-'+pad(r.month))))}`;
function yearDue(){const ym=curYM(),y=+ym.slice(0,4),m=+ym.slice(5);return S.recur.filter(r=>r.freq==='y'&&r.on!==false&&r.month===m&&(+r.last||0)<y).sort((a,b)=>a.day-b.day)}
function openYearList(){const L=S.recur.map((r,k)=>[r,k]).filter(([r])=>r.freq==='y').sort((a,b)=>a[0].month-b[0].month||a[0].day-b[0].day);
 const tot=L.reduce((t,[r])=>t+(r.on!==false&&r.type==='exp'?r.amt:0),0);
 openSheet(`<h2>Годовые платежи</h2><p class="lab" style="margin-top:0">Раз в год, в свою дату: Kfz-Steuer, страховки, Rundfunkbeitrag, годовые подписки. С 1-го числа нужного месяца на главном экране появится напоминание, а в сам день расход добавится сам.</p>
 <div class="lst">${L.map(([r,k])=>`<button type="button" class="li" data-a="ed" data-k="${k}">${icBox(catObj(r.book,r.type,r.cat))}<span class="tx" style="${r.on===false?'opacity:.5':''}"><b>${esc(r.name)}</b><small>${r.day} ${MONG[r.month-1]} · ${BOOK[r.book]} · ${esc(r.pay)}${r.on===false?' · на паузе':''}</small></span><span class="am ${r.type}">${r.type==='inc'?'+':'−'}${fmt(r.amt)}</span></button>`).join('')||'<p class="h">Пока ничего не добавлено.</p>'}</div>
 ${L.length?`<div class="ytot gl"><span>Всего за год</span><b>${fmt(tot)}</b><small>≈ ${fmt0(tot/12)} в месяц</small></div>`:''}
 <button type="button" class="btn wide" data-a="new">${ic('plus')} Добавить</button>`,{click(a,b){if(a==='new')editRecur(-1,true);if(a==='ed')editRecur(+b.dataset.k,true)}})}
function editRecur(k,yearly){const old=k>=0?S.recur[k]:null;const R=old?{...old}:{id:Date.now().toString(36),name:'',book:S.book,type:'exp',cat:'',amt:'',pay:'Карта',day:1,on:true,from:curYM()};if(yearly){R.freq='y';R.month=R.month||new Date().getMonth()+1}const Y=R.freq==='y',back=()=>Y?openYearList():openRecurList();
 const draw=()=>{const cl=cats(R.book,R.type).filter(c=>!c.h);if(!cl.some(c=>c.n===R.cat))R.cat=cl[0]?.n||'';
 openSheet(`<h2>${Y?(old?'Годовой платёж':'Новый годовой платёж'):old?'Регулярный платёж':'Новый регулярный платёж'}</h2>
 <label class="f">Название<input class="fld" id="rn" value="${esc(R.name)}" placeholder="${Y?'Например, Kfz-Steuer':'Например, Аренда квартиры'}"></label>
 <div class="seg" style="margin-top:14px"><button type="button" data-a="b" data-v="p" aria-pressed="${R.book==='p'}">Личное</button><button type="button" data-a="b" data-v="b" aria-pressed="${R.book==='b'}">Бизнес</button></div>
 <div class="seg"><button type="button" data-a="t" data-v="exp" data-t="exp" aria-pressed="${R.type==='exp'}">Расход</button><button type="button" data-a="t" data-v="inc" aria-pressed="${R.type==='inc'}">Доход</button></div>
 <label class="f">Категория</label><button type="button" class="fld selb" data-a="rcat">${icBox(catObj(R.book,R.type,R.cat),'ic sm')}<span>${esc(R.cat)}</span></button>
 <label class="f">Сумма, ${CS}<input class="fld" id="ra" inputmode="decimal" value="${R.amt===''?'':String(R.amt).replace('.',',')}" placeholder="0,00"></label>
 ${Y?`<label class="f">Дата списания</label><button type="button" class="fld selb" data-a="rdm">${ic('cal')}<span>${R.day} ${MONG[R.month-1]}</span></button>`:`<label class="f">День месяца</label><button type="button" class="fld selb" data-a="rday">${ic('cal')}<span>${R.day} числа</span></button>`}
 <p class="lab">Оплата</p><div class="chips">${PAYS.map((p,i)=>`<button type="button" data-a="p" data-v="${p}" aria-pressed="${p===R.pay}">${ic(i?'card':'cash')}${p}</button>`).join('')}</div>
 ${old?`<div class="tg"><span>Активен</span>${sw('on',R.on!==false)}</div>`:''}<p class="err" id="re"></p>
 <div class="act">${old?'<button type="button" class="btn red" data-a="del">Удалить</button>':''}<button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click(a,b){
  const keep=()=>{R.name=$('#rn').value;R.amt=$('#ra').value};
  if(a==='rcat'){keep();return catPick({book:R.book,type:R.type,value:R.cat,onPick:v=>{R.cat=v;draw()}})}
  if(a==='rdm'){keep();return listPick({title:'Месяц',grid:true,value:R.month,items:MONG.map((n,i)=>({v:i+1,l:n.slice(0,3)})),onPick:v=>{R.month=+v;listPick({title:'День',grid:true,value:R.day,items:[...Array(daysIn('2024-'+pad(R.month)))].map((_,k)=>({v:k+1,l:String(k+1)})),onPick:d=>{R.day=+d;draw()}})}})}
  if(a==='rday'){keep();return listPick({title:'День месяца',grid:true,value:R.day,items:[...Array(31)].map((_,k)=>({v:k+1,l:String(k+1)})),onPick:v=>{R.day=+v;draw()}})}
  if(a==='b'){keep();R.book=b.dataset.v;draw()}else if(a==='t'){keep();R.type=b.dataset.v;draw()}else if(a==='p'){keep();R.pay=b.dataset.v;draw()}
  else if(a==='on'){R.on=!(R.on!==false);b.setAttribute('aria-checked',R.on)}
  else if(a==='del'){S.recur.splice(k,1);save();back();render()}
  else if(a==='ok'){keep();const v=parseAmt(R.amt);if(!R.name.trim()||!(v>0)){$('#re').textContent='Укажите название и сумму';return}R.name=R.name.trim();R.amt=r2(v);R.day=Math.min(31,Math.max(1,R.day));
   if(Y){const y=+curYM().slice(0,4);if(!old||old.month!==R.month||old.day!==R.day)R.last=(y+'-'+yDate(R))<today()?y:y-1}else if(!old)R.last=addM(curYM(),-1);
   if(old)S.recur[k]=R;else S.recur.push(R);save();const n=applyRecur();back();render();toast(n?`Сохранено, добавлено записей: ${n}`:'Сохранено')}}})};
 draw()}
function applyRecur(){let n=0;const now=curYM(),d=new Date().getDate(),Yn=+now.slice(0,4);
 for(const r of S.recur){if(r.on===false)continue;
  if(r.freq==='y'){let y=(+r.last||Yn-1)+1;while(y<=Yn){const dt=`${y}-${pad(r.month)}-${pad(Math.min(r.day,daysIn(y+'-'+pad(r.month))))}`;if(dt>today())break;const id=`Y${r.id}-${y}`;if(!S.items.some(i=>i.id===id)){const rec={id,ts:Date.now()+n,book:r.book,type:r.type,amt:r.amt,cat:r.cat,pay:r.pay,date:dt,note:r.name+' (годовой)'};S.items.push(rec);enqueue('upsert',rec);n++}r.last=y;y++}continue}let m=r.last?addM(r.last,1):(r.from||now);
  while(m<=now){if(m===now&&r.day>d)break;const id=`R${r.id}-${m}`;if(!S.items.some(i=>i.id===id)){const rec={id,ts:Date.now()+n,book:r.book,type:r.type,amt:r.amt,cat:r.cat,pay:r.pay,date:`${m}-${pad(Math.min(r.day,daysIn(m)))}`,note:r.name+' (регулярный)'};S.items.push(rec);enqueue('upsert',rec);n++}r.last=m;m=addM(m,1)}}
 if(n)save();return n}

/* фон */
function openBg(){const draw=()=>{const cu=S.bg.custom;
 openSheet(`<h2>Фон</h2><div class="chips">${[['season','По сезону'],['week','Каждую неделю новый'],['fixed','Один выбранный'],['custom','Мои фото']].map(([k,n])=>`<button type="button" data-a="m" data-v="${k}" aria-pressed="${S.bg.mode===k}">${n}</button>`).join('')}</div>
 <p class="lab">${S.bg.mode==='season'?'Текущее время года и время суток: утро, день, вечер. Меняется плавно.':S.bg.mode==='week'?'12 картинок по кругу, по одной на неделю.':S.bg.mode==='fixed'?'Нажмите на картинку, чтобы закрепить её.':'Ваши фото меняются каждую неделю.'}</p>
 <div class="bgs">${BG_ALL.map(k=>`<button type="button" data-a="f" data-v="${k}" aria-pressed="${S.bg.mode==='fixed'&&S.bg.fixed===k}" style="background-image:url('bg/${k}_t.webp')" aria-label="${BG_NAMES[k]}"></button>`).join('')}</div>
 <p class="lab">Мои фото</p><div class="bgs">${cu.map(id=>`<button type="button" data-a="f" data-v="${id}" aria-pressed="${S.bg.mode==='fixed'&&S.bg.fixed===id}" style="background-image:url('${localStorage.getItem('fin.bg.'+id)||''}')"></button>`).join('')}<label class="add" style="aspect-ratio:9/16;border-radius:12px;display:grid;place-items:center;background:var(--card);border:1px dashed var(--edge);cursor:pointer">${ic('plus')}<input type="file" accept="image/*" id="bgf" hidden></label></div>
 ${cu.length?'<button type="button" class="btn red wide" data-a="clr">Удалить мои фото</button>':''}
 <p class="lab" style="margin-top:20px">Прозрачность окон: ${Math.round((1-S.ui.ga)*100)}%</p><input class="rng" type="range" id="uga" min="0.08" max="0.85" step="0.01" value="${S.ui.ga}" aria-label="Прозрачность окон">
 <p class="lab">Размытие под стеклом: ${S.ui.gb} px</p><input class="rng" type="range" id="ugb" min="0" max="40" step="1" value="${S.ui.gb}" aria-label="Размытие">
 <button type="button" class="btn ghost wide" data-a="uirst">Как было</button>`,{
 input(e){if(e.target.id==='uga'||e.target.id==='ugb'){S.ui[e.target.id==='uga'?'ga':'gb']=+e.target.value;applyUI();e.target.previousElementSibling.textContent=e.target.id==='uga'?`Прозрачность окон: ${Math.round((1-S.ui.ga)*100)}%`:`Размытие под стеклом: ${S.ui.gb} px`;save()}},
 click(a,b){if(a==='uirst'){S.ui={ga:.38,gb:18};applyUI();save();draw();return}if(a==='m')S.bg.mode=b.dataset.v;else if(a==='f'){S.bg.mode='fixed';S.bg.fixed=b.dataset.v}else if(a==='clr'){cu.forEach(id=>localStorage.removeItem('fin.bg.'+id));S.bg.custom=[];if(S.bg.mode==='custom'||S.bg.fixed.startsWith('c'))S.bg.mode='season'}save();drawBg();draw()},
 async change(e){if(e.target.id!=='bgf'||!e.target.files[0])return;try{const d=await shrink(e.target.files[0],1400,.8);const id='c'+Date.now().toString(36);localStorage.setItem('fin.bg.'+id,d);S.bg.custom.push(id);S.bg.mode='custom';save();drawBg();draw();toast('Фото добавлено')}catch(err){toast('Не хватает памяти для фото, попробуйте другое')}}})};draw()}

/* защита */
const sha=async s=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('fin:'+s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')};
const NB=P.NativeBiometric;
function openLock(){const draw=()=>openSheet(`<h2>Защита</h2><p class="lab" style="margin-top:0">Приложение будет спрашивать PIN при запуске и после минуты в фоне.</p>
 ${S.lock.pin?`${NATIVE?`<div class="tg"><span>Вход по отпечатку пальца</span>${sw('bio',S.lock.bio)}</div>`:''}<button type="button" class="btn ghost wide" data-a="chg">Сменить PIN</button><button type="button" class="btn red wide" data-a="off">Выключить защиту</button>`:
 `<label class="f">Новый PIN (4–6 цифр)<input class="fld" id="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><label class="f">Повторите PIN<input class="fld" id="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><p class="err" id="pe"></p><button type="button" class="btn wide" data-a="set">Включить</button>`}
 <p class="sub" style="margin-top:12px">Если забудете PIN, придётся переустановить приложение. Записи при этом восстановятся из Google Таблицы.</p>`,{async click(a,b){
  if(a==='set'){const p=$('#p1').value;if(!/^\d{4,6}$/.test(p)){$('#pe').textContent='Нужно от 4 до 6 цифр';return}if(p!==$('#p2').value){$('#pe').textContent='PIN не совпадает';return}S.lock.pin=await sha(p);save();toast('Защита включена');draw()}
  else if(a==='chg'){S.lock.pin=null;draw()}else if(a==='off'){S.lock={pin:null,bio:false};save();draw();toast('Защита выключена')}
  else if(a==='bio'){if(!S.lock.bio){if(!NB){toast('Отпечаток доступен только в приложении на телефоне');return}try{const r=await NB.isAvailable();if(!r.isAvailable)throw 0;await NB.verifyIdentity({reason:'Включить вход по отпечатку',title:'Финансы',subtitle:'Приложите палец',negativeButtonText:'Отмена'});S.lock.bio=true}catch(e){toast('Отпечаток не настроен на телефоне или не подтверждён');return}}else S.lock.bio=false;save();b.setAttribute('aria-checked',S.lock.bio)}}});draw()}
let pinBuf='',hiddenAt=0;
function showLock(){if(!S.lock.pin)return;pinBuf='';const L=$('#lock');L.hidden=false;
 const draw=()=>{L.innerHTML=`<img src="icon.png" alt=""><p style="font-weight:700;font-size:18px">Введите PIN</p><div class="dots">${[0,1,2,3].map(k=>`<i class="${k<pinBuf.length?'f':''}"></i>`).join('')}${pinBuf.length>4?'<i class="f"></i>'.repeat(pinBuf.length-4):''}</div><div class="pad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-n="${n}">${n}</button>`).join('')}<button type="button" data-n="bio" aria-label="Отпечаток">${S.lock.bio&&NB?ic('finger'):''}</button><button type="button" data-n="0">0</button><button type="button" data-n="del" aria-label="Стереть">${ic('cl')}</button></div>`};
 draw();
 L.onclick=async e=>{const b=e.target.closest('[data-n]');if(!b)return;const n=b.dataset.n;if(n==='bio')return bio();if(n==='del')pinBuf=pinBuf.slice(0,-1);else if(pinBuf.length<6)pinBuf+=n;draw();
  if(pinBuf.length>=4&&await sha(pinBuf)===S.lock.pin){L.hidden=true;pinBuf=''}else if(pinBuf.length===6){L.querySelector('.dots').classList.add('shake');setTimeout(()=>{pinBuf='';draw()},400)}};
 const bio=async()=>{if(!(S.lock.bio&&NB))return;try{await NB.verifyIdentity({reason:'Вход в «Финансы»',title:'Финансы',subtitle:'Приложите палец',negativeButtonText:'Ввести PIN'});L.hidden=true}catch(e){}};
 bio()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else{if(hiddenAt&&Date.now()-hiddenAt>60000)showLock();applyRecur();render();flush();remind();if(S.bk.day!==today())autoBackup().catch(()=>{})}});

/* напоминание */
const LN=P.LocalNotifications;
async function remind(){if(!LN)return;try{const ids=[...Array(14)].map((_,k)=>({id:1000+k})).concat([{id:3000}]);await LN.cancel({notifications:ids});if(!S.remind.on&&!S.week.on)return;
 let p=await LN.checkPermissions();if(p.display!=='granted')p=await LN.requestPermissions();if(p.display!=='granted')return;
 if(LN.createChannel)await LN.createChannel({id:'remind2',name:'Напоминания',description:'Вечернее напоминание внести расходы',importance:4,sound:'reminder.wav',vibration:true,visibility:1}).catch(()=>{});
 const [hh,mm]=S.remind.time.split(':').map(Number),now=new Date(),list=[];
 for(let k=0;k<14&&S.remind.on;k++){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+k,hh,mm);if(d<=now||(k===0&&S.items.some(i=>i.date===today())))continue;list.push({id:1000+k,title:'Финансы',body:'Сегодня ещё ничего не записано. Внесите расходы за день',schedule:{at:d,allowWhileIdle:true},smallIcon:'ic_stat_leaf',iconColor:'#50B892',channelId:'remind2',sound:'reminder.wav'})}
 if(S.week.on){const [wh,wm]=(S.week.time||'19:00').split(':').map(Number),T=today(),wd=new Date();const sun=new Date(wd.getFullYear(),wd.getMonth(),wd.getDate()+((7-wd.getDay())%7),wh,wm);if(sun<=wd)sun.setDate(sun.getDate()+7);const w=monOf(iso(sun));
  const body=weekText(w)||'Посмотрите, куда ушли деньги за неделю';list.push({id:3000,title:'Итоги недели',body,schedule:{at:sun,allowWhileIdle:true},smallIcon:'ic_stat_leaf',iconColor:'#50B892',channelId:'remind2',sound:'reminder.wav',extra:{week:w}})}
 if(list.length)await LN.schedule({notifications:list})}catch(e){logErr('remind: '+(e.message||e))}}
if(LN)LN.addListener('localNotificationActionPerformed',a=>{const x=a&&a.notification&&a.notification.extra;if(x&&x.week)setTimeout(()=>{view='list';render();openWeek(x.week)},400)});
function openRemind(){const draw=()=>openSheet(`<h2>Напоминания</h2>
 <section class="sec gl" style="margin-top:6px"><div class="tg"><span><b>Вечернее напоминание</b><br><small class="sub">если за день ничего не записано</small></span>${sw('on',S.remind.on)}</div><button type="button" class="fld selb" data-a="rt">${ic('bell')}<span>в ${esc(S.remind.time)}</span></button></section>
 <section class="sec gl"><div class="tg"><span><b>Итоги недели</b><br><small class="sub">уведомление в воскресенье, по нажатию — подробно за неделю</small></span>${sw('wk',S.week.on)}</div><button type="button" class="fld selb" data-a="wt">${ic('cal')}<span>в воскресенье в ${esc(S.week.time)}</span></button></section>
 ${LN?'':'<p class="sub" style="margin-top:10px">Уведомления работают в приложении на телефоне.</p>'}`,{click(a,b){
  if(a==='on'){S.remind.on=!S.remind.on;save();remind();renderSet();draw()}else if(a==='wk'){S.week.on=!S.week.on;save();remind();renderSet();draw()}
  else if(a==='rt')timePick({title:'Время напоминания',value:S.remind.time,onPick:v=>{S.remind.time=v;save();remind();renderSet();draw()}});
  else if(a==='wt')timePick({title:'Время итогов недели',value:S.week.time,onPick:v=>{S.week.time=v;save();remind();renderSet();draw()}})}});draw()}

/* звуки */
function openSnd(){const draw=()=>openSheet(`<h2>Звуки и вибрация</h2><div class="tg"><span>Звуки<br><small class="sub">доход, расход, сигналы лимитов</small></span>${sw('on',S.snd.on)}</div><div class="tg"><span>Вибрация</span>${sw('vib',S.snd.vib)}</div>
 <p class="lab">Громкость: ${Math.round(S.snd.vol*100)}%</p><input class="rng" type="range" id="svol" min="0.05" max="1" step="0.05" value="${S.snd.vol}" aria-label="Громкость">
 <p class="lab">Звук дохода</p><div class="chips">${[['cash','Касса «ка-чинг»'],['coin','Звон монет']].map(([k,n])=>`<button type="button" data-a="inc" data-v="${k}" aria-pressed="${S.snd.inc===k}">${n}</button>`).join('')}</div>
 <p class="lab">Послушать</p><div class="chips">${[[S.snd.inc,'Доход'],['tap','Расход'],['warn','80% лимита'],['alarm','Лимит превышен']].map(([k,n])=>`<button type="button" data-a="pl" data-v="${k}">${n}</button>`).join('')}</div>
 <p class="sub" style="margin-top:12px">Громкость вечернего напоминания задаётся громкостью уведомлений телефона.</p>`,{
 input(e){if(e.target.id==='svol'){S.snd.vol=+e.target.value;e.target.previousElementSibling.textContent=`Громкость: ${Math.round(S.snd.vol*100)}%`;save()}},
 change(e){if(e.target.id==='svol'){const was=S.snd.on;S.snd.on=true;play(S.snd.inc);S.snd.on=was}},
 click(a,b){
  if(a==='on'||a==='vib'){S.snd[a]=!S.snd[a];save();renderSet();draw()}
  else if(a==='inc'){S.snd.inc=b.dataset.v;save();draw();const was=S.snd.on;S.snd.on=true;play(S.snd.inc);S.snd.on=was}
  else if(a==='pl'){const was=S.snd.on;S.snd.on=true;play(b.dataset.v);S.snd.on=was;vib(b.dataset.v==='alarm'?[90,120,90]:30)}}});draw()}

/* данные */
function openData(){const ne=errList().length;openSheet(`<h2>Данные и копии</h2><p class="lab" style="margin-top:0">Записей: ${S.items.length}. Хранятся на этом телефоне${S.url?' и в вашей Google Таблице':''}.</p>
 <button type="button" class="btn wide" data-a="bk">${ic('cloud')} Резервные копии</button>
 ${S.url?'<button type="button" class="btn wide" data-a="pull">Загрузить всё из Google Таблицы</button>':''}
 <button type="button" class="btn ghost wide" data-a="csv">Экспорт в CSV</button><div id="csvwrap"></div>
 ${S.items.some(i=>i.sample)?'<button type="button" class="btn ghost wide" data-a="nos">Удалить пример данных</button>':''}
 <button type="button" class="btn red wide" data-a="all">Удалить все записи с телефона</button>
 <h3 style="margin-top:22px">Журнал ошибок</h3><p class="sub">${ne?`Записано ошибок: ${ne}. Скопируйте отчёт и пришлите его в чат с Claude.`:'Ошибок нет.'}</p>${ne?'<div class="act"><button type="button" class="btn ghost" data-a="errc">Скопировать отчёт</button><button type="button" class="btn ghost" data-a="errx">Очистить</button></div>':''}`,{async click(a){
  if(a==='bk')return openBackups();
  if(a==='errc'){const txt=`Финансы ${window.APP_VER||'preview'} · ${navigator.userAgent}\nЗаписей: ${S.items.length}, очередь: ${S.queue.length}\n`+errList().map(e=>`[${e.t} v${e.v}] ${e.m}\n${e.s}`).join('\n\n');navigator.clipboard.writeText(txt).then(()=>toast('Отчёт скопирован, вставьте его в чат'),()=>toast('Не удалось скопировать'));return}
  if(a==='errx'){localStorage.removeItem(ERRK);openData();return}
  if(a==='csv')$('#csvwrap').innerHTML=csvBox(sortD(S.items).reverse());
  else if(a==='pull')pull(true);
  else if(a==='nos'){S.items=S.items.filter(i=>!i.sample);save();render();openData();toast('Пример данных удалён')}
  else if(a==='all'&&await ask('<p>Удалить все записи с телефона?</p><p class="sub">В Google Таблице они останутся.</p>',[{t:'Отмена',v:false,cls:'ghost'},{t:'Удалить',v:true,cls:'red'}])){S.items=[];S.queue=S.queue.filter(x=>x.op==='cats');save();render();openData();toast('Записи удалены')}}})}

/* ---------- накопления: НЗ и цели-копилки ---------- */
const PLACE={env:'отдельно наличными',card:'на карте'};
const potName=pot=>pot==='nz'?'НЗ':(S.goals.find(g=>g.id===pot)||{}).name||'Цель';
const persInc=ym=>sum(S.items.filter(i=>i.book==='p'&&i.type==='inc'&&i.cat!==CORR&&i.date.startsWith(ym)));
const nzTarget=ym=>r2(persInc(ym)*(S.savCfg.pct||0)/100);
const nzIn=ym=>r2(S.mov.filter(m=>m.kind==='sin'&&m.pot==='nz'&&m.date.startsWith(ym)).reduce((t,m)=>t+m.amt,0));
function nzStatus(ym){const T=nzTarget(ym),d=nzIn(ym);return {T,d,st:T<=0?(d>0?'ok':'none'):d>=T-0.005?'ok':d>0?'part':'none'}}
function nzStreak(){let n=0,m=curYM();if(nzStatus(m).st!=='ok')m=addM(m,-1);for(let k=0;k<120;k++){const x=nzStatus(m);if(x.st==='ok'&&(x.T>0||x.d>0)){n++;m=addM(m,-1)}else break}return n}
const tick=(st)=>st==='ok'?`<svg class="i tk draw" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>`:st==='part'?`<span class="half"></span>`:`<span class="miss"></span>`;
function openSavings(){
 const nz=potBal('nz'),env=potBal('nz','env'),card=potBal('nz','card'),cm=curYM(),cs=nzStatus(cm),strk=nzStreak();
 const months=[...Array(12)].map((_,k)=>addM(cm,-k)).filter(m=>persInc(m)>0||nzIn(m)>0);
 const hist=[...S.mov.filter(m=>m.pot),...S.items.filter(i=>i.sav).map(i=>({id:i.id,date:i.date,ts:i.ts,kind:'sout',pot:i.sav,amt:i.amt,note:i.note,item:i.id}))].sort((a,b)=>b.date.localeCompare(a.date)||b.ts-a.ts).slice(0,20);
 openSheet(`<h2>Накопления</h2>
 <section class="sec gl" style="margin-top:6px"><div class="bl"><span>${ic('piggy')} <b>НЗ — на чёрный день</b></span></div><p class="big">${fmt(nz)}</p><p class="sub">${env?`отдельно наличными ${fmt0(env)}`:''}${env&&card?' · ':''}${card?`на карте ${fmt0(card)}`:''}${!env&&!card?'пока пусто':''}</p>
 <div class="act" style="margin-top:12px"><button type="button" class="btn" data-a="in" data-v="nz">${ic('plus')} Отложил</button><button type="button" class="btn ghost" data-a="back" data-v="nz">Вернуть в кошелёк</button></div>
 <p class="sub" style="margin-top:8px">Потратить из НЗ: при вводе расхода выберите способ оплаты ${ic('piggy')} «НЗ».</p></section>
 <section class="sec gl"><div class="bl"><b>Цель месяца</b><button type="button" class="chip-s" data-a="pct">${S.savCfg.pct}% от личных доходов ${ic('edit')}</button></div>
 <div class="bl" style="margin-top:8px"><span>${esc(mName(cm))}</span><b>${fmt0(cs.d)} из ${fmt0(cs.T)}</b></div><div class="tr"><i class="inc" style="width:${cs.T?Math.min(100,cs.d/cs.T*100).toFixed(1):cs.d?100:0}%"></i></div>
 <p class="sub" style="margin-top:6px">${cs.T<=0?'В этом месяце личных доходов пока нет.':cs.st==='ok'?'Цель месяца выполнена.':`Осталось отложить ${fmt0(cs.T-cs.d)}.`}${strk?` Серия: ${strk} мес. подряд.`:''}</p>
 ${cs.T>0&&cs.st!=='ok'?`<button type="button" class="btn ghost wide" data-a="rest">Отложить оставшиеся ${fmt0(cs.T-cs.d)}</button>`:''}
 <div class="mlist">${months.map(m=>{const x=nzStatus(m);return `<div class="mrow">${tick(x.st)}<span>${esc(mName(m))}</span><b>${fmt0(x.d)} / ${fmt0(x.T)}</b></div>`}).join('')}</div></section>
 <section class="sec gl"><h2>Цели-копилки</h2>${S.goals.filter(g=>!g.done).map(g=>{const b=potBal(g.id),p=g.target?Math.min(1,b/g.target):0;return `<button type="button" class="goal" data-a="goal" data-v="${g.id}">${icBox(g)}<span class="b"><span class="bl"><b>${esc(g.name)}</b><b>${fmt0(b)} / ${fmt0(g.target)}</b></span><span class="tr"><i class="inc" style="width:${(p*100).toFixed(1)}%"></i></span></span></button>`}).join('')||'<p class="h" style="margin-top:0">Целей пока нет. Например «Новый принтер, 400 €».</p>'}
 <button type="button" class="btn ghost wide" data-a="ng">${ic('plus')} Новая цель</button>${S.goals.some(g=>g.done)?`<p class="sub" style="margin-top:10px">Достигнуто: ${S.goals.filter(g=>g.done).map(g=>esc(g.name)).join(', ')}</p>`:''}</section>
 ${hist.length?`<section class="sec gl"><h2>История</h2><p class="sub" style="margin:-4px 0 6px">Нажмите на запись, чтобы изменить или удалить.</p>${hist.map(m=>`<button type="button" class="bl hrow hbtn" data-a="h" data-v="${m.item?'i:'+m.item:'m:'+m.id}"><span>${esc(fmtDateS(m.date))} · ${esc(potName(m.pot))} · ${m.kind==='sin'?'отложил'+(m.pay==='before'?' (уже было)':m.pay?' из '+(m.pay==='Карта'?'карты':'наличных'):''):m.kind==='sout'?'потратил':'вернул в кошелёк'}${m.note?' · '+esc(m.note):''}</span><b class="${m.kind==='sin'?'pos':''}">${m.kind==='sin'?'+':'−'}${fmt(m.amt)}</b></button>`).join('')}</section>`:''}
 <p class="sub" style="margin-top:12px">Эти деньги не входят в итоги месяца. На главном экране они видны только мелко под кошельками.</p>`,{click(a,b){
  if(a==='h'){const [t,id]=b.dataset.v.split(':');if(t==='i')return openEntry(S.items.find(i=>i.id===id));return movEdit(id)}
  if(a==='in'||a==='out'||a==='back')savForm(a,b.dataset.v);
  else if(a==='rest')savForm('in','nz',r2(cs.T-cs.d));
  else if(a==='pct')listPick({title:'Сколько откладывать от личных доходов',grid:true,value:S.savCfg.pct,items:[3,5,10,15,20,25,30,40,50].map(v=>({v,l:v+'%'})),onPick:v=>{S.savCfg.pct=+v;save();openSavings()}});
  else if(a==='goal')openGoal(b.dataset.v);else if(a==='ng')editGoal()}});
}
const SAV_OPTS=[['cash','cash','Отложил наличные','из кошелька «Наличные» в отдельный конверт'],['cardenv','atm','Снял с карты в конверт','с карты в отдельные наличные'],['card','card','Оставил на карте','деньги на карте, просто помечаются как отложенные']];
function savForm(kind,pot,preset,edit){
 const goal=pot!=='nz';let opt='cash',bplace='env',cat='',date=today();
 if(edit){opt=edit.pay==='before'?'before':edit.pay==='Карта'?(edit.place==='card'?'card':'cardenv'):'cash';bplace=edit.place;date=edit.date;preset=edit.amt}
 const own=pl=>edit&&edit.kind!=='sin'&&edit.place===pl?edit.amt:0;
 const avail=pl=>r2(potBal(pot,pl)+own(pl));let place=kind==='in'?'env':avail('env')>0?'env':'card';
 const title={in:`Отложить: ${potName(pot)}`,out:`Потратил из: ${potName(pot)}`,back:`Вернуть в кошелёк: ${potName(pot)}`}[kind];
 const draw=()=>{if(kind==='out'&&!cat)cat=cats('p','exp').find(c=>!c.h)?.n||'';
  const src=opt==='cash'?'Наличные':opt==='before'?'before':'Карта';if(kind==='in')place=opt==='card'?'card':opt==='before'?bplace:'env';
  openSheet(`<h2>${esc(edit?'Изменить запись':title)}</h2><label class="f">Сумма, ${CS}<input class="fld" id="sa" inputmode="decimal" placeholder="0,00" value="${preset?String(preset).replace('.',','):''}"></label><p class="err" id="se"></p>
  ${kind==='in'?`<div class="sopts">${SAV_OPTS.map(([k,i,t,d])=>`<button type="button" class="sopt" data-a="opt" data-v="${k}" aria-pressed="${opt===k}">${ic(i==='atm'?'card':i)}<span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>
   <button type="button" class="sbefore" data-a="opt" data-v="before" aria-pressed="${opt==='before'}">${ic('box')} Уже было отложено — кошельки не трогать</button>
   ${opt==='before'?`<p class="lab">Где лежат</p><div class="chips">${['env','card'].map(pl=>`<button type="button" data-a="bpl" data-v="${pl}" aria-pressed="${pl===bplace}">${ic(pl==='card'?'card':'cash')}${pl==='env'?'Отдельно наличными':'На карте'}</button>`).join('')}</div>`:''}`
  :`<p class="lab">Откуда</p><div class="chips">${['env','card'].map(pl=>`<button type="button" data-a="pl" data-v="${pl}" aria-pressed="${pl===place}">${ic(pl==='card'?'card':'cash')}${pl==='env'?'Отдельно наличными':'На карте'} · ${fmt0(avail(pl))}</button>`).join('')}</div>`}
  ${kind==='out'?`<label class="f">На что</label><button type="button" class="fld selb" data-a="cat">${icBox(catObj('p','exp',cat),'ic sm')}<span>${esc(cat)}</span></button><label class="f">Комментарий<input class="fld" id="sn" placeholder="Например, ремонт машины"></label>`:''}
  <label class="f">Дата</label><div id="sdw">${dateBtn('date',date)}</div>
  <p class="sub" id="sprev" style="margin-top:10px"></p>
  <div class="act">${edit?'<button type="button" class="btn red" data-a="del">Удалить</button>':'<button type="button" class="btn ghost" data-a="cancel">Назад</button>'}<button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{input(e){if(e.target.id==='sa')prev()},click(a,b){
   if(a==='opt'){opt=b.dataset.v;keepAmt();draw()}else if(a==='bpl'){bplace=b.dataset.v;keepAmt();draw()}else if(a==='pl'){place=b.dataset.v;keepAmt();draw()}
   else if(a==='cat'){keepAmt();catPick({book:'p',type:'exp',value:cat,onPick:v=>{cat=v;draw()}})}
   else if(a==='date')calPick({value:date,onPick:d=>{date=d;$('#sdw').innerHTML=dateBtn('date',d)}});
   else if(a==='cancel')goal?openGoal(pot):openSavings();
   else if(a==='del'){const m=edit;if(movLocked(m))return;delMov(m.id);save();render();toast('Удалено',()=>{addMov(m);save();render()});goal?openGoal(pot):openSavings()}
   else if(a==='ok'){const v=r2(parseAmt($('#sa').value));if(!(v>0)){$('#se').textContent='Введите сумму';return}
    if(kind!=='in'&&v>avail(place)+0.005){$('#se').textContent=`Там только ${fmt(avail(place))}`;return}
    if(kind==='out'){const note=($('#sn')&&$('#sn').value.trim())||'';const it={id:newId(),ts:Date.now(),book:'p',type:pot==='nz'?'exp':'pot',amt:v,cat,pay:place==='card'?'Карта':'Наличные',date,note:(note?note+' · ':'')+'из '+(pot==='nz'?'НЗ':'копилки «'+potName(pot)+'»'),sav:pot};if(place==='env')it.savEnv=true;if(S.shared){it.by=S.me||'';it.shared=1}S.items.push(it);enqueue('upsert',it);const gd=S.goals.find(x=>x.id===pot);if(gd&&potBal(pot)<=0.005&&potIn(pot)>=gd.target-0.005)gd.done=true;save();render();vib(12);
     toast('Записано',()=>{S.items=S.items.filter(i=>i.id!==it.id);enqueue('delete',it);if(gd)gd.done=false;save();render()});return goal?openGoal(pot):openSavings()}
    const m={id:edit?edit.id:newId(),ts:edit?edit.ts:Date.now(),date,kind:kind==='in'?'sin':'sback',pot,place,amt:v};
    if(kind==='in')m.pay=src;
    if(edit){if(goal&&edit.kind==='sin'){const pl=edit.place,left=potBal(pot,pl)-edit.amt+(place===pl?v:0);if(left<-0.005){$('#se').textContent='Столько из копилки уже потрачено или возвращено';return}}const k=S.mov.findIndex(x=>x.id===edit.id);S.mov[k]=m;enqueue('mupsert',m);mirrorMov(m)}else addMov(m);save();render();
    if(kind==='in'&&!edit){play(S.snd.inc);vib([20,60,20]);piggyDrop();const g=S.goals.find(x=>x.id===pot);if(g&&!g.celebrated&&potBal(pot)>=g.target){g.celebrated=true;save();confetti();toast(`Цель «${g.name}» собрана!`,null,5000)}else toast('Отложено',()=>{delMov(m.id);save();render();goal?openGoal(pot):openSavings()})}
    else{play('tap');vib(12);toast(edit?'Изменено':'Готово',edit?null:()=>{delMov(m.id);save();render();goal?openGoal(pot):openSavings()})}
    goal?openGoal(pot):openSavings()}}});
  prev()};
 const prev=()=>{const e=$('#sprev');if(!e)return;const v=r2(parseAmt(($('#sa')||{}).value||''))||0;let t='';
  if(kind==='in'){const src=opt==='cash'?'Наличные':opt==='before'?'':'Карта',w=src?walletBal('p',src):null;
   t=opt==='card'?'Деньги остаются на карте, но помечаются как отложенные.':opt==='before'?'Кошельки не меняются: деньги уже лежали отдельно.':w!==null?`${src}: ${fmt(w)} → ${fmt(r2(w-v+(edit&&edit.pay===src?edit.amt:0)))}`:`Сумма вычтется из кошелька «${src}». Кошельки пока не настроены — настройте их на главном экране, чтобы видеть остаток.`}
  else if(kind==='out')t=pot==='nz'?'Запишется как обычный расход с пометкой «из накоплений».':'Запишется с пометкой «из копилки». В расходы второй раз не войдёт: взносы уже посчитаны как «Накопления».';
  else {const w=walletBal('p','Наличные');t=place==='env'?(w!==null?`Наличные: ${fmt(w)} → ${fmt(r2(w+v))}`:'Деньги вернутся в кошелёк «Наличные».'):'Деньги на карте просто перестанут считаться отложенными.'}
  e.textContent=t};
 const keepAmt=()=>{const e=$('#sa');if(e)preset=e.value.replace(',','.')};
 draw()}
function movEdit(id){const m=S.mov.find(x=>x.id===id);if(!m)return;savForm(m.kind==='sin'?'in':'back',m.pot,m.amt,m)}
function openGoal(id){const g=S.goals.find(x=>x.id===id);if(!g)return openSavings();const b=potBal(id),p=g.target?Math.min(1,b/g.target):0;
 openSheet(`<div class="wm">${ic(g.i)}</div><h2>${esc(g.name)}</h2><p class="big">${fmt(b)}</p><p class="sub">из ${fmt(g.target)} · ${Math.round(p*100)}%${b<g.target?` · осталось ${fmt0(g.target-b)}`:''}</p><div class="tr" style="height:12px;margin-top:10px"><i class="inc" style="width:${(p*100).toFixed(1)}%"></i></div>
 <div class="act" style="flex-wrap:wrap"><button type="button" class="btn" data-a="in">${ic('plus')} Отложил</button><button type="button" class="btn ghost" data-a="back">Вернуть в кошелёк</button></div>
 <button type="button" class="btn wide" data-a="buy" style="background:var(--amb);color:#2b1400">${ic('cart')} Купил — записать покупку</button>
 <div class="act"><button type="button" class="btn ghost" data-a="edit">Изменить</button><button type="button" class="btn red" data-a="del">Удалить</button></div>
 <button type="button" class="btn ghost wide" data-a="all">← Все накопления</button>`,{async click(a){
  if(a==='in')savForm('in',id);else if(a==='back')savForm('back',id);else if(a==='buy'){if(b<=0){toast('В копилке пока пусто');return}savForm('out',id,b)}
  else if(a==='edit')editGoal(id);else if(a==='all')openSavings();
  else if(a==='del'){if(b>0.005&&!await ask(`<p>В копилке ${fmt(b)}.</p><p class="sub">При удалении эти деньги вернутся в кошелёк.</p>`,[{t:'Отмена',v:false,cls:'ghost'},{t:'Удалить',v:true,cls:'red'}]))return;
   for(const pl of ['env','card']){const v=potBal(id,pl);if(v>0)addMov({id:newId(),ts:Date.now(),date:today(),kind:'sback',pot:id,place:pl,amt:v})}
   S.goals=S.goals.filter(x=>x.id!==id);save();render();openSavings();toast('Цель удалена')}}},g.c)}
function editGoal(id){const old=S.goals.find(x=>x.id===id);const G=old?{...old}:{id:'G'+Date.now().toString(36),name:'',target:'',i:'target',c:COLS[S.goals.length%COLS.length],created:today()};
 const draw=()=>openSheet(`<div class="wm">${ic(G.i)}</div><h2>${old?'Изменить цель':'Новая цель'}</h2><label class="f">Название<input class="fld" id="gn" value="${esc(G.name)}" placeholder="Например, новый принтер"></label><label class="f">Сколько нужно, ${CS}<input class="fld" id="gt" inputmode="decimal" value="${G.target?String(G.target).replace('.',','):''}" placeholder="400"></label><p class="err" id="ge"></p>
 <p class="lab">Значок</p><div class="icg">${['target','printer','car','plane','home','phone','gift','game','bag','heart','book','coins','laptop','tv','headph','camera','watch','washer','bike','scooter','sofa','roller','wrench','key','ski','tent','beach','guitar','dumbbell','ticket','shirt','shoe','ring','grad','tooth','paw','baby','wedding'].map(i=>`<button type="button" data-a="i" data-v="${i}" aria-pressed="${i===G.i}">${ic(i)}</button>`).join('')}</div>
 <p class="lab">Цвет</p><div class="clg">${COLS.map(c=>`<button type="button" data-a="c" data-v="${c}" aria-pressed="${c===G.c}" style="background:${c}" aria-label="Цвет"></button>`).join('')}</div>
 <div class="tg"><span>Показывать на главном<br><small class="sub">полоска под кошельками; до трёх целей, сменяются по очереди</small></span>${sw('pin',pinOn(G))}</div>
 <div class="act"><button type="button" class="btn ghost" data-a="back">Назад</button><button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click(a,b){
  const keep=()=>{G.name=$('#gn').value;G.target=$('#gt').value};
  if(a==='pin'){keep();const on=!pinOn(G);if(on&&stripGoals().filter(g=>g.id!==G.id).length>=PINMAX){toast('На главном уже 3 цели. Сначала уберите одну: '+stripGoals().map(g=>'«'+g.name+'»').join(', '),null,6000);return}G.pin=on;b.setAttribute('aria-checked',G.pin);return}
  if(a==='i'||a==='c'){keep();G[a]=b.dataset.v;draw()}else if(a==='back')old?openGoal(id):openSavings();
  else if(a==='ok'){keep();const t=r2(parseAmt(G.target));if(!G.name.trim()||!(t>0)){$('#ge').textContent='Укажите название и сумму';return}G.name=G.name.trim();G.target=t;if(G.pin!=null){const ids=stripGoals().map(g=>g.id).filter(x=>x!==G.id);S.ui.goalPins=G.pin?[...ids,G.id].slice(0,PINMAX):ids}delete G.pin;if(old){Object.assign(old,G);if(potBal(old.id)<t)old.celebrated=false;mirrorPot(old.id)}else S.goals.push(G);save();render();openGoal(G.id)}}},G.c);
 draw()}

/* ---------- долги ---------- */
function debtFirst(d){const m=S.mov.filter(x=>x.debt===d.id&&(x.kind==='dgive'||x.kind==='dtake')).map(x=>x.date).sort();return m[0]||d.created||''}
function debtSub(d,short){const f=debtFirst(d),late=d.dir==='me'&&d.due&&d.due<today()&&debtBal(d)>0.005;
 return [f?(d.dir==='they'?'дал ':'взял ')+esc(fmtDateS(f)):'',d.dir==='me'&&d.due?`<span class="${late?'late':''}">${short?'до ':late?'просрочено, вернуть до ':'вернуть до '}${esc(fmtDateS(d.due))}</span>`:'',d.note&&!short?esc(d.note):''].filter(Boolean).join(' · ')}
function openDebts(){const act=S.debts.filter(d=>debtBal(d)>0.005),closed=S.debts.filter(d=>debtBal(d)<=0.005);
 const they=act.filter(d=>d.dir==='they').sort((a,b)=>debtFirst(a)<debtFirst(b)?-1:1),me=act.filter(d=>d.dir==='me').sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1);
 const rowD=d=>`<button type="button" class="li" data-a="d" data-v="${d.id}"><span class="ic" style="background:${d.dir==='they'?'#50B892':'#D9822B'}">${ic('handshake')}</span><span class="tx"><b>${esc(d.name)}</b><small>${debtSub(d,1)}</small></span><span class="am ${d.dir==='they'?'inc':''}">${fmt(debtBal(d))}</span></button>`;
 openSheet(`<h2>Долги</h2><div class="kpis" style="grid-template-columns:1fr 1fr"><div><small>Мне должны</small><b style="color:var(--pos)">${fmt0(they.reduce((t,d)=>t+debtBal(d),0))}</b></div><div><small>Я должен</small><b style="color:var(--neg)">${fmt0(me.reduce((t,d)=>t+debtBal(d),0))}</b></div></div>
 ${they.length?`<h3>Мне должны</h3><div class="lst">${they.map(rowD).join('')}</div>`:''}${me.length?`<h3>Я должен</h3><div class="lst">${me.map(rowD).join('')}</div>`:''}
 ${!act.length?'<p class="h">Долгов нет.</p>':''}
 <div class="act"><button type="button" class="btn" data-a="nt">Дал в долг</button><button type="button" class="btn ghost" data-a="nm">Взял в долг</button></div>
 ${closed.length?`<p class="sub" style="margin-top:12px">Закрытые: ${closed.map(d=>esc(d.name)).join(', ')}</p><button type="button" class="btn ghost wide" data-a="clr">Убрать закрытые</button>`:''}
 <p class="sub" style="margin-top:12px">Долги не считаются расходами и доходами, но меняют остаток кошелька.</p>`,{click(a,b){
  if(a==='d')openDebt(b.dataset.v);else if(a==='nt'||a==='nm')debtForm(null,a==='nt'?'they':'me');
  else if(a==='clr'){const ids=new Set(closed.map(d=>d.id));S.debts=S.debts.filter(d=>!ids.has(d.id));save();openDebts()}}})}
function debtForm(id,dir,kind){const d=id?S.debts.find(x=>x.id===id):null;dir=d?d.dir:dir;kind=kind||(dir==='they'?'dgive':'dtake');let pay='Наличные',dt=today(),due=d?d.due||'':'';
 const T={dgive:'Дал в долг',dtake:'Взял в долг',dret:'Мне вернули',drepay:'Я отдал'}[kind];
 const draw=()=>openSheet(`<h2>${T}${d?' · '+esc(d.name):''}</h2>${d?'':`<label class="f">${dir==='they'?'Кому':'У кого'}<input class="fld" id="dn" placeholder="Например, Саша"></label>`}
 <label class="f">Сумма, ${CS}<input class="fld" id="da2" inputmode="decimal" placeholder="0,00" ${d&&(kind==='dret'||kind==='drepay')?`value="${String(debtBal(d)).replace('.',',')}"`:''}></label>
 ${d?'':'<label class="f">Заметка<input class="fld" id="dno" placeholder="необязательно"></label>'}
 <label class="f">${{dgive:'Когда дал',dtake:'Когда взял',dret:'Когда вернули',drepay:'Когда отдал'}[kind]}</label><div id="ddw">${dateBtn('dt',dt)}</div>
 ${kind==='dtake'?`<label class="f">Вернуть до <span class="sub">— необязательно</span></label><div id="duw" class="duw">${dateBtn('due',due,'Без срока')}${due?'<button type="button" class="btn ghost" data-a="nodue">Убрать</button>':''}</div>`:''}
 <p class="lab">${kind==='dgive'||kind==='drepay'?'Откуда деньги':'Куда пришли'}</p><div class="chips">${PAYS.map((p,k)=>`<button type="button" data-a="p" data-v="${p}" aria-pressed="${p===pay}">${ic(k?'card':'cash')}${p}</button>`).join('')}</div><p class="err" id="de"></p>
 <div class="act"><button type="button" class="btn ghost" data-a="back">Назад</button><button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click(a,b){
  const keep=f=>{const v=$('#da2').value,n=$('#dn')&&$('#dn').value,o=$('#dno')&&$('#dno').value;f();draw();$('#da2').value=v;if(n&&$('#dn'))$('#dn').value=n;if(o&&$('#dno'))$('#dno').value=o};
  if(a==='p')keep(()=>pay=b.dataset.v);
  else if(a==='dt')calPick({value:dt,title:'Дата',onPick:v=>{dt=v;$('#ddw').innerHTML=dateBtn('dt',dt)}});
  else if(a==='due')calPick({value:due||dt,title:'Вернуть до',onPick:v=>keep(()=>due=v)});
  else if(a==='nodue')keep(()=>due='');
  else if(a==='back')d?openDebt(id):openDebts();
  else if(a==='ok'){const v=r2(parseAmt($('#da2').value));let dd=d;if(!dd){const n=$('#dn').value.trim();if(!n){$('#de').textContent='Укажите имя';return}dd={id:'D'+Date.now().toString(36),name:n,dir,note:$('#dno').value.trim(),created:dt};}
   if(!(v>0)){$('#de').textContent='Введите сумму';return}if((kind==='dret'||kind==='drepay')&&v>debtBal(dd)+0.005){$('#de').textContent=`Осталось только ${fmt(debtBal(dd))}`;return}
   if(kind==='dtake')dd.due=due||undefined;if(!dd.created||dt<dd.created)dd.created=dt;
   const isNew=!d;if(isNew)S.debts.push(dd);const m={id:newId(),ts:Date.now(),date:dt,kind,debt:dd.id,pay,amt:v};addMov(m);save();render();vib(15);
   toast(debtBal(dd)<=0.005?'Долг закрыт':'Сохранено',()=>{delMov(m.id);if(isNew)S.debts=S.debts.filter(x=>x.id!==dd.id);save();render();isNew?openDebts():openDebt(dd.id)});openDebt(dd.id)}}});
 draw()}
function openDebt(id){const d=S.debts.find(x=>x.id===id);if(!d)return openDebts();const bal=debtBal(d),h=S.mov.filter(m=>m.debt===id).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.ts-a.ts);
 openSheet(`<h2>${esc(d.name)}</h2><p class="sub">${d.dir==='they'?'должен мне':'я должен'} · ${debtSub(d)}</p><p class="big">${fmt(bal)}</p>
 ${d.dir==='me'&&bal>0?`<div class="duw" style="margin-bottom:10px">${dateBtn('due',d.due,'Вернуть до — без срока')}${d.due?'<button type="button" class="btn ghost" data-a="nodue">Убрать</button>':''}</div>`:''}
 <div class="act" style="flex-wrap:wrap">${bal>0?`<button type="button" class="btn" data-a="ret">${d.dir==='they'?'Вернули':'Отдал'}</button>`:''}<button type="button" class="btn ghost" data-a="more">${d.dir==='they'?'Дал ещё':'Взял ещё'}</button></div>
 <h3>История</h3>${h.map(m=>`<div class="bl hrow"><span>${esc(fmtDateS(m.date))} · ${{dgive:'дал',dtake:'взял',dret:'вернули',drepay:'отдал'}[m.kind]} · ${esc(m.pay)}</span><b>${fmt(m.amt)}</b></div>`).join('')}
 <div class="act"><button type="button" class="btn ghost" data-a="all">← Все долги</button><button type="button" class="btn red" data-a="del">Удалить</button></div>`,{async click(a){
  if(a==='due')return calPick({value:d.due||today(),title:'Вернуть до',onPick:v=>{d.due=v;save();openDebt(id)}});
  if(a==='nodue'){delete d.due;save();return openDebt(id)}
  if(a==='ret')debtForm(id,null,d.dir==='they'?'dret':'drepay');else if(a==='more')debtForm(id,null,d.dir==='they'?'dgive':'dtake');else if(a==='all')openDebts();
  else if(a==='del'&&await ask('<p>Удалить долг и всю его историю?</p><p class="sub">Кошельки пересчитаются так, будто его не было.</p>',[{t:'Отмена',v:false,cls:'ghost'},{t:'Удалить',v:true,cls:'red'}])){S.mov.filter(m=>m.debt===id).forEach(m=>delMov(m.id));S.debts=S.debts.filter(x=>x.id!==id);save();render();openDebts()}}})}

/* ---------- режим поездки ---------- */
const tripItems=id=>S.items.filter(i=>i.trip===id);
function openTrip(){const t=S.trip,past=S.trips.slice().reverse();
 let h='<h2>Поездка</h2>';
 if(t&&t.on){const a=tripItems(t.id),E=exp(a),days=Math.max(1,Math.round((new Date(today()+'T00:00')-new Date(t.start+'T00:00'))/864e5)+1);
  h+=`<section class="sec gl" style="margin-top:6px"><p class="lab2">${ic('plane')} ${t.name?esc(t.name)+' · с ':'Вы в поездке с '}${esc(fmtDate(t.start))}</p><p class="big">${fmt(E)}</p><p class="sub">${days} дн. · в среднем ${fmt0(E/days)} в день · записей: ${a.length}</p>
  <p class="h">Все новые личные записи сами попадают в эту поездку. В окне записи это можно выключить для отдельной траты.</p><button type="button" class="btn wide" data-a="end">${ic('flag')} Поездка закончилась</button><div class="act"><button type="button" class="btn ghost" data-a="ren">${ic('edit')} Название</button><button type="button" class="btn ghost" data-a="cancel">Отменить поездку</button></div></section>`}
 else h+=`<p class="lab" style="margin-top:0">Включите, когда уезжаете. Все траты попадут в общий итог поездки, а в обычных категориях останутся как есть.</p><button type="button" class="btn wide" data-a="start">${ic('plane')} Я в поездке</button>`;
 if(past.length)h+=`<h3>Прошлые поездки</h3><div class="lst">${past.map(p=>{const E=exp(tripItems(p.id));return `<button type="button" class="li" data-a="tr" data-v="${p.id}"><span class="ic" style="background:#5AA9E6">${ic('plane')}</span><span class="tx"><b>${esc(p.name)}</b><small>${esc(fmtDateS(p.start))} — ${esc(fmtDateS(p.end))}</small></span><span class="am">${fmt0(E)}</span></button>`}).join('')}</div>`;
 openSheet(h,{async click(a,b){
  if(a==='start'){S.trip={on:true,id:'T'+Date.now().toString(36),start:today()};save();render();closeSheet();toast('Поездка началась. Хорошей дороги!');vib(20)}
  else if(a==='end')endTrip();else if(a==='tr')tripReport(b.dataset.v);
  else if(a==='ren')tripName(t.name||'',n=>{S.trip.name=n;save();openTrip()},openTrip);
  else if(a==='cancel')confirmSheet('Отменить поездку?','Траты останутся в записях, просто перестанут относиться к поездке.','Отменить поездку',()=>{untrip(t.id);S.trip=null;save();render();openTrip();toast('Поездка отменена')},openTrip)}})}
function untrip(id){S.items.forEach(i=>{if(i.trip===id){delete i.trip;enqueue('upsert',i)}})}
function tripName(v,ok,back){openSheet(`<h2>Название поездки</h2><input class="fld" id="tn2" value="${esc(v)}" placeholder="Например, Отпуск в Италии"><div class="act"><button type="button" class="btn ghost" data-a="back">Назад</button><button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click(x){if(x==='back')return back();if(x==='ok'){const n=$('#tn2').value.trim();if(n)ok(n);else back()}}})}
function confirmSheet(title,text,btn,ok,back){openSheet(`<h2>${esc(title)}</h2><p class="sub">${esc(text)}</p><div class="act"><button type="button" class="btn ghost" data-a="no">Назад</button><button type="button" class="btn red" data-a="yes">${esc(btn)}</button></div>`,{click(x){if(x==='no')back();if(x==='yes')ok()}})}
function endTrip(){const t=S.trip;const def=t.name||`Поездка ${fmtDateS(t.start)}–${fmtDateS(today())}`;
 openSheet(`<h2>Как назвать поездку?</h2><label class="f">Название<input class="fld" id="tn" placeholder="${esc(def)}" value="${esc(t.name||'')}"></label><p class="sub" style="margin-top:8px">Например «Отпуск в Италии» или «Польша, май».</p><div class="act"><button type="button" class="btn ghost" data-a="back">Ещё в поездке</button><button type="button" class="btn" data-a="ok">Сохранить</button></div>`,{click(a){
  if(a==='back')return openTrip();const name=$('#tn').value.trim()||def;S.trips.push({id:t.id,name,start:t.start,end:today()});S.trip=null;save();render();tripReport(t.id);confetti(true)}})}
function tripReport(id){const p=S.trips.find(x=>x.id===id);if(!p)return;const a=tripItems(id),E=exp(a),days=Math.max(1,Math.round((new Date(p.end+'T00:00')-new Date(p.start+'T00:00'))/864e5)+1);
 const byD=[];for(let d=new Date(p.start+'T00:00');iso(d)<=p.end;d.setDate(d.getDate()+1)){const k=iso(d);byD.push([k,exp(a.filter(i=>i.date===k))])}const mx=Math.max(1,...byD.map(x=>x[1]));
 openSheet(`<h2>${esc(p.name)}</h2><p class="sub">${esc(fmtDate(p.start))} — ${esc(fmtDate(p.end))} · ${days} дн.</p><p class="big">${fmt(E)}</p><p class="sub">в среднем ${fmt(E/days)} в день · записей: ${a.length}</p>
 ${E?`<h3>По категориям</h3>${catRows(group(a.filter(i=>i.type==='exp'),'cat'),'p','exp')}<h3>По дням</h3>${byD.map(([d,v])=>`<div class="bar"><div class="bl"><span>${esc(dayName(d))}</span><b>${fmt0(v)}</b></div><div class="tr"><i style="width:${(v/mx*100).toFixed(1)}%"></i></div></div>`).join('')}`:'<p class="h">В этой поездке нет расходов.</p>'}
 <div class="act"><button type="button" class="btn ghost" data-a="ren">${ic('edit')} Название</button><button type="button" class="btn ghost" data-a="all">Все поездки</button></div><button type="button" class="btn red wide" data-a="del" style="margin-top:8px">${ic('trash')} Удалить поездку</button>`,{click(a){
  if(a==='all')openTrip();else if(a==='ren')tripName(p.name,n=>{p.name=n;save();tripReport(id)},()=>tripReport(id));
  else if(a==='del')confirmSheet(`Удалить «${p.name}»?`,'Траты останутся в записях, просто перестанут относиться к поездке.','Удалить',()=>{untrip(id);S.trips=S.trips.filter(x=>x.id!==id);save();render();openTrip();toast('Поездка удалена')},()=>tripReport(id))}})}

/* ---------- недельная сводка ---------- */
const monOf=d=>{const x=new Date(d+'T00:00');x.setDate(x.getDate()-((x.getDay()+6)%7));return iso(x)};
const addD=(d,k)=>{const x=new Date(d+'T00:00');x.setDate(x.getDate()+k);return iso(x)};
function lastWeek(){const now=new Date(),T=today(),[hh,mm]=(S.week.time||'19:00').split(':').map(Number);const m=monOf(T);if(now.getDay()===0&&(now.getHours()>hh||now.getHours()===hh&&now.getMinutes()>=mm))return m;return addD(m,-7)}
function pendingWeek(){if(!S.week.on)return'';const w=lastWeek();return !S.weeks[w]&&S.items.some(i=>i.date>=w&&i.date<=addD(w,6)&&!i.sample)?w:''}
function weekData(w,b){const end=addD(w,6),a=S.items.filter(i=>i.book===b&&i.date>=w&&i.date<=end&&whoOk(i)),E=exp(a),I=inc(a);
 const prev=[...Array(8)].map((_,k)=>addD(w,-7*(k+1))).map(s=>exp(S.items.filter(i=>i.book===b&&whoOk(i)&&i.date>=s&&i.date<=addD(s,6)))).filter(v=>v>0);
 const avg=prev.length?prev.reduce((t,v)=>t+v,0)/prev.length:0,byDay=[...Array(7)].map((_,k)=>exp(a.filter(i=>i.date===addD(w,k))));
 return {a,E,I,avg,byDay,top:group(a.filter(i=>i.type==='exp'),'cat').slice(0,5),big:a.filter(i=>i.type==='exp').sort((x,y)=>y.amt-x.amt).slice(0,3),free:byDay.filter(v=>!v).length}}
function weekText(w){const d=weekData(w,'p');if(!d.E&&!d.I)return'';return `За неделю ушло ${fmt0(d.E)}${d.avg?`, это на ${Math.abs(Math.round((d.E/d.avg-1)*100))}% ${d.E>d.avg?'больше':'меньше'} обычного`:''}.${d.top[0]?` Больше всего — ${d.top[0][0].split(/[,(]/)[0].trim().toLowerCase()}.`:''}`}
function openWeek(w){const seen=S.weeks[w];
 const sec=b=>{const d=weekData(w,b);if(!d.a.length)return'';const mx=Math.max(1,...d.byDay);
  return `<section class="sec gl rep"><h2>${BOOK[b]}</h2><div class="kpis"><div><small>Расходы</small><b>${fmt0(d.E)}</b></div><div><small>Доходы</small><b>${fmt0(d.I)}</b></div><div><small>В день</small><b>${fmt0(d.E/7)}</b></div></div>
  ${d.avg?`<p class="h">Обычная неделя — ${fmt0(d.avg)}. Эта ${d.E>d.avg?'на '+Math.round((d.E/d.avg-1)*100)+'% дороже':'на '+Math.round((1-d.E/d.avg)*100)+'% дешевле'}. Дней без трат: ${d.free}.</p>`:`<p class="h">Дней без трат: ${d.free}.</p>`}
  <div class="trend" style="--n:7;height:120px">${d.byDay.map((v,k)=>`<div class="col"><div class="pair"><i class="e" style="height:${(v/mx*100).toFixed(1)}%;width:60%;max-width:26px"></i></div><small>${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][k]}</small></div>`).join('')}</div>
  ${d.top.length?`<h3>Больше всего</h3>${catRows(d.top,b,'exp')}`:''}${d.big.length?`<h3>Крупные траты</h3>${d.big.map(i=>`<div class="bl hrow"><span>${esc(fmtDateS(i.date))} · ${esc(i.cat)}${i.note?' · '+esc(i.note):''}</span><b>${fmt(i.amt)}</b></div>`).join('')}`:''}</section>`};
 openSheet(`<h2>Неделя ${esc(fmtDateS(w))} — ${esc(fmtDateS(addD(w,6)))}</h2>${seen?`<p class="seen">${ic('check')} Просмотрено</p>`:''}${sec('p')}${sec('b')||''}${seen?'':`<button type="button" class="btn wide" data-a="ok">${ic('check')} Посмотрел</button>`}`,{click(a){if(a==='ok'){S.weeks[w]=new Date().toISOString();save();closeSheet();render();vib(15);toast('Отмечено')}}})}

/* ---------- резервные копии ---------- */
const bkState=()=>{const c=JSON.parse(JSON.stringify(S));c.items.forEach(i=>{delete i.photo});delete c.queue;return c};
const bkName=why=>{const d=new Date();return `Финансы ${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}${why?' ('+why+')':''}.json`};
async function localBackups(){if(!(FS&&NATIVE))return[];try{const r=await FS.readdir({path:'backups',directory:DIR});return (r.files||[]).map(f=>typeof f==='string'?f:f.name).filter(n=>n.endsWith('.json')).sort().reverse()}catch(e){return[]}}
async function doBackup(why,quiet){const data=JSON.stringify({app:'moi-finansy',ver:window.APP_VER||'preview',at:new Date().toISOString(),state:bkState()}),name=bkName(why);let where=[];
 if(FS&&NATIVE){try{await fsWrite('backups/'+name,data);where.push('телефон');const l=await localBackups();for(const old of l.slice(5))await fsDel('backups/'+old)}catch(e){logErr('Копия на телефон: '+e.message)}}
 if(S.url&&navigator.onLine){try{await api({op:'backup',name,data});where.push('Google Диск')}catch(e){if(!quiet)toast('Копия на Диск не сохранилась: '+(e.message||e)+'. Возможно, нужно обновить скрипт таблицы.',null,7000);logErr('Копия на Диск: '+(e.message||e))}}
 if(where.length){S.bk.day=today();S.bk.at=new Date().toISOString();S.bk.where=where.join(' и ');save()}
 return where}
async function autoBackup(){const v=window.APP_VER;if(v&&S.bk.ver&&S.bk.ver!==v){await doBackup('перед обновлением до '+v,true)}if(v)S.bk.ver=v;if(S.bk.day!==today())await doBackup('',true);save()}
function openBackups(){openSheet(`<h2>Резервные копии</h2><p class="lab" style="margin-top:0">Каждый день и перед каждым обновлением приложение само сохраняет полную копию: записи, категории, лимиты, накопления, долги, поездки и настройки. На Google Диске хранятся последние 14 копий, на телефоне — 5.</p>
 <p class="sub">${S.bk.at?`Последняя копия: ${esc(new Date(S.bk.at).toLocaleString(LOC,{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}))} (${esc(S.bk.where||'')})`:'Копий ещё не было'}</p>
 <button type="button" class="btn wide" data-a="now">Сделать копию сейчас</button><button type="button" class="btn ghost wide" data-a="res">Восстановить из копии</button>${(NATIVE&&P.Share)||!NATIVE?'<button type="button" class="btn ghost wide" data-a="share">Отправить копию (Telegram, почта…)</button>':''}
 ${S.url?'':'<p class="sub" style="margin-top:10px">Чтобы копии сохранялись на Google Диск, подключите таблицу.</p>'}`,{async click(a){
  if(a==='now'){toast('Сохраняю копию…',null,15000);const w=await doBackup('вручную');toast(w.length?`Копия сохранена: ${w.join(' и ')}`:'Не удалось сохранить копию',null,4000);openBackups()}
  else if(a==='res')restoreList();
  else if(a==='share'&&!NATIVE){const name=bkName('')+'.json',data=JSON.stringify({app:'moi-finansy',ver:window.APP_VER,at:new Date().toISOString(),state:bkState()});const f=new File([data],name,{type:'application/json'});
   try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'Копия «Финансы»'});return}}catch(e){if(/abort|cancel/i.test(e.name+e.message))return}
   const u=URL.createObjectURL(f),l=document.createElement('a');l.href=u;l.download=name;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('Файл копии сохранён')}
  else if(a==='share'){try{const name=bkName('');await FS.writeFile({path:name,directory:'CACHE',encoding:'utf8',data:JSON.stringify({app:'moi-finansy',ver:window.APP_VER,at:new Date().toISOString(),state:bkState()})});const u=await FS.getUri({path:name,directory:'CACHE'});await P.Share.share({title:'Копия «Финансы»',url:u.uri,dialogTitle:'Отправить копию'})}catch(e){if(!/cancel/i.test(e.message||''))toast('Не получилось: '+(e.message||e))}}}})}
async function restoreList(){openSheet('<h2>Восстановить</h2><p class="lab">Ищу копии…</p>');let drive=[],local=await localBackups(),err='';
 if(S.url){try{const j=await api({op:'backups'});drive=j.files||[]}catch(e){err=e.message||String(e)}}
 openSheet(`<h2>Восстановить из копии</h2><p class="sub">Текущие данные на телефоне заменятся данными из копии. Перед этим приложение сохранит копию нынешнего состояния.</p>
 ${drive.length?`<h3>Google Диск</h3><div class="lst">${drive.map(f=>`<button type="button" class="li" data-a="d" data-v="${esc(f.id)}">${ic('cloud')}<span class="tx"><b>${esc(f.name.replace('Финансы ','').replace('.json',''))}</b><small>${Math.round((f.size||0)/1024)} КБ</small></span></button>`).join('')}</div>`:''}
 ${local.length?`<h3>На телефоне</h3><div class="lst">${local.map(n=>`<button type="button" class="li" data-a="l" data-v="${esc(n)}">${ic('phone')}<span class="tx"><b>${esc(n.replace('Финансы ','').replace('.json',''))}</b></span></button>`).join('')}</div>`:''}
 ${!drive.length&&!local.length?`<p class="h">Копий не найдено.${err?' Ошибка Диска: '+esc(err):''}</p>`:''}<label class="btn ghost wide">Загрузить файл копии<input type="file" accept=".json,application/json" id="rf" hidden></label>`,{
  async click(a,b){let txt=null;try{if(a==='d'){toast('Загружаю…',null,15000);txt=(await api({op:'restore',id:b.dataset.v})).data}else if(a==='l')txt=await fsRead('backups/'+b.dataset.v)}catch(e){toast('Не удалось открыть копию: '+(e.message||e));return}if(txt)applyRestore(txt)},
  change(e){if(e.target.id==='rf'&&e.target.files[0]){const r=new FileReader();r.onload=()=>applyRestore(r.result);r.readAsText(e.target.files[0])}}})}
async function applyRestore(txt){let o;try{o=JSON.parse(txt)}catch(e){toast('Файл копии повреждён');return}const st=o.state||o;if(!st||!Array.isArray(st.items)){toast('Это не копия «Финансы»');return}
 if(!await ask(`<p>Восстановить копию от <b>${esc(o.at?new Date(o.at).toLocaleString(LOC):'неизвестной даты')}</b>?</p><p class="sub">Записей в копии: ${st.items.length}. Сейчас на телефоне: ${S.items.length}.</p>`,[{t:'Отмена',v:false,cls:'ghost'},{t:'Восстановить',v:true}]))return;
 await doBackup('перед восстановлением',true);const url=S.url;S=st;if(!S.url)S.url=url;S.queue=[];
 ['mov','goals','debts','trips','recur'].forEach(k=>{if(!Array.isArray(S[k]))S[k]=[]});['weeks','reports','wallets','limits','limHit','bk'].forEach(k=>{if(!S[k]||typeof S[k]!=='object')S[k]={}});
 save();if(FS&&NATIVE)await writeFile();closeSheet();render();toast('Копия восстановлена',null,4000);vib([20,60,20])}

/* ---------- анимации ---------- */
const animOn=()=>S.anim!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
function applyAnim(){const m=matchMedia('(prefers-reduced-motion: reduce)').matches&&S.anim==='full'?'min':S.anim;document.documentElement.dataset.anim=m;drawFx()}
function coinBurst(){if(!animOn())return;const r=$('#add').getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 for(let k=0;k<10;k++){const c=document.createElement('i');c.className='coin';const ang=-Math.PI/2+(Math.random()-.5)*2.2,d=70+Math.random()*90;c.style.cssText=`left:${cx}px;top:${cy}px;--dx:${(Math.cos(ang)*d).toFixed(0)}px;--dy:${(Math.sin(ang)*d).toFixed(0)}px;animation-delay:${k*25}ms`;document.body.appendChild(c);setTimeout(()=>c.remove(),1100)}}
function confetti(small){if(!animOn())return;const cols=['#50B892','#D9822B','#5AA9E6','#E26D7A','#D9B43C','#fff'],n=small?24:60;
 for(let k=0;k<n;k++){const c=document.createElement('i');c.className='cf';c.style.cssText=`left:${Math.random()*100}vw;background:${cols[k%cols.length]};--x:${((Math.random()-.5)*160).toFixed(0)}px;--r:${(Math.random()*720-360).toFixed(0)}deg;animation-duration:${(1.4+Math.random()*1.2).toFixed(2)}s;animation-delay:${(Math.random()*.4).toFixed(2)}s`;document.body.appendChild(c);setTimeout(()=>c.remove(),3200)}}
function countTo(el,to){if(!el)return;const from=+el.dataset.v;el.dataset.v=to;if(!animOn()||isNaN(from)||from===to){el.textContent=fmtS(to);return}const t0=performance.now(),D=520;
 const step=t=>{const p=Math.min(1,(t-t0)/D),e=1-Math.pow(1-p,3);el.textContent=fmtS(r2(from+(to-from)*e));if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
function drawFx(){const fx=$('#fxl');if(!fx)return;const on=document.documentElement.dataset.anim==='full'&&S.ui.fx!==false;fx.innerHTML='';fx.className='';if(!on)return;
 const sk=seasonKey(),t=tod(),R=Math.random;
 const plan={w:{m:['mist','snow',6],d:['snow',,18],e:['snow',,9]},sp:{m:['mist','petal',5],d:['petal',,14],e:['petal',,7]},su:{m:['mist',,0],d:['pollen',,12],e:['fly',,16]},au:{m:['mist','leafp',5],d:['leafp',,14],e:['leafp',,7]}}[sk][t];
 const [cls,extra,n]=plan;fx.className=cls==='mist'?'mist '+(extra||''):cls;
 if(cls==='mist')for(let k=0;k<4;k++){const m=document.createElement('b');m.style.cssText=`top:${(15+k*20+R()*8).toFixed(0)}%;animation-duration:${(40+R()*30).toFixed(0)}s;animation-delay:-${(R()*40).toFixed(0)}s`;fx.appendChild(m)}
 const cnt=cls==='mist'?n:n,slow=t==='e'?1.5:1;
 for(let k=0;k<cnt;k++){const p=document.createElement('i');p.style.cssText=`left:${(R()*100).toFixed(1)}%;animation-duration:${((9+R()*10)*slow).toFixed(1)}s;animation-delay:-${(R()*18).toFixed(1)}s;--s:${(.6+R()*.8).toFixed(2)};--x:${((R()-.5)*80).toFixed(0)}px`;fx.appendChild(p)}}
function openAnim(){const draw=()=>openSheet(`<h2>Анимации</h2><div class="chips">${[['full','Полные'],['min','Минимальные'],['off','Выключены']].map(([k,n])=>`<button type="button" data-a="m" data-v="${k}" aria-pressed="${S.anim===k}">${n}</button>`).join('')}</div>
 <p class="lab">${S.anim==='full'?'Все эффекты: цифры, монетки, салют, живой фон.':S.anim==='min'?'Только плавные переходы, без живого фона и салюта.':'Без анимаций, всё мгновенно.'}</p>
 <div class="tg"><span>Живой фон<br><small class="sub">медленное приближение и сезонные частицы: снег, лепестки, светлячки, листья</small></span>${sw('fx',S.ui.fx!==false)}</div>
 <button type="button" class="btn ghost wide" data-a="try">Показать салют</button>`,{click(a,b){
  if(a==='m'){S.anim=b.dataset.v;save();applyAnim();draw()}else if(a==='fx'){S.ui.fx=S.ui.fx===false;save();applyAnim();draw()}else if(a==='try'){confetti();coinBurst()}}});draw()}

/* ---------- синхронизация с Google Таблицей ---------- */
function enqueue(op,rec){if(op==='cats'){S.queue=S.queue.filter(x=>x.op!=='cats');S.queue.push({op})}else{S.queue=S.queue.filter(x=>x.id!==rec.id);S.queue.push({op,id:rec.id})}save();setTimeout(flush,300)}
const tableRows=()=>{const o=[];for(const b of ['p','b'])for(const t of ['exp','inc'])for(const c of S.cats[b][t])o.push([b==='p'?'Личное':'Фирма',t==='exp'?'Расход':'Доход',c.n]);return o};
async function api(body){const r=body?await fetch(S.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)}):await fetch(S.url+(S.url.includes('?')?'&':'?')+'action=list');const j=await r.json();if(j&&j.ver)S.scriptV=j.ver;if(!j.ok)throw new Error(j.error||'Ошибка таблицы');return j}
let flushing=false,syncMsg='';
function movRow(m){const d=m.debt?S.debts.find(x=>x.id===m.debt):null;
 const what={sin:'Отложил',sback:'Вернул в кошелёк',sout:'Потратил',dgive:'Дал в долг',dtake:'Взял в долг',dret:'Мне вернули долг',drepay:'Я вернул долг'}[m.kind]||m.kind;
 return {id:m.id,date:m.date,what,who:m.pot?potName(m.pot):d?d.name:'',from:m.pay==='before'?'уже было отложено':m.pay||'',where:m.place==='card'?'на карте':m.place==='env'?'отдельно наличными':'',amt:m.amt,note:m.note||(d&&d.note)||'',due:d&&d.due||''}}
async function recBody(it){const rec={...it};delete rec.thumb;delete rec.pfile;if(it.pfile&&it.pfile.startsWith('idb:')){rec.photo=await idb('get',it.pfile.slice(4))||undefined}else if(it.pfile&&FS){try{const f=await FS.readFile({path:it.pfile,directory:DIR});rec.photo='data:image/jpeg;base64,'+f.data}catch(e){logErr('Чтение фото: '+e.message)}}
 if(it.trip){const t=S.trips.find(x=>x.id===it.trip);rec.tripName=t?t.name:(S.trip&&S.trip.id===it.trip?'Текущая поездка':'')}return rec}
function afterPhoto(id,url){if(!url)return;const it=S.items.find(i=>i.id===id);if(it){it.photoUrl=url;if(it.pfile)fsDel(it.pfile);delete it.pfile;delete it.photo}}
let noBatch=false,probed=false,sentN=0;
async function flush(){if(!S.url||flushing||!navigator.onLine||!S.queue.length)return;flushing=true;$('#syncl').hidden=false;
 try{if(!(S.scriptV>=2)&&!probed&&S.queue.some(x=>x.op==='mupsert'||x.op==='mdelete')){probed=true;try{const j=await api();if(j&&j.ver)S.scriptV=j.ver}catch(e){}}
  while(S.queue.length){
  const pack=[],idx=[];
  for(let k=0;k<S.queue.length&&pack.length<(noBatch?1:20);k++){const x=S.queue[k];let op;
   if(x.op==='upsert'){const it=S.items.find(i=>i.id===x.id);if(!it||it.sample){idx.push(k);continue}const rec=await recBody(it);if(rec.photo&&pack.length){break}op={op:'upsert',rec};pack.push(op);idx.push(k);if(rec.photo)break;continue}
   if((x.op==='mupsert'||x.op==='mdelete')&&!(S.scriptV>=2))continue;
   if(x.op==='mupsert'){const m=S.mov.find(y=>y.id===x.id);if(!m){idx.push(k);continue}op={op:'mov',rec:movRow(m)}}
   else if(x.op==='mdelete')op={op:'movdel',rec:{id:x.id}};
   else if(x.op==='delete')op={op:'delete',rec:{id:x.id}};else if(x.op==='cats')op={op:'cats',rows:tableRows()};else op=x;
   pack.push(op);idx.push(k)}
  if(!pack.length){if(!idx.length)break;S.queue=S.queue.filter((_,k)=>!idx.includes(k));save();continue}
  if(pack.length===1||noBatch){const j=await api(pack[0]);if(pack[0].op==='upsert')afterPhoto(pack[0].rec.id,j.photoUrl)}
  else{let j;try{j=await api({op:'batch',ops:pack})}catch(e){if(/batch|undefined|TypeError|Cannot read/i.test(e.message||'')){noBatch=true;continue}throw e}
   if(j.res)S.scriptV=Math.max(S.scriptV||0,2);(j.res||[]).forEach(x=>x&&x.photoUrl&&afterPhoto(x.id,x.photoUrl))}
  sentN+=pack.length;S.queue=S.queue.filter((_,k)=>!idx.includes(k));save()}
  syncMsg=S.queue.length?'Записи отправлены. Накопления и долги уйдут в таблицу, когда вы обновите скрипт таблицы.':'Всё отправлено в таблицу'}catch(e){syncMsg='Не удалось отправить: '+(e.message||e);logErr('Синхронизация: '+(e.message||e))}
 flushing=false;const sl=$('#syncl');if(sentN&&!/Не удалось/.test(syncMsg)&&animOn()){sl.innerHTML=ic('check');sl.classList.add('ok');setTimeout(()=>{sl.hidden=true;sl.classList.remove('ok');sl.innerHTML=ic('leaf')},1300)}else sl.hidden=true;sentN=0;if(view==='set')renderSet()}
async function pull(manual){if(!S.url)return;try{if(manual)toast('Загружаю из таблицы…',null,20000);const j=await api();
 const pend=new Set(S.queue.filter(x=>x.op==='upsert').map(x=>x.id));
 const rows=(j.rows||[]).map(r=>({id:String(r[0]),date:String(r[1]).slice(0,10),book:r[2]==='Фирма'?'b':'p',type:r[3]==='Доход'?'inc':r[3]==='Из копилки'||/(^| · )из копилки «/.test(String(r[5]||''))?'pot':'exp',cat:String(r[4]||''),note:String(r[5]||''),amt:r2(+r[6]||0),pay:String(r[8]||''),photoUrl:r[9]||undefined,rcpt:r[10]===true||r[10]==='да'||undefined,inv:r[11]?String(r[11]):undefined,paid:r[12]===false||r[12]==='нет'?false:undefined,tripName:r[13]?String(r[13]):'',by:r[14]?String(r[14]):undefined})).filter(i=>i.id&&/^\d{4}-\d\d-\d\d$/.test(i.date));
 rows.forEach((r,k)=>{const old=S.items.find(i=>i.id===r.id);r.ts=old?old.ts:k+1;if(old){['photo','pfile','thumb','trip','sav','savEnv','orig','auto','src','lit','odo','full','goal'].forEach(f=>{if(old[f]!=null)r[f]=old[f]});if(old.type==='pot')r.type='pot';if(!r.by&&old.by)r.by=old.by}
  if(r.tripName&&!r.trip){let t=S.trips.find(x=>x.name===r.tripName);if(!t&&r.tripName!=='Текущая поездка'){t={id:'T'+r.tripName.length+Math.random().toString(36).slice(2,7),name:r.tripName,start:r.date,end:r.date};S.trips.push(t)}if(t){r.trip=t.id;if(r.date<t.start)t.start=r.date;if(r.date>t.end)t.end=r.date}else if(S.trip)r.trip=S.trip.id}delete r.tripName});
 const ids=new Set(rows.map(r=>r.id));S.items=rows.filter(r=>!pend.has(r.id)).concat(S.items.filter(i=>!i.sample&&(pend.has(i.id)||!ids.has(i.id)&&i.id.startsWith('A')&&S.queue.some(x=>x.id===i.id))));
 if(Array.isArray(j.cats)&&j.cats.length){const nc={p:{exp:[],inc:[]},b:{exp:[],inc:[]}};j.cats.forEach(([ko,ti,n])=>{const b=ko==='Фирма'?'b':'p',t=ti==='Доход'?'inc':'exp';n=String(n||'').trim();if(!n||nc[b][t].some(c=>c.n===n))return;const was=S.cats[b][t].find(c=>c.n===n);nc[b][t].push(was||mkCat(n,nc[b][t].length+(t==='inc'?3:0)))});
  for(const b in nc)for(const t in nc[b])if(nc[b][t].length){S.cats[b][t].forEach(c=>{if(!nc[b][t].some(x=>x.n===c.n)){nc[b][t].push(c)}});S.cats[b][t]=nc[b][t]}}
 save();render();if(manual)toast(`Загружено записей: ${rows.length}`)}catch(e){if(manual)toast('Не удалось загрузить: '+(e.message||e),null,6000)}}
function openSync(){const draw=()=>openSheet(`<h2>Google Таблица</h2><p class="lab" style="margin-top:0">Каждая запись сама уходит в вашу таблицу «Финансы», а фото чеков — в папку на Google Диске. Без интернета записи копятся и отправятся позже.</p>
 <label class="f">Адрес скрипта таблицы<input class="fld" id="url" type="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.url)}"></label>
 <p class="sub" style="margin-top:8px">${S.queue.length?`Ждут отправки: ${S.queue.length}. `:''}${esc(syncMsg)}</p>
 <div class="act"><button type="button" class="btn ghost" data-a="test">Проверить связь</button><button type="button" class="btn" data-a="send">Отправить сейчас</button></div>
 <button type="button" class="btn ghost wide" data-a="pull">Загрузить историю из таблицы</button>
 <div class="act"><button type="button" class="btn ghost" data-a="code">${ic('copy')} Код скрипта</button><button type="button" class="btn ghost" data-a="mani">${ic('copy')} appsscript.json</button></div>
 ${scriptOld()?`<button type="button" class="nwq" data-a="upd" data-nt>${ic('info')} ${L2('Есть новый скрипт, обновлять не обязательно','Є новий скрипт, оновлювати не обов\'язково')}</button>`:''}<p class="sub">${L2('Для обновления скрипта: вставьте новый код в Apps Script, затем «Управление развёртываниями → ✏️ → Новая версия → Развернуть».','Для оновлення скрипта: вставте новий код в Apps Script, потім «Керування розгортаннями → ✏️ → Нова версія → Розгорнути».')}</p>
 <h3 style="margin-top:22px">Письмо с итогами месяца</h3>${S.joined?`<p class="sub">${L2('Таблица принадлежит другому человеку. Впишите свою почту, и итоги месяца 1-го числа будут приходить и вам.','Таблиця належить іншій людині. Впишіть свою пошту, і підсумки місяця 1-го числа приходитимуть і вам.')}</p>
 <label class="f">${L2('Ваша почта','Ваша пошта')}<input class="fld" id="mto" type="email" inputmode="email" placeholder="name@gmail.com" value="${esc(S.mail.to||'')}"></label>
 <div class="tg"><span>${L2('Присылать мне итоги месяца','Надсилати мені підсумки місяця')}</span>${sw('mto',!!S.mail.toOn)}</div>
 <button type="button" class="btn ghost wide" data-a="mtest">Прислать тестовое письмо сейчас</button>`:`<div class="tg"><span>Присылать 1-го числа на вашу почту Gmail</span>${sw('mail',S.mail.on)}</div>
 <label class="f">Примерно во сколько</label><button type="button" class="fld selb" data-a="mh">${ic('bell')}<span>${S.mail.hour}:00</span></button>
 <button type="button" class="btn ghost wide" data-a="mtest">Прислать тестовое письмо сейчас</button>${S.shared?`<p class="sub" style="margin-top:8px">${L2('Участники общей таблицы могут подписаться на письмо сами: у себя в этом же разделе.','Учасники спільної таблиці можуть підписатися на лист самі: у себе в цьому ж розділі.')}</p>`:''}`}
 `,{
 change(e){if(e.target.id==='url'){const was=S.url;S.url=e.target.value.trim();save();if(S.url&&!was){toast('Адрес сохранён');pull(true)}}},
 async click(a){if(a==='upd')return openScriptUpd();if(a==='code'||a==='mani'){try{const t=await (await fetch(a==='code'?'apps-script/Code.gs':'apps-script/appsscript.json',{cache:'no-cache'})).text();await navigator.clipboard.writeText(t);toast(L2('Скопировано','Скопійовано'))}catch(e){toast(L2('Не получилось скопировать: ','Не вдалося скопіювати: ')+(e.message||e))}return}if(a==='test'){try{const j=await api();toast(`Связь есть, в таблице записей: ${(j.rows||[]).length}`)}catch(e){toast('Нет связи: '+(e.message||e),null,6000)}}else if(a==='send'){if(S.queue.some(x=>x.op==='cats')===false)S.queue.push({op:'cats'});await flush();draw()}else if(a==='pull')pull(true);else if(a==='mail'){S.mail.on=!S.mail.on;save();draw();mailSet()}else if(a==='mh'){listPick({title:'Время письма',grid:true,value:S.mail.hour,items:[6,7,8,9,10,11,12,14,16,18,20,22].map(h=>({v:h,l:h+':00'})),onPick:v=>{S.mail.hour=+v;save();draw();if(S.mail.on)mailSet()}})}else if(a==='mto'){const e=($('#mto').value||'').trim();if(!S.mail.toOn&&!/@/.test(e)){toast(L2('Впишите почту','Впишіть пошту'));return}S.mail.to=e;S.mail.toOn=!S.mail.toOn;save();try{await api({op:'mailto',name:S.me||e,email:e,on:S.mail.toOn});toast(S.mail.toOn?L2('Письмо будет приходить 1-го числа','Лист приходитиме 1-го числа'):L2('Письма выключены','Листи вимкнено'))}catch(err){toast(L2('Не получилось: ','Не вдалося: ')+(err.message||err)+L2('. Владельцу таблицы нужно обновить скрипт.','. Власнику таблиці потрібно оновити скрипт.'),null,8000)}draw()}else if(a==='mtest'){try{toast('Отправляю…');const e=S.joined?($('#mto').value||'').trim():'';if(S.joined&&!/@/.test(e)){toast(L2('Впишите почту','Впишіть пошту'));return}await api(e?{op:'mailtest',to:e}:{op:'mailtest'});toast('Письмо отправлено, проверьте почту')}catch(e){toast('Не получилось: '+(e.message||e),null,7000)}}}});draw()}
async function mailSet(){if(!S.url){toast('Сначала подключите таблицу');return}try{await api({op:'mail',on:S.mail.on,hour:S.mail.hour});toast(S.mail.on?`Письмо будет приходить 1-го числа около ${S.mail.hour}:00`:'Письма выключены')}catch(e){toast('Не получилось: '+(e.message||e)+'. Обновите скрипт в таблице до новой версии.',null,8000)}}

/* ---------- запуск ---------- */
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#pv').hidden=true;$('#dlg').hidden=true;closeSheet()}});
if(P.App)P.App.addListener('backButton',()=>{if(!$('#lock').hidden)return;if(!$('#pv').hidden){$('#pv').hidden=true;return}if(!$('#dlg').hidden){$('#dlg').hidden=true;return}if(!$('#sheet').hidden){closeSheet();return}if(view!=='list'){view='list';render();return}P.App.minimizeApp?P.App.minimizeApp():P.App.exitApp()});
if(P.StatusBar){P.StatusBar.setStyle({style:'DARK'}).catch(()=>{});P.StatusBar.setOverlaysWebView({overlay:true}).catch(()=>{});P.StatusBar.setBackgroundColor({color:'#00000000'}).catch(()=>{})}
{const pr=document.createElement('div');pr.style.cssText='position:fixed;top:0;left:0;height:env(safe-area-inset-top,0px);width:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';document.body.appendChild(pr);
 const fix=()=>{const t=pr.offsetHeight,b=pr.offsetWidth,R=document.documentElement.style;if(NATIVE&&t<1)R.setProperty('--st0','40px');else R.removeProperty('--st0');if(NATIVE&&b<1)R.setProperty('--sb0','22px');else R.removeProperty('--sb0')};
 fix();setTimeout(fix,600);addEventListener('resize',fix)}
setInterval(()=>{if(!document.hidden)drawBg()},60000);
window.addEventListener('online',flush);
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),standalone=window.navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
function setLang(l){S.lang=l;try{localStorage.setItem('fin.lang',l)}catch(e){}
 if(l==='uk'&&window.UK&&!S.items.length){for(const b in S.cats)for(const t in S.cats[b])S.cats[b][t].forEach(c=>{if(c.n!==SAVCAT&&window.UK[c.n])c.n=window.UK[c.n]})}
 if(l==='ru'&&window.UK&&!S.items.length){const R={};for(const k in window.UK)R[window.UK[k]]=k;for(const b in S.cats)for(const t in S.cats[b])S.cats[b][t].forEach(c=>{if(R[c.n])c.n=R[c.n]})}
 save();if(NATIVE)writeFile();setTimeout(()=>location.reload(),250)}
function openSetup(){const E=$('#setup');E.hidden=false;let step=S.setupStep||(isIOS&&!standalone&&!S.skipInstall?0:1);
 const T=(ru,uk)=>(S.lang||LANG)==='uk'?uk:ru;
 const draw=()=>{S.setupStep=step;save();let h='';
  if(step===0)h=`<img src="icon.png" class="sl" alt=""><h1>${T('Установите «Финансы»','Встановіть «Фінанси»')}</h1><p>${T('Чтобы приложение работало как обычное и данные не потерялись, добавьте его на экран «Домой»:','Щоб застосунок працював як звичайний і дані не загубилися, додайте його на екран «Додому»:')}</p>
   <ol class="steps"><li>${T('Нажмите кнопку «Поделиться»','Натисніть кнопку «Поділитися»')} <span class="shr">⬆︎</span> ${T('внизу Safari','унизу Safari')}</li><li>${T('Выберите «На экран „Домой“»','Виберіть «На екран „Додому“»')}</li><li>${T('Откройте «Финансы» с иконки на экране','Відкрийте «Фінанси» з іконки на екрані')}</li></ol>
   <p class="sm">${T('Важно: данные в Safari и в приложении на экране «Домой» хранятся отдельно. Начинайте вести записи уже в установленном приложении.','Важливо: дані в Safari і в застосунку на екрані «Додому» зберігаються окремо. Починайте вести записи вже у встановленому застосунку.')}</p>
   <button type="button" class="lnk" data-s="skip">${T('Всё равно продолжить в браузере','Все одно продовжити в браузері')}</button>`;
  if(step===1)h=`<img src="icon.png" class="sl" alt=""><h1>Финансы</h1><p>Выберите язык · Оберіть мову</p><div class="opts"><button type="button" class="opt" data-s="ru">🇷🇺 Русский</button><button type="button" class="opt" data-s="uk">🇺🇦 Українська</button></div>`;
  if(step===2)h=`<h1>${T('Как вас зовут?','Як вас звати?')}</h1><p>${T('Имя видно только вам. В общей таблице по нему будет понятно, кто что добавил.','Ім\'я бачите лише ви. У спільній таблиці за ним буде зрозуміло, хто що додав.')}</p><input class="fld" id="sname" maxlength="24" placeholder="${T('Например, Аня','Наприклад, Аня')}" value="${esc(S.me||'')}" autocomplete="given-name"><button type="button" class="btn wide" data-s="name">${T('Дальше','Далі')}</button>`;
  if(step===3)h=`<h1>${T('Основная валюта','Основна валюта')}</h1><p>${T('В ней считаются все итоги. Траты в других валютах приложение само переведёт по курсу.','У ній рахуються всі підсумки. Витрати в інших валютах застосунок сам переведе за курсом.')}</p><div class="opts col">${Object.keys(CUR).map(k=>`<button type="button" class="opt" data-s="cur:${k}">${CUR[k].s} · ${CUR[k].n[(S.lang||LANG)==='uk'?1:0]}</button>`).join('')}</div>`;
  if(step===4)h=`<h1>${T('Где хранить данные?','Де зберігати дані?')}</h1><div class="opts col">
   <button type="button" class="opt big" data-s="local"><b>📱 ${T('Только на этом телефоне','Лише на цьому телефоні')}</b><small>${T('Без регистрации, ничего никуда не уходит. Копию можно сохранить файлом.','Без реєстрації, нічого нікуди не йде. Копію можна зберегти файлом.')}</small></button>
   <button type="button" class="opt big" data-s="sheet"><b>📊 ${T('Своя Google Таблица','Своя Google Таблиця')}</b><small>${T('Записи уходят в вашу таблицу на Google Диске, работает Apple Pay. Подключение один раз, 3–5 минут.','Записи йдуть у вашу таблицю на Google Диску, працює Apple Pay. Підключення один раз, 3–5 хвилин.')}</small></button>
   <button type="button" class="opt big off" disabled><b>👥 ${T('Общая таблица на двоих-троих','Спільна таблиця на двох-трьох')}</b><small>${T('Ведёте учёт вместе, видно, кто что добавил. Появится в следующем обновлении.','Ведете облік разом, видно, хто що додав. З\'явиться в наступному оновленні.')}</small></button></div>
   <p class="sm">${T('Способ можно будет поменять позже в настройках.','Спосіб можна буде змінити пізніше в налаштуваннях.')}</p>`;
  if(step===5)h=`<div class="okc">${ic('check')}</div><h1>${T('Готово!','Готово!')}</h1><p>${T('Нажмите «+» внизу, чтобы добавить первую трату. Категории можно поменять в настройках, там же включается раздел «Бизнес» и PIN-код.','Натисніть «+» унизу, щоб додати першу витрату. Категорії можна змінити в налаштуваннях, там же вмикається розділ «Бізнес» і PIN-код.')}</p><button type="button" class="btn wide" data-s="go">${T('Начать','Почати')}</button>`;
  E.innerHTML=`<div class="scard gl" data-nt>${h}${step>=2&&step<=4?`<div class="sdots">${[2,3,4,5].map(k=>`<i class="${k<=step?'on':''}"></i>`).join('')}</div>`:''}</div>`};
 E.onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;const a=b.dataset.s;vib(8);
  if(a==='skip'){S.skipInstall=1;step=1}
  else if(a==='ru'||a==='uk'){S.setupStep=2;if(a!==(S.lang||LANG)||!S.lang)return setLang(a);step=2}
  else if(a==='name'){const n=$('#sname').value.trim();if(!n){$('#sname').focus();return}S.me=n;step=3}
  else if(a.startsWith('cur:')){const c=a.slice(4);if(c!==S.cur||MAIN!==c){S.cur=c;S.setupStep=4;save();return location.reload()}step=4}
  else if(a==='local'){S.store='local';step=5}
  else if(a==='sheet'){S.store='local';S.wantSheet=1;step=5}
  else if(a==='go'){S.setup=1;delete S.setupStep;const w=S.wantSheet;delete S.wantSheet;save();E.hidden=true;render();if(w)setTimeout(openSheetSetup,350);return}
  draw()};
 draw()}
function openBiz(){openSheet(`<h2>${L2('Раздел «Бизнес»','Розділ «Бізнес»')}</h2><p class="lab" style="margin-top:0">${L2('Отдельный учёт для подработки, своего дела или Kleingewerbe: свои категории, счета, сводка для налоговой. Вверху появится переключатель «Личное / Бизнес».','Окремий облік для підробітку, своєї справи або Kleingewerbe: свої категорії, рахунки, зведення для податкової. Угорі з\'явиться перемикач «Особисте / Бізнес».')}</p><div class="tg" data-nt><span>${L2('Показывать раздел «Бизнес»','Показувати розділ «Бізнес»')}</span>${sw('biz',!!S.ui.biz)}</div>`,{click(a,b){if(a==='biz'){S.ui.biz=!S.ui.biz;if(!S.ui.biz)S.book='p';b.setAttribute('aria-checked',S.ui.biz);save();render()}}})}
function openMe(){openSheet(`<div data-nt><h2>${L2('Профиль и язык','Профіль і мова')}</h2><label class="f">${L2('Ваше имя','Ваше ім\'я')}<input class="fld" id="mname" maxlength="24" value="${esc(S.me||'')}"></label><p class="lab">${L2('Язык','Мова')}</p><div class="chips"><button type="button" data-a="ru" aria-pressed="${!UKR}">Русский</button><button type="button" data-a="uk" aria-pressed="${UKR}">Українська</button></div>
 <p class="sub">${L2('Если записей ещё нет, названия категорий тоже поменяют язык.','Якщо записів ще немає, назви категорій теж змінять мову.')}</p>
 <p class="lab">${L2('Основная валюта','Основна валюта')}</p>${S.items.length?`<p class="sub">${CS} ${CUR[MAIN].n[UKR?1:0]}. ${L2('Поменять можно только до первой записи. Траты в других валютах выбирайте прямо в окне записи.','Змінити можна лише до першого запису. Витрати в інших валютах вибирайте просто у вікні запису.')}</p>`:`<div class="chips">${Object.keys(CUR).map(k=>`<button type="button" data-a="c:${k}" aria-pressed="${k===MAIN}">${CUR[k].s} ${k}</button>`).join('')}</div>`}<div class="act"><button type="button" class="btn" data-a="ok">${L2('Сохранить','Зберегти')}</button></div></div>`,{click(a){if(a.startsWith('c:')&&!S.items.length){S.cur=a.slice(2);save();if(S.cur!==MAIN)setTimeout(()=>location.reload(),150);return}if(a==='ru'||a==='uk'){S.me=$('#mname').value.trim()||S.me;if((a==='uk')!==UKR)setLang(a)}if(a==='ok'){S.me=$('#mname').value.trim()||S.me;save();closeSheet();render()}}})}
function openAbout(){const ab=(t,ru,uk)=>`<div class="ab"><b>${t}</b><p>${L2(ru,uk)}</p></div>`;openSheet(`<div data-nt><h2>${L2('Об iPhone-версии','Про iPhone-версію')}</h2><p class="lab" style="margin-top:0">${L2('«Финансы» на iPhone работают как веб-приложение с экрана «Домой». Почти всё как в обычном приложении, но iPhone кое-что не разрешает:','«Фінанси» на iPhone працюють як вебзастосунок з екрана «Додому». Майже все як у звичайному застосунку, але iPhone дещо не дозволяє:')}</p>
 ${ab('🔔 '+L2('Напоминания по расписанию','Нагадування за розкладом'),'Вечернее напоминание и уведомление с итогами недели не приходят. Вместо этого итоги недели появляются плашкой при открытии приложения.','Вечірнє нагадування й сповіщення з підсумками тижня не приходять. Натомість підсумки тижня з\'являються плашкою під час відкриття застосунку.')}
 ${ab('🔒 '+L2('Вход по Face ID','Вхід за Face ID'),'Недоступен. Вместо него можно включить вход по PIN-коду: Настройки → Защита.','Недоступний. Натомість можна ввімкнути вхід за PIN-кодом: Налаштування → Захист.')}
 ${ab('📳 '+L2('Вибрация','Вібрація'),'При нажатиях телефон не вибрирует, звуки работают.','Під час натискань телефон не вібрує, звуки працюють.')}
 ${ab('💳 Apple Pay','Оплаты Apple Pay записываются сами через приложение «Команды», но только если подключена своя Google Таблица: Настройки → Google Таблица, потом Настройки → Apple Pay.','Оплати Apple Pay записуються самі через застосунок «Команди», але лише якщо підключено свою Google Таблицю: Налаштування → Google Таблиця, потім Налаштування → Apple Pay.')}
 ${ab('💾 '+L2('Где хранятся данные','Де зберігаються дані'),'В режиме «Только на телефоне» всё хранится в памяти приложения. Иногда сохраняйте копию файлом: Настройки → Данные и копии → Отправить копию. Не удаляйте иконку с экрана «Домой»: вместе с ней iPhone удаляет и данные.','У режимі «Лише на телефоні» все зберігається в пам\'яті застосунку. Іноді зберігайте копію файлом: Налаштування → Дані й копії → Надіслати копію. Не видаляйте іконку з екрана «Додому»: разом із нею iPhone видаляє й дані.')}</div>`)}
/* ---------- 1.1: Google Таблица и Apple Pay ---------- */
S.pay=S.pay||{map:{},seen:[]};S.pay.map=S.pay.map||{};S.pay.seen=S.pay.seen||[];S.pay.wait=S.pay.wait||[];
const SHOPS=[
 [/(rimi|maxima|\btop!|\belvi\b|\bmego\b|\baibe\b|carrefour|leclerc|intermarch|monoprix|franprix|super ?u\b|hyper ?u\b|picard|biocoop|casino|biedronka|żabka|zabka|\bdino\b|stokrotka|lewiatan|polomarket|frisco)/i,'Продукты и супермаркеты'],
 [/(circle ?k|neste|virši|virsi|viada|moya|esso|\bbp\b|totalenergies)/i,'Авто: топливо'],
 [/(apotheka|mēness aptieka|meness aptieka|\bbenu\b|pharmacie|apteka|super-?pharm|\bdoz\b)/i,'Медикаменты и здоровье'],
 [/(drogas|\bdepo\b|k-?rauta|pepco|leroy ?merlin|castorama|brico|\bhebe\b)/i,'Дом, быт и мебель'],
 [/(\blido\b|boulangerie|brioche|\bpaul\b|narvesen)/i,'Кафе, доставка и фастфуд'],
 [/(rīgas satiksme|rigas satiksme|\bsncf\b|\bratp\b|navigo|\bpkp\b|jakdojade)/i,'Транспорт и поездки'],
 [/(\bfnac\b|darty|boulanger|allegro|media ?expert|rtv ?euro)/i,'Покупки и вещи'],
 [/(sephora)/i,'Спорт, уход и парикмахер'],
 [/(атб|сільпо|сильпо|новус|фора|ашан|варус|biedronka|żabka|zabka|auchan|carrefour|netto)/i,'Продукты и супермаркеты'],
 [/(wog|okko|socar|upg|orlen|окко)/i,'Авто: топливо'],
 [/\b(rewe|lidl|aldi|edeka|penny|netto|kaufland|norma|globus|real|tegut|nahkauf|marktkauf|famila|denns|alnatura|bio company|mix markt|wasgau|combi|hit markt)\b/i,'Продукты и супермаркеты'],
 [/\b(mcdonald'?s?|burger king|kfc|subway|starbucks|backwerk|bäckerei|baeckerei|backhaus|kamps|ditsch|cafe|café|döner|doener|pizza|pizzeria|lieferando|wolt|uber eats|restaurant|imbiss|tchibo|vapiano|nordsee)\b/i,'Кафе, доставка и фастфуд'],
 [/\b(tamoil|aral|shell|esso|jet|totalenergies|total|avia|agip|eni|tankstelle|star|hem|westfalen|orlen|waschpark|waschstra(ss|ß)e)\b/i,'Авто: топливо'],
 [/\b(apotheke|apo)\b/i,'Медикаменты и здоровье'],
 [/\b(hagebau(markt)?|obi|bauhaus|hornbach|toom|ikea|poco|roller|xxxlutz|jysk|depot|action|tedi|woolworth|thomas philipps|dm|dm-drogerie|rossmann|müller|mueller|budni)\b/i,'Дом, быт и мебель'],
 [/\b(db|deutsche bahn|bahn|flixbus|flixtrain|bvg|mvv|hvv|rmv|vrr|kvb|üstra|vag|rnv|swb|tier|lime|bolt|uber)\b/i,'Транспорт и поездки'],
 [/\b(h&m|zara|primark|c&a|deichmann|snipes|zalando|about you|tk maxx|new yorker|peek|breuninger|kik|takko|decathlon)\b/i,'Одежда и обувь'],
 [/\b(amazon|amzn|ebay|mediamarkt|media markt|saturn|otto|temu|aliexpress|shein|conrad|cyberport|alternate)\b/i,'Покупки и вещи'],
 [/\b(netflix|spotify|apple\.com|itunes|google|vodafone|telekom|o2|1&1|congstar|disney|youtube|dazn|audible)\b/i,'Интернет, связь и подписки'],
 [/\b(kino|cinemaxx|uci|cineplex|steam|playstation|xbox|nintendo|eventim)\b/i,'Отдых, подарки и развлечения'],
 [/\b(friseur|barber|mcfit|fitx|clever fit|urban sports|john reed)\b/i,'Спорт, уход и парикмахер']];
const SHORTUP=/^(атб|wog|okko|upg|rewe|obi|dm|db|kfc|jet|hem|eni|bvg|mvv|hvv|rmv|vrr|kvb|vag|rnv|swb|uci|o2|h&m|c&a|kik|apo)$/i;
function shopInfo(w){let s=String(w||'').replace(/\s+/g,' ').trim();
 for(const [re,cat] of SHOPS){const m=s.match(re);if(m){const b=m[0];const nm=SHORTUP.test(b)?b.toUpperCase():b.replace(/(^|[\s-])(\S)/g,(x,p,c)=>p+c.toUpperCase()).replace(/\B\S+/g,x=>x.toLowerCase()).replace(/(^|[\s-])(\S)/g,(x,p,c)=>p+c.toUpperCase());return{name:nm,key:b.toLowerCase().replace(/[^a-zа-я0-9&]+/gi,''),cat}}}
 let c=s.replace(/\bco\s?rporation\b|\bcorporation\b|\blimited\b/gi,' ').replace(/\b(gmbh|gmb|gm|ohg|kg|ag|mbh|e\.?\s?k\.?|se|co|u\.|und|vertriebs?|vertrieb|zweigniederlassung|filiale|sagt danke|europe|deutschland|sarl|s\.a\.r\.l\.|ltd|inc)\b\.?/gi,' ').replace(/[*#]+/g,' ').replace(/\s+/g,' ').trim();
 const ws=c.split(' ').filter(Boolean).slice(0,3);c=ws.join(' ')||s||'Оплата';
 const nm=c.length>2&&c===c.toUpperCase()?c.toLowerCase().replace(/(^|[\s-])(\S)/g,(x,p,k)=>p+k.toUpperCase()):c;
 return{name:nm,key:ws.slice(0,2).join(' ').toLowerCase(),cat:null}}
const payKey=n=>shopInfo(n).key;
const pendingPays=()=>S.items.filter(i=>i.auto);
const hasCat=(t,n)=>n&&cats('p',t).some(c=>c.n===n&&!c.h);
const catL=(t,n)=>!n?null:hasCat(t,n)?n:(window.UK&&UK[n]&&hasCat(t,UK[n])?UK[n]:null);
const otherCat=t=>{const l=cats('p',t).filter(c=>!c.h);return(t==='exp'?l.find(c=>/^(прочие расходы|інші витрати)$/i.test(c.n)||c.n===(window.UK&&UK['Прочие расходы'])):l.find(c=>/прочие поступл/i.test(c.n)))?.n||l[l.length-1]?.n||'Прочие расходы'};
// оплаты, у которых iPhone не передал сумму (слабая связь): ждут, пока её впишут
const PAYGAP=120000;
const isCardName=w=>/master\s?card|\bvisa\b|maestro|american express|\bamex\b|girocard|\bv\s?pay\b|carte bancaire/i.test(w||'');
const waitPays=()=>(S.pay.wait||[]).filter(w=>Date.now()-w.t>PAYGAP);
const waitT=w=>new Date(w.t).toLocaleString(LOC,{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
function payBadge(){drawPayC()}
function drawPayC(){const el=$('#payc');if(!el)return;const L=pendingPays(),W=waitPays();const n=L.length;
 if(!n&&W.length){const m=W.length,w=W.slice().sort((a,b)=>b.t-a.t)[0];el.classList.remove('out');el.innerHTML=`<button type="button" class="payb gl" data-pays="1"><span class="pbi">${ic('card')}<i>${m}</i></span><span class="tx"><b>${m>1?m+' ':''}${m===1?L2('Оплата без суммы','Оплата без суми'):UKR?plur(m,'оплата','оплати','оплат')+' без суми':plur(m,'оплата','оплаты','оплат')+' без суммы'}</b><small>${esc(waitT(w))} · ${L2('впишите сумму','впишіть суму')}</small></span>${ic('cr')}</button>`;return}
 if(!n){if(el.innerHTML){el.classList.add('out');setTimeout(()=>{if(!pendingPays().length&&!waitPays().length){el.innerHTML='';el.classList.remove('out')}},300)}return}
 const last=L.slice().sort((a,b)=>b.ts-a.ts)[0];
 el.classList.remove('out');el.innerHTML=`<button type="button" class="payb gl" data-pays="1"><span class="pbi">${ic('card')}<i>${n}</i></span><span class="tx"><b>${n} ${UKR?plur(n,'нова оплата','нові оплати','нових оплат'):plur(n,'новая оплата','новые оплаты','новых оплат')}</b><small>${esc(fmt(last.amt))} · ${esc(last.note)}${n+W.length>1?L2(' и ещё ',' і ще ')+(n+W.length-1):''}</small></span>${ic('cr')}</button>`}
function payRemember(i){const k=payKey(i.note.replace(/ \(PayPal\)$/,''));if(k)S.pay.map[k]={cat:i.cat,type:i.type}}
function payConfirm(i){if(!i)return;delete i.auto;payRemember(i);enqueue('upsert',i)}
function openPays(){const L=pendingPays().sort((a,b)=>b.ts-a.ts),W=waitPays().sort((a,b)=>b.t-a.t);if(!L.length&&!W.length){closeSheet();render();payBadge();return}
 const ask=L.filter(i=>i.auto===2).length,ok=L.length-ask;
 const tm=i=>new Date(i.ts).toLocaleString(LOC,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 openSheet(`<h2>${L2('Новые оплаты','Нові оплати')}</h2>${W.length?`<p class="sub" style="margin-top:-4px">${L2('Сумма не пришла, скорее всего из-за слабой связи. Посмотрите её в банке и впишите. Если оплата не прошла, удалите.','Сума не прийшла, найімовірніше через слабкий зв\'язок. Подивіться її в банку й впишіть. Якщо оплата не пройшла, видаліть.')}</p>
 <ul class="pls">${W.map(w=>`<li class="pli ask"><div class="plh"><b class="am">?</b><span class="tx"><b>${w.who?esc(w.who):L2('Оплата без суммы','Оплата без суми')}</b><small>${esc(waitT(w))} · Apple Pay</small></span><button type="button" class="pld" data-a="wdel" data-id="${esc(w.id)}" aria-label="Удалить">${ic('trash')}</button></div>
 <div class="plc"><button type="button" class="plk" data-a="wadd" data-id="${esc(w.id)}"><span class="ic q">${ic('edit')}</span><span>${L2('Вписать сумму','Вписати суму')}</span>${ic('cr')}</button></div></li>`).join('')}</ul>`:''}${!L.length?'':`<p class="sub"${W.length?'':' style="margin-top:-4px"'}>${L2('Уже учтены в итогах. Если категория угадана, нажмите ✓. Нажмите на категорию, чтобы выбрать другую: магазин запомнится.','Вже враховані в підсумках. Якщо категорію вгадано, натисніть ✓. Натисніть на категорію, щоб вибрати іншу: магазин запам\'ятається.')}</p>`}
 <ul class="pls">${L.map(i=>{const c=catObj('p',i.type,i.cat);return`<li class="pli${i.auto===2?' ask':''}"><div class="plh"><b class="am ${i.type}">${i.type==='inc'?'+':'−'}${fmt(i.amt)}</b><span class="tx"><b>${esc(i.note)}</b><small>${esc(tm(i))} · ${esc(i.src||'')}</small></span><button type="button" class="pld" data-a="del" data-id="${esc(i.id)}" aria-label="Удалить">${ic('trash')}</button></div>
 <div class="plc"><button type="button" class="plk" data-a="cat" data-id="${esc(i.id)}">${i.auto===2?`<span class="ic q">${ic('dots')}</span><span>${L2('Выберите категорию','Виберіть категорію')}</span>`:`${icBox(c)}<span>${esc(i.cat)}</span>`}${ic('cr')}</button>${i.auto===2?'':`<button type="button" class="plok" data-a="ok" data-id="${esc(i.id)}" aria-label="Подтвердить">${ic('check')}</button>`}</div></li>`}).join('')}</ul>
 ${ok>1?`<button type="button" class="btn wide" data-a="all">${ic('check')} ${L2('Подтвердить','Підтвердити')} ${ask?L2('угаданные','вгадані'):L2('все','всі')} (${ok})</button>`:''}`,{pays:1,click(a,b){const it=b.dataset.id&&S.items.find(i=>i.id===b.dataset.id);
  if(a==='wdel'){const w=S.pay.wait.find(x=>x.id===b.dataset.id);S.pay.wait=S.pay.wait.filter(x=>x!==w);save();payBadge();openPays();toast(L2('Удалено','Видалено'),()=>{S.pay.wait.push(w);save();payBadge()});return}
  if(a==='wadd'){const w=S.pay.wait.find(x=>x.id===b.dataset.id);if(!w)return;const sh=w.who?shopInfo(w.who):null,m=sh&&S.pay.map[sh.key];closeSheet();setTimeout(()=>openEntry(null,{type:'exp',cat:m&&m.type==='exp'&&hasCat('exp',m.cat)?m.cat:(sh&&catL('exp',sh.cat))||'',pay:'Карта',date:iso(new Date(w.t)),note:sh?sh.name:'',book:'p',_np:true,_w:w.id}),350);return}
  if(a==='ok'&&it){payConfirm(it);save();vib(12);b.closest('.pli').classList.add('gone');setTimeout(openPays,260);payBadge()}
  else if(a==='all'){L.filter(i=>i.auto===1).forEach(payConfirm);save();doneTick();vib([15,40,15]);payBadge();openPays();render()}
  else if(a==='cat'&&it)catPick({book:'p',type:it.type,both:true,value:it.auto===2?'':it.cat,title:it.note,onPick:(n,t)=>{if(!n)return;it.cat=n;if(t)it.type=t;payConfirm(it);save();render();payBadge();openPays()}});
  else if(a==='del'&&it){const k=S.items.indexOf(it);S.items.splice(k,1);enqueue('delete',it);save();render();payBadge();openPays();toast(L2('Оплата удалена','Оплату видалено'),()=>{S.items.splice(k,0,it);enqueue('upsert',it);save();render();payBadge()})}}})}

// сумма из Apple Pay: «12,48 €», «€12.48», «1 234,56 ₴», «12.48 USD»
function payAmt(s){s=String(s==null?'':s).replace(/\u00a0|\u202f/g,' ').trim();let cur=MAIN;
 if(/€|eur/i.test(s))cur='EUR';else if(/₴|uah|грн/i.test(s))cur='UAH';else if(/\$|usd/i.test(s))cur='USD';else if(/zł|zl\b|pln/i.test(s))cur='PLN';
 let n=s.replace(/[^\d.,-]/g,'');if(/,\d{1,2}$/.test(n))n=n.replace(/\./g,'').replace(',','.');else n=n.replace(/,/g,'');
 const v=Math.abs(parseFloat(n));return{v:isNaN(v)?0:v,cur:CUR[cur]?cur:MAIN}}
let inboxBusy=false;
async function inboxPull(){if(!S.url||inboxBusy||!navigator.onLine)return;inboxBusy=true;
 try{const j=await api({op:'inbox'});const L=(j&&j.pay)||[];if(!L.length)return;const ids=[];let added=0;
  for(const o of L){if(S.shared&&o.by&&o.by!==S.me)continue;ids.push(o.id);if(S.pay.seen.includes(o.id))continue;S.pay.seen.push(o.id);
   const a=payAmt(o.amt),t=o.t||Date.now();
   if(!(a.v>0)){const bare=x=>!String(x||'').trim();if(bare(o.amt)&&bare(o.who)&&bare(o.card))continue; // команду запустили вручную
    if(!bare(o.amt))logErr('Apple Pay: не поняла сумму «'+o.amt+'»');
    const near=S.items.some(i=>i.src==='Apple Pay'&&Math.abs((i.ts||0)-t)<=PAYGAP)||L.some(x=>x!==o&&payAmt(x.amt).v>0&&(!S.shared||!x.by||x.by===S.me)&&Math.abs((x.t||0)-t)<=PAYGAP);
    if(!near)S.pay.wait.push({id:o.id,t,who:isCardName(o.who)||bare(o.who)||o.who===o.card?'':String(o.who).trim()});continue}
   S.pay.wait=S.pay.wait.filter(w=>Math.abs(w.t-t)>PAYGAP);
   const date=iso(new Date(t));let amt=r2(a.v),orig=null;
   if(a.cur!==MAIN){await fetchRates(date).catch(()=>{});const rt=rateOf(a.cur,date);if(rt){orig={amt:a.v,cur:a.cur,x:rt.x,approx:rt.approx};amt=r2(a.v/rt.x)}else{logErr('Apple Pay: нет курса для '+a.cur)}}
   const dup=S.items.some(i=>i.type==='exp'&&Math.abs(i.amt-amt)<0.005&&i.date===date&&!i.auto&&Math.abs((i.ts||0)-t)<6*3600e3);if(dup)continue;
   const sh=shopInfo(o.who||'Apple Pay'),mem=S.pay.map[sh.key];
   const cat=mem&&mem.type==='exp'&&hasCat('exp',mem.cat)?mem.cat:catL('exp',sh.cat);
   const rec={type:'exp',cat:cat||otherCat('exp'),pay:'Карта',date,note:sh.name,book:'p',amt,id:newId(),ts:t,auto:cat?1:2,src:'Apple Pay'};if(orig)rec.orig=orig;
   if(S.trip&&S.trip.on)rec.trip=S.trip.id;S.items.push(rec);enqueue('upsert',rec);added++}
  S.pay.seen=S.pay.seen.slice(-500);save();await api({op:'payack',ids}).catch(()=>{});
  if(added){render();if(!$('#sheet').hidden&&SH&&SH.pays)openPays()}payBadge()}
 catch(e){logErr('Входящие: '+(e.message||e))}finally{inboxBusy=false}}
// пошаговое подключение своей Google Таблицы
function openSheetSetup(){const st=(n,t,b)=>`<div class="stp"><span class="stn">${n}</span><div><p>${t}</p>${b||''}</div></div>`;
 openSheet(`<div data-nt><h2>${L2('Своя Google Таблица','Своя Google Таблиця')}</h2><p class="sub" style="margin-top:-4px">${L2('Один раз, минут 3–5. Удобнее с компьютера, но можно и с iPhone в Safari.','Один раз, хвилин 3–5. Зручніше з комп\'ютера, але можна й з iPhone у Safari.')}</p>
 ${st(1,L2('Создайте пустую Google Таблицу, например «Финансы».','Створіть порожню Google Таблицю, наприклад «Фінанси».'),`<a class="btn ghost" href="https://sheets.new" target="_blank" rel="noopener">${L2('Открыть Google Таблицы','Відкрити Google Таблиці')}</a>`)}
 ${st(2,L2('В таблице: «Расширения → Apps Script». Удалите всё, что там написано, вставьте код скрипта и нажмите 💾 «Сохранить».','У таблиці: «Розширення → Apps Script». Видаліть усе, що там написано, вставте код скрипта й натисніть 💾 «Зберегти».'),`<button type="button" class="btn ghost" data-a="code">${ic('copy')} ${L2('Скопировать код скрипта','Скопіювати код скрипта')}</button>`)}
 ${st('2½',L2('Там же: ⚙ «Настройки проекта» → включите «Показывать файл манифеста appsscript.json». Слева откройте appsscript.json, удалите всё и вставьте это → 💾. Так скрипт получит разрешения на копии и письма. Потом вверху выберите функцию razreshitDisk → ▶ «Выполнить» → «Разрешить».','Там само: ⚙ «Налаштування проєкту» → увімкніть «Показувати файл маніфесту appsscript.json». Зліва відкрийте appsscript.json, видаліть усе й вставте це → 💾. Так скрипт отримає дозволи на копії й листи. Потім угорі виберіть функцію razreshitDisk → ▶ «Виконати» → «Дозволити».'),`<button type="button" class="btn ghost" data-a="mani">${ic('copy')} ${L2('Скопировать appsscript.json','Скопіювати appsscript.json')}</button>`)}
 ${st(3,L2('«Начать развёртывание → Новое развёртывание», шестерёнка → «Веб-приложение». «Запуск от имени: Я», «У кого есть доступ: Все» → «Развернуть». Google попросит доступ: выберите свой аккаунт → «Дополнительно» → «Перейти к проекту» → «Разрешить».','«Почати розгортання → Нове розгортання», шестірня → «Вебзастосунок». «Виконувати від імені: Я», «Хто має доступ: Усі» → «Розгорнути». Google попросить доступ: виберіть свій акаунт → «Додатково» → «Перейти до проєкту» → «Дозволити».'))}
 ${st(4,L2('Скопируйте адрес веб-приложения (заканчивается на /exec) и вставьте сюда:','Скопіюйте адресу вебзастосунку (закінчується на /exec) і вставте сюди:'),`<input class="fld" id="surl" type="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(S.url||'')}"><button type="button" class="btn wide" data-a="chk" style="margin-top:8px">${L2('Проверить и подключить','Перевірити й підключити')}</button><p class="sub" id="schk"></p>`)}
 <button type="button" class="btn ghost wide" data-a="join">${ic('users')} ${L2('У меня есть приглашение','У мене є запрошення')}</button>
 <p class="sub">${L2('Таблица лежит на вашем Google Диске, доступ к ней есть только у вас. Приложение отправляет туда записи и забирает оплаты Apple Pay.','Таблиця лежить на вашому Google Диску, доступ до неї маєте лише ви. Застосунок надсилає туди записи й забирає оплати Apple Pay.')}</p></div>`,{async click(a){
  if(a==='join')return openJoin();
  if(a==='mani'){try{const t=await (await fetch('apps-script/appsscript.json',{cache:'no-cache'})).text();await navigator.clipboard.writeText(t);toast(L2('Скопировано, вставьте в appsscript.json','Скопійовано, вставте в appsscript.json'))}catch(e){toast(L2('Не получилось скопировать: ','Не вдалося скопіювати: ')+(e.message||e))}}
  if(a==='code'){try{const t=await (await fetch('apps-script/Code.gs',{cache:'no-cache'})).text();await navigator.clipboard.writeText(t);toast(L2('Код скопирован, вставьте его в Apps Script','Код скопійовано, вставте його в Apps Script'))}catch(e){toast(L2('Не получилось скопировать: ','Не вдалося скопіювати: ')+(e.message||e))}}
  else if(a==='chk'){const u=$('#surl').value.trim(),out=$('#schk');if(!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec/.test(u)){out.textContent=L2('Нужен адрес, который заканчивается на /exec.','Потрібна адреса, що закінчується на /exec.');return}
   out.textContent=L2('Проверяю…','Перевіряю…');const was=S.url;S.url=u;
   try{const j=await api({op:'ping'});if(!j||!j.ok)throw new Error(j&&j.error||'нет ответа');S.store='sheet';
    if(!was){S.items.forEach(i=>{if(!S.queue.some(q=>q.id===i.id))S.queue.push({op:'upsert',id:i.id})});S.queue.push({op:'cats'})}
    save();out.textContent='';toast(L2('Таблица подключена: ','Таблицю підключено: ')+(j.name||''));flush();inboxPull();openApplePay(true)}
   catch(e){S.url=was;save();out.textContent=L2('Не получилось: ','Не вдалося: ')+(e.message||e)+L2('. Проверьте, что в развёртывании выбран доступ «Все».','. Перевірте, що в розгортанні вибрано доступ «Усі».')}}}})}
// инструкция для «Команд»
function openApplePay(fresh){const st=(n,t,b)=>`<div class="stp"><span class="stn">${n}</span><div><p>${t}</p>${b||''}</div></div>`;
 if(!S.url)return openSheetSetup();
 openSheet(`<div data-nt><h2>💳 Apple Pay</h2><p class="sub" style="margin-top:-4px">${fresh?L2('Таблица подключена! Теперь можно настроить автоматическую запись оплат. ','Таблицю підключено! Тепер можна налаштувати автоматичний запис оплат. '):''}${L2('После оплаты Apple Pay сумма и магазин сами попадут в приложение, останется выбрать категорию. Настраивается один раз в приложении «Команды», около 2 минут.','Після оплати Apple Pay сума й магазин самі потраплять у застосунок, залишиться вибрати категорію. Налаштовується один раз у застосунку «Команди», близько 2 хвилин.')}</p>
 ${st(1,L2('Скопируйте адрес вашей таблицы:','Скопіюйте адресу вашої таблиці:'),`<button type="button" class="btn ghost" data-a="url">${ic('copy')} ${L2('Скопировать адрес','Скопіювати адресу')}</button>`)}
 ${st(2,L2('Откройте «Команды» → вкладка «Автоматизация» → «+» → «Транзакция» (в новых iOS — «Кошелёк»). Отметьте свои карты, выберите «Запускать сразу» → «Далее» → «Новая пустая автоматизация».','Відкрийте «Швидкі команди» → вкладка «Автоматизація» → «+» → «Транзакція» (у нових iOS — «Гаманець»). Позначте свої картки, виберіть «Запускати одразу» → «Далі» → «Нова порожня автоматизація».'),`<a class="btn ghost" href="shortcuts://">${L2('Открыть «Команды»','Відкрити «Команди»')}</a>`)}
 ${st(3,L2('«Добавить действие» → найдите «Получить содержимое URL». Нажмите «URL» и вставьте скопированный адрес.','«Додати дію» → знайдіть «Отримати вміст URL». Натисніть «URL» і вставте скопійовану адресу.'))}
 ${st(4,L2('Нажмите стрелку ›: «Метод» → POST, «Текст запроса» → JSON. Добавьте 4 поля «Текст»:','Натисніть стрілку ›: «Метод» → POST, «Тіло запиту» → JSON. Додайте 4 поля «Текст»:'),`<div class="kv"><b>op</b><span>pay</span><b>amt</b><span>${L2('переменная «Ввод команды» → «Сумма»','змінна «Ввід команди» → «Сума»')}</span><b>who</b><span>${L2('«Ввод команды» → «Продавец»','«Ввід команди» → «Продавець»')}</span><b>card</b><span>${L2('«Ввод команды» → «Карта» (можно пропустить)','«Ввід команди» → «Картка» (можна пропустити)')}</span>${S.shared?`<b>by</b><span>${esc(S.me||'')} ${L2('(ваше имя, текстом — чтобы оплата пришла именно вам)','(ваше ім\'я, текстом — щоб оплата прийшла саме вам)')}</span>`:''}</div>`)}
 ${st(5,L2('Нажмите «Готово». Сделайте небольшую оплату Apple Pay и откройте «Финансы»: вверху появится облачко «Новая оплата».','Натисніть «Готово». Зробіть невелику оплату Apple Pay і відкрийте «Фінанси»: угорі з\'явиться хмаринка «Нова оплата».'))}
 <p class="sub">${L2('Названия пунктов могут чуть отличаться в разных версиях iOS. Если что-то не находится, напишите тому, кто дал вам приложение.','Назви пунктів можуть трохи відрізнятися в різних версіях iOS. Якщо щось не знаходиться, напишіть тому, хто дав вам застосунок.')}</p>
 ${S.pay.link?`<a class="btn wide" href="${esc(S.pay.link)}">${L2('Установить готовую команду','Встановити готову команду')}</a>`:''}</div>`,{async click(a){
  if(a==='url'){try{await navigator.clipboard.writeText(S.url);toast(L2('Адрес скопирован','Адресу скопійовано'))}catch(e){toast(S.url)}}}})}
$('#v-list').addEventListener('click',e=>{if(e.target.closest('[data-pays]'))openPays()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)inboxPull()});
setInterval(()=>{if(!document.hidden){inboxPull();payBadge()}},60000);
/* ---------- 1.2: общая таблица на 2–3 человек ---------- */
const b64u=s=>btoa(unescape(encodeURIComponent(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64=s=>decodeURIComponent(escape(atob(s.replace(/-/g,'+').replace(/_/g,'/'))));
const inviteCode=()=>'FIN1-'+b64u(JSON.stringify({u:S.url,o:S.me||'',c:MAIN}));
function parseInvite(t){const m=String(t||'').match(/FIN1-([A-Za-z0-9_-]+)/);if(!m)return null;try{const j=JSON.parse(ub64(m[1]));return j&&/^https:\/\/script\.google/.test(j.u)?j:null}catch(e){return null}}
const people=()=>[...new Set(S.items.map(i=>i.by).filter(Boolean))];
const whoOk=i=>{if(!S.shared)return true;const w=S.ui.who||'all';if(w==='all')return true;const me=(i.by||S.me)===S.me;return w==='me'?me:!me};
async function askName(){if(S.me)return S.me;const n=(prompt(L2('Как вас подписывать в общей таблице? Например: Аня','Як вас підписувати в спільній таблиці? Наприклад: Аня'))||'').trim();if(n){S.me=n;save()}return n}
function openInvite(){if(!S.url)return openSheetSetup();
 const send=async()=>{const n=await askName();if(!n)return;if(!S.shared){S.shared=1;S.items.forEach(i=>{if(!i.by){i.by=n;S.queue.push({op:'upsert',id:i.id})}});save();flush()}
  const code=inviteCode(),link=location.origin+location.pathname+'#join='+code.slice(5);
  const txt=L2(`Присоединяйся к моей таблице в «Финансах» 💰\n1. Открой «Финансы» с иконки на экране «Домой».\n2. Настройки → Google Таблица → «У меня есть приглашение».\n3. Вставь этот код:\n${code}\n\nЕсли приложения ещё нет: ${location.origin+location.pathname}`,`Приєднуйся до моєї таблиці у «Фінансах» 💰\n1. Відкрий «Фінанси» з іконки на екрані «Додому».\n2. Налаштування → Google Таблиця → «У мене є запрошення».\n3. Встав цей код:\n${code}\n\nЯкщо застосунку ще немає: ${location.origin+location.pathname}`);
  try{if(navigator.share){await navigator.share({text:txt});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(txt);toast(L2('Приглашение скопировано, отправьте его в мессенджере','Запрошення скопійовано, надішліть його в месенджері'))}catch(e){prompt('',code)}};
 const draw=()=>openSheet(`<div data-nt><div class="wm">${ic('users')}</div><h2>${L2('Общая таблица','Спільна таблиця')}</h2>
 <p class="sub">${L2('Пригласите 1–2 человек вести финансы вместе. У каждого своё приложение, а записи общие: видно, кто что добавил, есть фильтр «Мои / партнёра / все».','Запросіть 1–2 людей вести фінанси разом. У кожного свій застосунок, а записи спільні: видно, хто що додав, є фільтр «Мої / партнера / всі».')}</p>
 ${S.shared?`<p class="lab">${L2('В таблице','У таблиці')}</p><p>${[S.me,...people().filter(p=>p!==S.me)].filter(Boolean).map(esc).join(', ')}</p>`:''}
 <button type="button" class="btn wide" data-a="inv">${ic('users')} ${L2('Пригласить','Запросити')}</button>
 <p class="sub" style="margin-top:10px">${L2('Приглашение — это код с адресом вашей таблицы. Отправляйте его только тем, с кем хотите вести общие финансы: по коду видны все записи.','Запрошення — це код з адресою вашої таблиці. Надсилайте його лише тим, з ким хочете вести спільні фінанси: за кодом видно всі записи.')}</p>
 ${S.shared?`<button type="button" class="btn ghost wide" data-a="leave" style="margin-top:8px">${L2('Выйти из общей таблицы','Вийти зі спільної таблиці')}</button>`:''}</div>`,{click(a){
  if(a==='inv')send();
  else if(a==='leave')confirmSheet(L2('Выйти из общей таблицы?','Вийти зі спільної таблиці?'),L2('Записи останутся в таблице. На этом телефоне таблица отключится, ваши записи останутся в приложении.','Записи залишаться в таблиці. На цьому телефоні таблицю буде відключено, ваші записи залишаться в застосунку.'),L2('Выйти','Вийти'),()=>{S.items=S.items.filter(i=>!i.by||i.by===S.me);S.shared=0;S.joined=0;S.url='';S.store='local';S.queue=[];save();render();closeSheet()},draw)}});draw()}
function openJoin(pre){const v=parseInvite(pre);
 openSheet(`<div data-nt><h2>${L2('Присоединиться к таблице','Приєднатися до таблиці')}</h2>
 <label class="f">${L2('Код приглашения','Код запрошення')}<textarea class="fld" id="jcode" rows="3" placeholder="FIN1-…">${esc(pre||'')}</textarea></label>
 ${v&&v.o?`<p class="sub">${L2('Таблица: ','Таблиця: ')}<b>${esc(v.o)}</b></p>`:''}
 <label class="f">${L2('Ваше имя (так вас увидят другие)','Ваше ім\'я (так вас бачитимуть інші)')}<input class="fld" id="jname" value="${esc(S.me||'')}" placeholder="${L2('Например: Аня','Наприклад: Аня')}"></label>
 <button type="button" class="btn wide" data-a="join">${L2('Присоединиться','Приєднатися')}</button><p class="sub" id="jmsg"></p></div>`,{async click(a){if(a!=='join')return;
  const j=parseInvite($('#jcode').value),n=$('#jname').value.trim(),out=$('#jmsg');if(!j){out.textContent=L2('Код не распознан. Скопируйте его целиком, он начинается с FIN1-','Код не розпізнано. Скопіюйте його повністю, він починається з FIN1-');return}if(!n){$('#jname').focus();return}
  out.textContent=L2('Подключаюсь…','Підключаюся…');const was=S.url;S.url=j.u;
  try{const t=await api({op:'ping'});if(!t.ok)throw new Error(t.error||'');S.me=n;S.shared=1;S.joined=1;S.store='sheet';
   S.items.forEach(i=>{if(!i.sample){i.by=i.by||n;S.queue.push({op:'upsert',id:i.id})}});
   const cc=j.c&&CUR[j.c]&&j.c!==MAIN&&!S.items.length?j.c:null;if(cc)S.cur=cc;
   save();history.replaceState(null,'',location.pathname);await flush();await pull(true);
   if(cc){toast(L2('Основная валюта как у таблицы: ','Основна валюта як у таблиці: ')+CUR[cc].s);setTimeout(()=>location.reload(),1200);return}
   toast(L2('Готово! Вы в общей таблице','Готово! Ви у спільній таблиці'));openApplePay(true)}
  catch(e){S.url=was;save();out.textContent=L2('Не получилось подключиться: ','Не вдалося підключитися: ')+(e.message||e)}}})}
function drawWho(){const el=$('#whoc');if(!el)return;if(!S.shared){el.innerHTML='';return}const w=S.ui.who||'all',ps=people().filter(p=>p!==S.me),pn=ps.length?ps.join(', '):L2('Партнёр','Партнер');
 const m=curYM(),ex=S.items.filter(i=>i.type==='exp'&&i.book==='p'&&i.date.startsWith(m)),by={};ex.forEach(i=>{const k=i.by||S.me||'?';by[k]=(by[k]||0)+i.amt});
 el.innerHTML=`<div class="whob">${[['me',L2('Мои','Мої')],['other',pn],['all',L2('Все','Всі')]].map(([k,n])=>`<button type="button" data-who="${k}" aria-pressed="${w===k}">${esc(n)}</button>`).join('')}</div>${w==='all'&&Object.keys(by).length>1?`<p class="whos">${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${esc(k)} ${fmt0(v)}`).join(' · ')} <span>${L2('за месяц','за місяць')}</span></p>`:''}`}
$('#v-list').addEventListener('click',e=>{const b=e.target.closest('[data-who]');if(b){S.ui.who=b.dataset.who;save();render()}});
let pullT=0;const sharedPull=()=>{if(S.shared&&S.url&&!S.queue.length&&navigator.onLine&&Date.now()-pullT>30000&&$('#sheet').hidden){pullT=Date.now();pull(false)}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(sharedPull,800)});
setInterval(()=>{if(!document.hidden)sharedPull()},120000);
{const h=location.hash.match(/^#join=([A-Za-z0-9_-]+)/);if(h)setTimeout(()=>openJoin('FIN1-'+h[1]),900)}
/* ---------- 1.3: аналитика из «Мои финансы» 2.2 ---------- */
const MAND_RE=/жиль|житл|аренд|оренд|интернет|інтернет|связь|зв.яз|подписк|підписк|страхов|страхув|налог|податк/i;
const isRecNote=n=>/\((регулярный|годовой)\)$/.test(n||'');
const isMand=(b,n)=>{const c=cats(b,'exp').find(c=>c.n===n);return c&&c.m!=null?!!c.m:MAND_RE.test(n||'')};
const isMandItem=i=>i.type==='exp'&&(isMand(i.book,i.cat)||isRecNote(i.note));
function mandBlock(its,b){const ex=its.filter(i=>i.type==='exp'&&i.cat!==CORR&&!isMir(i)),E=exp(ex);if(!E)return'';const M=exp(ex.filter(isMandItem)),Fl=E-M,pm=Math.round(M/E*100);
 const top=group(ex.filter(i=>!isMandItem(i)),'cat').slice(0,3).map(x=>esc(x[0])).join(', ');
 return `<section class="sec gl"><h2>Обязательные и гибкие</h2><div class="mfb"><i style="width:${pm}%"></i><em style="width:${100-pm}%"></em></div>
 <div class="kpis" style="grid-template-columns:1fr 1fr;margin-top:10px"><div><small>Обязательные · ${pm}%</small><b>${fmt0(M)}</b></div><div><small>Гибкие · ${100-pm}%</small><b>${fmt0(Fl)}</b></div></div>
 <p class="h">Обязательные — жильё, связь, страховки, налоги и регулярные платежи: их почти не урежешь. Экономить реально только на гибких${top?`, больше всего ушло на ${top}`:''}. Какая категория обязательная, можно поменять в «Категориях».</p></section>`}
// магазины
const shopKey=n=>{const sg=String(n||'').match(/^(?:в|возврат из) «(.+)»$/);if(sg)return{key:'goal:'+sg[1],name:'Копилка «'+sg[1]+'»'};n=String(n||'').replace(/\s*\((регулярный|годовой|PayPal)\)$/,'').trim();if(!n||/^Из таблицы|из НЗ|из копилки|^Коррект/i.test(n))return null;const s=shopInfo(n);return{key:s.key||n.toLowerCase(),name:s.cat?s.name:n}};
let shopN=3;
function shopsTab(b){const ms=[];for(let k=shopN-1;k>=0;k--)ms.push(addM(curYM(),-k));const its=items(b).filter(i=>i.type==='exp'&&ms.includes(i.date.slice(0,7))&&i.cat!==CORR);
 const G={};let noN=0,noS=0;for(const i of its){const k=shopKey(i.note);if(!k){noN++;noS+=i.amt;continue}const g=G[k.key]||(G[k.key]={n:k.name,s:0,c:0,cats:{}});g.s+=i.amt;g.c++;g.cats[i.cat]=(g.cats[i.cat]||0)+i.amt}
 const L=Object.values(G).sort((a,b)=>b.s-a.s).slice(0,15),mx=L[0]?L[0].s:1;
 let h=`<div class="tabs">${[[1,'Этот месяц'],[3,'3 месяца'],[12,'12 месяцев']].map(([k,n])=>`<button type="button" data-shopn="${k}" aria-pressed="${k===shopN}">${n}</button>`).join('')}</div>`;
 if(!L.length)return h+`<p class="empty gl">Магазины берутся из комментариев к тратам. Пишите в комментарий, где покупали («REWE», «Lidl»), или добавляйте траты через сверку с выпиской — там названия есть сами.</p>`;
 h+=`<section class="sec gl"><h2>Где тратите больше всего</h2>${L.filter(g=>g.s>0.005).map(g=>{const c=catObj(b,'exp',Object.entries(g.cats).sort((x,y)=>y[1]-x[1])[0][0]);return `<div class="row">${icBox(c)}<div class="b"><div class="bl"><span>${esc(g.n)}</span><b>${fmt0(g.s)}</b></div><div class="tr"><i style="width:${(g.s/mx*100).toFixed(1)}%;background:${esc(c.c)}"></i></div><div class="sub">${g.cats[SAVCAT]!=null?'отложено на цель':`${g.c} ${plur(g.c,'покупка','покупки','покупок')}`}${shopN>1?` · ≈ ${fmt0(g.s/shopN)} в месяц`:''}${g.cats[SAVCAT]!=null?'':` · в среднем ${fmt(g.s/g.c)}`}</div></div></div>`}).join('')}
 ${noN?`<p class="h">Без комментария: ${noN} ${plur(noN,'трата','траты','трат')} на ${fmt0(noS)}, они в список не попали.</p>`:''}</section>`;return h}
// окупаемость бизнеса
S.biz0=S.biz0||[];
function roiTab(){const its=items('b'),E=exp(its)+S.biz0.reduce((s,x)=>s+x.amt,0),I=inc(its),bal=r2(I-E);
 const ms=[...new Set(its.map(i=>i.date.slice(0,7)))].sort();let cum=-S.biz0.reduce((s,x)=>s+x.amt,0),when=null;for(const m of ms){const a=inMonth('b',m);cum+=inc(a)-exp(a);if(cum>=0&&!when)when=m;if(cum<0)when=null}
 const last=[];for(let k=11;k>=0;k--){const m=addM(curYM(),-k);const a=inMonth('b',m);last.push([m,r2(inc(a)-exp(a))])}const mx=Math.max(1,...last.map(x=>Math.abs(x[1])));
 return `<section class="sec gl"><h2>Окупаемость</h2><div class="kpis"><div><small>Вложено</small><b>${fmt0(E)}</b></div><div><small>Вернулось</small><b>${fmt0(I)}</b></div><div><small>${bal>=0?'В плюсе':'До окупаемости'}</small><b style="color:${bal>=0?'var(--pos)':'#F2D27A'}">${fmt0(Math.abs(bal))}</b></div></div>
 <div class="mfb roi"><i style="width:${E?Math.min(100,I/E*100).toFixed(1):0}%"></i></div>
 <p class="h">${bal>=0?`🎉 Бизнес окупился: продажи покрыли все вложения${when?` (в плюсе с ${esc(new Date(when+'-01T12:00').toLocaleDateString(LOC,{day:'numeric',month:'long',year:'numeric'}).replace(/\s*(г|р)\.?$/,''))})`:''}.`:`Окупилось ${E?Math.round(I/E*100):0}%.`} Считаются все расходы и доходы раздела «Бизнес» за всё время${S.biz0.length?' плюс стартовые вложения':''}.</p>
 <button type="button" class="btn ghost wide" data-biz0="1">Стартовые вложения${S.biz0.length?` (${S.biz0.length}) · ${fmt0(S.biz0.reduce((s,x)=>s+x.amt,0))}`:''}</button></section>
 <section class="sec gl"><h2>Прибыль по месяцам</h2><div class="pbars">${last.map(([m,v])=>`<div class="pb"><div class="pbc"><i class="${v<0?'neg':''}" style="height:${(Math.abs(v)/mx*100).toFixed(1)}%"></i></div><small>${esc(mName(m,{month:'short'}).replace('.','').slice(0,3))}</small></div>`).join('')}</div>
 <p class="h">За 12 месяцев: ${fmtS(Math.round(last.reduce((s,x)=>s+x[1],0))).replace(/,00/,'')}. Зелёное — прибыль, красное — месяц в минусе.</p></section>`}
function openBiz0(){const draw=()=>openSheet(`<h2>Стартовые вложения</h2><p class="sub" style="margin-top:-4px">То, что купили до начала учёта: принтер, первый пластик. Учитывается только в окупаемости, итоги прошлых месяцев не меняются.</p>
 ${S.biz0.length?S.biz0.map((x,k)=>`<div class="bl" style="padding:8px 0;border-bottom:1px solid var(--edge)"><span>${esc(x.n)}${x.date?` <small class="sub">· ${esc(x.date.slice(0,7))}</small>`:''}</span><span><b>${fmt(x.amt)}</b> <button type="button" class="lnk" data-a="del" data-k="${k}" style="color:#E26D7A">✕</button></span></div>`).join(''):''}
 <label class="f">Что купили<input class="fld" id="b0n" placeholder="Bambu Lab A1"></label><label class="f">Сумма, ${CS}<input class="fld" id="b0a" inputmode="decimal" placeholder="349"></label><label class="f">Когда (примерно, можно пусто)<input class="fld" id="b0d" type="month"></label>
 <button type="button" class="btn wide" data-a="add">Добавить</button>`,{click(a,b){
  if(a==='add'){const n=$('#b0n').value.trim(),v=parseFloat(($('#b0a').value||'').replace(',','.'));if(!n||!(v>0)){toast('Введите название и сумму');return}S.biz0.push({id:newId(),n,amt:r2(v),date:$('#b0d').value?$('#b0d').value+'-01':''});save();draw();renderAn()}
  else if(a==='del'){S.biz0.splice(+b.dataset.k,1);save();draw();renderAn()}}});draw()}
// итоги года
let yrY=new Date().getMonth()<1?new Date().getFullYear()-1:new Date().getFullYear();
function yrTab(b){const ys=[...new Set(items(b).map(i=>+i.date.slice(0,4)))].sort();if(!ys.includes(yrY)&&ys.length)yrY=ys[ys.length-1];
 const a=items(b).filter(i=>i.date.startsWith(String(yrY))&&i.cat!==CORR),E=exp(a),I=inc(a),pa=items(b).filter(i=>i.date.startsWith(String(yrY-1))&&i.cat!==CORR),pE=exp(pa),pI=inc(pa);
 let h=`<div class="tabs">${ys.map(y=>`<button type="button" data-yr="${y}" aria-pressed="${y===yrY}">${y}</button>`).join('')}</div>`;if(!a.length)return h+`<p class="empty gl">За ${yrY} год записей нет.</p>`;
 const ms=[];for(let k=1;k<=12;k++){const m=`${yrY}-${pad(k)}`,x=inMonth(b,m);if(x.length)ms.push([m,exp(x),inc(x)-exp(x)])}
 const big=ms.slice().sort((x,y)=>y[1]-x[1])[0],best=ms.slice().sort((x,y)=>y[2]-x[2])[0],gc=group(a.filter(i=>i.type==='exp'),'cat').slice(0,5);
 const G={};for(const i of a.filter(i=>i.type==='exp'&&!isMir(i))){const k=shopKey(i.note);if(k){(G[k.key]=G[k.key]||{n:k.name,s:0}).s+=i.amt}}const sh=Object.values(G).sort((x,y)=>y.s-x.s).slice(0,3);
 const cmp=(v,p)=>p>0?` <small class="${v>p?'tup':'tdn'}">${v>p?'↑':'↓'} ${Math.abs(Math.round((v/p-1)*100))}% к ${yrY-1}</small>`:'';
 const sr=I>0?Math.round((I-E)/I*100):0;
 h+=`<section class="sec gl yr"><h2>${b==='b'?'Бизнес':'Ваш'} ${yrY} год</h2><div class="kpis"><div><small>Доходы</small><b>${fmt0(I)}</b>${cmp(I,pI)}</div><div><small>Расходы</small><b>${fmt0(E)}</b>${cmp(E,pE)}</div><div><small>${I-E>=0?'Осталось':'Минус'}</small><b>${fmt0(Math.abs(I-E))}</b></div></div>
 <div class="yrl">${I>0?`<p>💰 Отложено <b>${sr}%</b> от доходов${sr>=20?' — отличный результат':sr>=10?' — хорошо':''}.</p>`:''}
 ${big?`<p>📈 Самый дорогой месяц — <b>${esc(mName(big[0],{month:'long'}))}</b>: ${fmt0(big[1])}.</p>`:''}
 ${best&&ms.length>1?`<p>🏆 Лучший месяц — <b>${esc(mName(best[0],{month:'long'}))}</b>: ${best[2]>=0?'осталось':'минус'} ${fmt0(Math.abs(best[2]))}.</p>`:''}
 <p>🧾 Записей: <b>${a.length}</b>, в среднем ${fmt(E/((+yrY===new Date().getFullYear()?Math.ceil((new Date()-new Date(yrY,0,1))/864e5):365)))} в день.</p>
 ${sh.length?`<p>🛒 Чаще всего платили: ${sh.map(x=>`<b>${esc(x.n)}</b> ${fmt0(x.s)}`).join(', ')}.</p>`:''}</div></section>
 <section class="sec gl"><h2>Куда ушли деньги</h2>${catRows(gc,b,'exp')}</section>`;return h}
function yrOffer(){const d=new Date(),y=d.getFullYear()-1;if(d.getMonth()!==0||d.getDate()>20||S.yrShown===y||!S.items.some(i=>i.date.startsWith(String(y))))return;S.yrShown=y;save();
 setTimeout(()=>openSheet(`<div class="wm">${ic('gift')}</div><h2>Итоги ${y} года готовы</h2><p class="sub">Сколько заработали и потратили, лучший и самый дорогой месяц, куда ушло больше всего.</p><div class="act"><button type="button" class="btn ghost" data-a="no">Потом</button><button type="button" class="btn" data-a="go">Посмотреть</button></div>`,{click(a){closeSheet();if(a==='go'){yrY=y;anTab='yr';view='an';render();scrollTo(0,0)}}}),1800)}
// машина
const isFuel=n=>/топлив|бензин|заправ|пальне|паливо/i.test(n||'')&&!/мий|мойк/i.test(n||'');
const numIn=v=>{const x=parseFloat(String(v||'').replace(/\s/g,'').replace(',','.'));return isNaN(x)?null:x};
function fuelFills(){return S.items.filter(i=>i.book==='p'&&i.type==='exp'&&isFuel(i.cat)&&(i.lit||i.odo)).sort((a,b)=>(a.odo&&b.odo?a.odo-b.odo:0)||a.date.localeCompare(b.date)||a.ts-b.ts)}
function fuelSegs(){const F=fuelFills(),out=[];let st=-1;
 for(let k=0;k<F.length;k++){const f=F[k];if(!f.odo||f.full===false)continue;if(st<0){st=k;continue}
  const p=F[st],part=F.slice(st+1,k+1),km=f.odo-p.odo;st=k;if(km<=0||km>2500)continue;if(part.some(x=>!x.lit))continue;const L=part.reduce((s,x)=>s+x.lit,0),eur=part.reduce((s,x)=>s+x.amt,0);out.push({d:f.date,km,L:r2(L),eur:r2(eur),c:L/km*100,pk:eur/km})}
 return out}
function carTab(){const F=fuelFills(),G=fuelSegs();
 if(!F.length)return `<p class="empty gl">Здесь будет расход машины. При записи траты в категории «Авто: топливо» появятся поля: литры, пробег по одометру и «полный бак». Расход посчитается по двум полным бакам подряд.</p>`;
 const last=G[G.length-1],avg=G.length?G.slice(-6).reduce((s,x)=>s+x.c,0)/Math.min(6,G.length):0,ppk=G.length?G.reduce((s,x)=>s+x.eur,0)/G.reduce((s,x)=>s+x.km,0):0;
 const base=G.length>=4?G.slice(-8,-2).reduce((s,x)=>s+x.c,0)/G.slice(-8,-2).length:0,warn=base&&G.slice(-2).every(x=>x.c>base*1.15);
 const y=String(new Date().getFullYear()),m=curYM(),kmIn=p=>{const a=F.filter(x=>x.odo&&x.date.startsWith(p)),b=F.filter(x=>x.odo&&x.date<p).pop();const xs=(b?[b]:[]).concat(a);return xs.length>1?xs[xs.length-1].odo-xs[0].odo:0};
 const lp=F.filter(x=>x.lit).slice(-1)[0],mx=Math.max(1,...G.slice(-12).map(x=>x.c));
 return `${warn?`<section class="sec gl warnc"><h2>⚠️ Расход вырос</h2><p class="h" style="margin-top:0">Последние два бака: ${G.slice(-2).map(x=>x.c.toFixed(1).replace('.',',')).join(' и ')} л/100 км, обычно ${base.toFixed(1).replace('.',',')}. Если ездили как обычно, стоит проверить давление в шинах, свечи и лямбда-зонд.</p></section>`:''}
 <section class="sec gl"><h2>Машина</h2><div class="kpis"><div><small>Последний бак</small><b>${last?last.c.toFixed(1).replace('.',','):'—'}</b><small>л/100 км</small></div><div><small>Средний</small><b>${avg?avg.toFixed(1).replace('.',','):'—'}</b><small>л/100 км</small></div><div><small>Километр</small><b>${ppk?fmt(ppk):'—'}</b><small>${ppk?fmt0(ppk*100)+' на 100 км':''}</small></div></div>
 <p class="h">${G.length?'':'Расход появится после второго полного бака. '}Пробег: в этом месяце ${kmIn(m).toLocaleString(LOC)} км, в этом году ${kmIn(y).toLocaleString(LOC)} км.${lp?` Литр в последний раз: ${fmt(lp.amt/lp.lit)}.`:''}</p></section>
 ${G.length?`<section class="sec gl"><h2>Расход по бакам</h2><div class="pbars">${G.slice(-12).map(x=>`<div class="pb"><div class="pbc"><i class="fu${base&&x.c>base*1.15?' neg':''}" style="height:${(x.c/mx*100).toFixed(1)}%"></i></div><small>${x.c.toFixed(1).replace('.',',')}</small></div>`).join('')}</div>
 ${G.slice(-5).reverse().map(x=>`<div class="bl" style="padding:6px 0"><span>${esc(fmtDate(x.d))} · ${x.km} км · ${String(x.L).replace('.',',')} л</span><b>${x.c.toFixed(1).replace('.',',')} л/100</b></div>`).join('')}</section>`:''}`}
function migrate22(){if(S.mig22)return;S.mig22=1;const L=S.cats&&S.cats.p&&S.cats.p.exp;
 for(const[o0,NF,NW]of[['Авто: топливо и мойка','Авто: топливо','Авто: мойка и уход'],['Авто: пальне й мийка','Авто: пальне','Авто: мийка й догляд']]){
  if(S.items.some(i=>i.book==='p'&&i.cat===o0)){S.items.forEach(i=>{if(i.book==='p'&&i.type==='exp'&&i.cat===o0)i.cat=NF});if(S.url)S.queue.push({op:'rename',book:'p',type:'exp',from:o0,to:NF})}
  if(!L)continue;const k=L.findIndex(c=>c.n===o0);if(k<0)continue;L[k].n=NF;S.recur.forEach(r=>{if(r.book==='p'&&r.cat===o0)r.cat=NF});
  if(S.limits['p|'+o0]!=null){S.limits['p|'+NF]=S.limits['p|'+o0];delete S.limits['p|'+o0]}
  if(!L.some(c=>c.n===NW))L.splice(k+1,0,{n:NW,i:'car',c:'#4FA3D9',h:false});if(S.url)S.queue.push({op:'cats'})}
 save()}
/* ---------- 2.3: копилки — взнос это расход «Накопления», покупка из копилки — нет ---------- */
const SAVCAT='Накопления';
const foreign=i=>!!(S.shared&&i.by&&i.by!==S.me);
function isMir(i){return !!i&&i.book==='p'&&i.cat==='Накопления'&&i.type==='exp'}
function ensureSavCat(){const L=S.cats&&S.cats.p&&S.cats.p.exp;if(!L||L.some(c=>c.n===SAVCAT))return;L.push({n:SAVCAT,i:'piggy',c:'#8E7CC3',h:true});save()}
// запись-расход, зеркало движения: взнос +, возврат −
function mirrorPot(pot){if(!pot||pot==='nz')return;let run=0;const g=S.goals.find(x=>x.id===pot),nm=g?g.name:'цель';
 for(const m of S.mov.filter(m=>m.pot===pot&&(m.kind==='sin'||m.kind==='sback')).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.ts-b.ts)){
  // «уже было отложено» в расход не входило, поэтому и возврат таких денег расход не уменьшает
  const before=m.kind==='sin'&&(!m.pay||m.pay==='before'),v=m.kind==='sin'?(before?0:m.amt):-Math.min(m.amt,Math.max(0,run));run=r2(run+v);
  const id='S'+m.id,k=S.items.findIndex(i=>i.id===id),old=k>=0?S.items[k]:null;
  if(Math.abs(v)<0.005){if(old)unmirror(m.id);continue}
  ensureSavCat();
  const it={id,ts:m.ts,book:'p',type:'exp',amt:r2(v),cat:SAVCAT,pay:m.kind==='sin'?(m.pay||'Карта'):m.place==='card'?'Карта':'Наличные',date:m.date,note:old&&!g?old.note:(m.kind==='sin'?'в':'возврат из')+' «'+nm+'»',goal:pot};if(S.shared){it.by=old&&old.by||S.me||'';it.shared=1}
  if(old&&['amt','cat','pay','date','note'].every(f=>old[f]===it[f]))continue;
  if(old)S.items[k]=it;else S.items.push(it);enqueue('upsert',it)}}
const mirrorMov=m=>mirrorPot(m.pot);
function unmirror(id){const k=S.items.findIndex(i=>i.id==='S'+id);if(k>=0){const it=S.items[k];S.items.splice(k,1);enqueue('delete',it)}}
function migrate23(){ensureSavCat();if(S.mig23)return;S.mig23=1;
 S.items.forEach(i=>{if(i.sav&&i.sav!=='nz'&&i.type==='exp'){i.type='pot';enqueue('upsert',i)}});
 const n0=S.items.length,p0=S.items.filter(i=>i.type==='pot').length;[...new Set(S.mov.map(m=>m.pot).filter(Boolean))].forEach(mirrorPot);S.mig23n=S.items.length-n0+p0;save()}
const activeGoals=()=>S.goals.filter(g=>!g.done&&potBal(g.id)<g.target-0.005);
// на главной до трёх закреплённых целей, сменяются по очереди; ничего не закреплено — первая незакрытая
const PINMAX=3,STRIP_MS=5000;let stripI=0,stripHold=0,stripT=0;
function stripGoals(){const A=S.goals.filter(g=>!g.done),ids=S.ui.goalPins||(S.ui.goalPin?[S.ui.goalPin]:[]),P=ids.map(id=>A.find(g=>g.id===id)).filter(Boolean).slice(0,PINMAX);if(P.length)return P;const f=activeGoals()[0]||A[0];return f?[f]:[]}
const pinnedGoal=()=>{const L=stripGoals();return L[stripI%(L.length||1)]||null};
const pinOn=G=>G.pin!=null?G.pin:!S.goals.length||stripGoals().some(g=>g.id===G.id);
function stripIn(g){const b=potBal(g.id),p=g.target?Math.max(0,Math.min(1,b/g.target)):0;return `<span class="gic">${ic(g.i)}</span><span class="gtx"><span class="gl1"><b>${esc(g.name)}</b><small>${fmt0(b)} / ${fmt0(g.target)}</small></span><span class="gbar"><i style="width:${(p*100).toFixed(1)}%"></i></span></span><span class="gpc">${Math.floor(p*100)}%</span>`}
function goalStrip(){if(S.book!=='p')return'';const L=stripGoals();if(!L.length)return'';if(stripI>=L.length)stripI=0;const g=L[stripI];
 return `<button type="button" class="gstrip gl" data-goal="${esc(g.id)}" style="--gc:${esc(g.c)}"><span class="gin">${stripIn(g)}</span></button>${L.length>1?`<div class="gdots" aria-hidden="true">${L.map((x,k)=>`<i class="${k===stripI?'on':''}" style="--gc:${esc(x.c)}"></i>`).join('')}</div>`:''}`}
function stripGo(d){const L=stripGoals(),el=$('#wal .gstrip'),old=el&&el.querySelector('.gin');if(!old||L.length<2)return;stripI=(stripI+d+L.length)%L.length;
 const put=()=>{const E=$('#wal .gstrip'),g=stripGoals()[stripI];if(!E||!g)return;E.dataset.goal=g.id;E.style.setProperty('--gc',g.c);E.querySelector('.gin').className='gin '+(d>0?'inr':'inl');E.querySelector('.gin').innerHTML=stripIn(g);document.querySelectorAll('.gdots i').forEach((x,k)=>x.classList.toggle('on',k===stripI))};
 clearTimeout(stripT);if(document.documentElement.dataset.anim==='off')return put();old.className='gin '+(d>0?'outl':'outr');stripT=setTimeout(put,220)}
setInterval(()=>{if(document.hidden||view!=='list'||S.book!=='p'||!$('#sheet').hidden||Date.now()<stripHold||document.documentElement.dataset.anim!=='full')return;stripGo(1)},STRIP_MS);
{const W=$('#wal');let x0=null,y0=0,sw=0;W.addEventListener('touchstart',e=>{x0=e.target.closest('.gstrip')?e.touches[0].clientX:null;y0=e.touches[0].clientY;if(x0!=null)stripHold=Date.now()+12000},{passive:true});
 W.addEventListener('touchend',e=>{if(x0==null)return;const t=e.changedTouches[0],dx=t.clientX-x0;x0=null;if(Math.abs(dx)<35||Math.abs(dx)<Math.abs(t.clientY-y0)*1.3)return;sw=Date.now();stripHold=sw+12000;vib(8);stripGo(dx<0?1:-1)},{passive:true});
 W.addEventListener('click',e=>{if(Date.now()-sw<400&&e.target.closest('.gstrip')){e.stopPropagation();e.preventDefault()}},true)}
// быстрое «Отложить» из окна «+»
function openQuickSave(amt0,date0){const A=activeGoals().length?activeGoals():S.goals;if(!A.length)return;
 const pg=pinnedGoal(),Q={g:(A.includes(pg)?pg:A[0]).id,a:amt0>0?String(amt0).replace('.',','):'',pay:S.ui.lastPay==='Наличные'?'Наличные':'Карта',d:date0||today()};
 const draw=()=>{const g=S.goals.find(x=>x.id===Q.g),b=potBal(g.id),v=parseAmt(Q.a)||0,p=g.target?Math.min(1,(b+v)/g.target):0;
  openSheet(`<div class="wm">${ic('piggy')}</div><h2>Отложить</h2>
  ${A.length>1?`<p class="lab">На какую цель</p><div class="chips gch">${A.map(x=>`<button type="button" data-a="g" data-v="${esc(x.id)}" aria-pressed="${x.id===Q.g}">${ic(x.i)} ${esc(x.name)}</button>`).join('')}</div>`:`<p class="sub" style="margin-top:-4px">На цель «${esc(g.name)}»</p>`}
  <label class="f">Сумма, ${CS}<input class="fld" id="qsum" inputmode="decimal" value="${esc(Q.a)}" placeholder="50"></label>
  <div class="tr" style="height:10px;margin:4px 0 2px"><i id="qsbar" style="width:${(p*100).toFixed(1)}%;background:${esc(g.c)};transition:width .3s"></i></div><p class="sub" id="qspr">${fmt0(b+v)} ${L2('из','із')} ${fmt0(g.target)} · ${Math.floor(p*100)}%</p>
  <p class="lab">Откуда</p><div class="seg"><button type="button" data-a="p" data-v="Наличные" aria-pressed="${Q.pay==='Наличные'}">Наличные</button><button type="button" data-a="p" data-v="Карта" aria-pressed="${Q.pay==='Карта'}">Карта</button></div>
  <p class="sub" style="margin-top:6px">${Q.pay==='Карта'?'Деньги остаются на карте, но помечаются как отложенные.':'Наличные перекладываются в отдельный конверт.'}</p>
  <button type="button" class="fld selb" data-a="d" style="margin-top:10px">${ic('cal')}<span>${esc(fmtDate(Q.d))}</span></button>
  <p class="err" id="qserr"></p><button type="button" class="btn wide" data-a="ok">${ic('check')} Отложить</button>`,{click(a,b2){const keep=()=>{const q=$('#qsum');if(q)Q.a=q.value};
   if(a==='g'){keep();Q.g=b2.dataset.v;draw()}else if(a==='p'){keep();Q.pay=b2.dataset.v;draw()}
   else if(a==='d'){keep();calPick({value:Q.d,onPick:d=>{Q.d=d;draw()}})}
   else if(a==='ok'){keep();const v=r2(parseAmt(Q.a));if(!(v>0)){$('#qserr').textContent='Введите сумму';return}
    const g=S.goals.find(x=>x.id===Q.g),m={id:newId(),ts:Date.now(),date:Q.d,kind:'sin',pot:Q.g,place:Q.pay==='Карта'?'card':'env',amt:v,pay:Q.pay};S.ui.lastPay=Q.pay;addMov(m);save();closeSheet();view='list';render();
    play(S.snd.inc);vib([20,60,20]);piggyDrop();
    if(!g.celebrated&&potBal(g.id)>=g.target){g.celebrated=true;save();confetti();toast(`Цель «${g.name}» собрана!`,null,5000)}
    else toast('Отложено '+fmt0(v),()=>{delMov(m.id);save();render()})}}},g.c)};draw()}
document.addEventListener('input',e=>{if(e.target.id!=='qsum')return;const sel=document.querySelector('.gch [aria-pressed=true]'),G=S.goals.find(x=>x.id===(sel?sel.dataset.v:(pinnedGoal()||S.goals[0]||{}).id)),bar=$('#qsbar');if(!G||!bar)return;const v=parseAmt(e.target.value)||0,t=potBal(G.id)+v,p=G.target?Math.min(1,t/G.target):0;bar.style.width=(p*100)+'%';$('#qspr').textContent=`${fmt0(t)} ${L2('из','із')} ${fmt0(G.target)} · ${Math.floor(p*100)}%`});
/* ---------- «Что нового»: один раз после обновления; скрипт таблицы обновлять не обязательно ---------- */
const NEWS='1.4',scriptOld=()=>!!S.url&&!S.joined&&!(S.scriptV>=3);
function openNews(){const it=(i,t,d)=>`<div class="nw"><span class="ic">${ic(i)}</span><span><b>${t}</b><small>${d}</small></span></div>`;
 openSheet(`<div data-nt><h2>${L2('Что нового в 1.4','Що нового в 1.4')}</h2><p class="lab" style="margin-top:0">${L2('Копилками стало удобнее пользоваться. Настраивать ничего не нужно.','Скарбничками стало зручніше користуватися. Налаштовувати нічого не треба.')}</p>
 ${it('target',L2('Цель на главном экране','Ціль на головному екрані'),L2('Тонкая полоска: сколько собрано и сколько процентов. Можно показать до трёх целей, они сменяются по очереди. Нет целей — нет и полоски.','Тонка смужка: скільки зібрано й скільки відсотків. Можна показати до трьох цілей, вони змінюються по черзі. Немає цілей — немає й смужки.'))}
 ${it('plus',L2('Отложить через «+»','Відкласти через «+»'),L2('Рядом с «Расход» и «Доход» появится «Отложить», когда у вас есть цель.','Поруч із «Витрата» і «Дохід» з\'явиться «Відкласти», коли у вас є ціль.'))}
 ${it('piggy',L2('Отложенное считается расходом месяца','Відкладене вважається витратою місяця'),L2('Отдельной строкой «Накопления». Так видно, сколько на самом деле можно тратить. Когда купите вещь из копилки, второй раз расход не посчитается.','Окремим рядком «Заощадження». Так видно, скільки насправді можна витрачати. Коли купите річ зі скарбнички, витрата вдруге не порахується.')+(S.mig23n>0?' '+L2('Прошлые взносы и покупки из копилок пересчитаны так же, поэтому итоги прошлых месяцев могли измениться. Кошельки остались прежними.','Минулі внески й покупки зі скарбничок перераховано так само, тому підсумки минулих місяців могли змінитися. Гаманці лишилися такими ж.'):''))}
 ${it('gift',L2('Больше значков для целей','Більше значків для цілей'),L2('Ноутбук, велосипед, лыжи, отпуск, свадьба и другие.','Ноутбук, велосипед, лижі, відпустка, весілля та інші.'))}
 ${scriptOld()?`<div class="nwb"><b>${L2('Скрипт в таблице можно не обновлять','Скрипт у таблиці можна не оновлювати')}</b><p>${L2('Приложение и так всё считает правильно. Новый скрипт нужен только для того, чтобы покупка из копилки не считалась второй раз в самой таблице и в письме с итогами месяца.','Застосунок і так усе рахує правильно. Новий скрипт потрібен лише для того, щоб покупка зі скарбнички не рахувалася вдруге в самій таблиці й у листі з підсумками місяця.')}</p><button type="button" class="btn ghost wide" data-a="how">${L2('Как обновить','Як оновити')}</button></div>`:''}
 <button type="button" class="btn wide" data-a="ok">${L2('Понятно','Зрозуміло')}</button></div>`,{click(a){if(a==='ok')closeSheet();else if(a==='how')openScriptUpd()}})}
function openScriptUpd(){const st=(n,t,x)=>`<div class="nw"><span class="ic nn">${n}</span><span><small>${t}</small>${x||''}</span></div>`;
 openSheet(`<div data-nt><h2>${L2('Как обновить скрипт','Як оновити скрипт')}</h2><p class="lab" style="margin-top:0">${L2('Удобнее с компьютера, займёт пару минут. Записи и адрес не изменятся.','Зручніше з комп\'ютера, займе кілька хвилин. Записи й адреса не зміняться.')}</p>
 ${st(1,L2('Скопируйте новый код.','Скопіюйте новий код.'),`<button type="button" class="btn ghost" data-a="code" style="margin-top:8px">${ic('copy')} ${L2('Скопировать код','Скопіювати код')}</button>`)}
 ${st(2,L2('Откройте свою таблицу: «Расширения → Apps Script». Удалите старый код, вставьте новый и нажмите 💾.','Відкрийте свою таблицю: «Розширення → Apps Script». Видаліть старий код, вставте новий і натисніть 💾.'))}
 ${st(3,L2('«Управление развёртываниями → ✏️ → Новая версия → Развернуть». Именно «Новая версия», иначе останется старый код.','«Керування розгортаннями → ✏️ → Нова версія → Розгорнути». Саме «Нова версія», інакше залишиться старий код.'))}
 <p class="sub" id="suo"></p><div class="act"><button type="button" class="btn ghost" data-a="ok">${L2('Закрыть','Закрити')}</button><button type="button" class="btn" data-a="chk">${L2('Проверить','Перевірити')}</button></div></div>`,{async click(a){
  if(a==='ok')closeSheet();
  else if(a==='code'){try{const t=await (await fetch('apps-script/Code.gs',{cache:'no-cache'})).text();await navigator.clipboard.writeText(t);toast(L2('Код скопирован, вставьте его в Apps Script','Код скопійовано, вставте його в Apps Script'))}catch(e){toast(L2('Не получилось скопировать: ','Не вдалося скопіювати: ')+(e.message||e))}}
  else if(a==='chk'){const o=$('#suo');o.textContent=L2('Проверяю…','Перевіряю…');try{await api();save();if(S.scriptV>=3){S.items.filter(i=>i.type==='pot'&&!foreign(i)).forEach(i=>enqueue('upsert',i));o.textContent=L2('Готово, скрипт новый ✓','Готово, скрипт новий ✓')}else o.textContent=L2('Пока отвечает старый скрипт. Проверьте шаг 3: нужна «Новая версия».','Поки відповідає старий скрипт. Перевірте крок 3: потрібна «Нова версія».')}catch(e){o.textContent=L2('Нет связи: ','Немає зв\'язку: ')+(e.message||e)}}}})}
function newsOffer(fresh){if(S.newsV===NEWS)return;if(fresh){S.newsV=NEWS;save();return}
 let n=0;const t=setInterval(()=>{if(++n>200)return clearInterval(t);if(document.hidden||!$('#lock').hidden||!$('#sheet').hidden)return;clearInterval(t);S.newsV=NEWS;save();openNews()},1500)}
$('#book').hidden=!S.ui.biz;applyUI();
migrate22();migrate23();applyAnim();applyRecur();render();showLock();remind();yrOffer();
newsOffer(!S.setup);
if(!S.setup)openSetup();
setTimeout(inboxPull,1500);
if(navigator.onLine)setTimeout(()=>fetchRates(today()).catch(()=>{}),2500);
S.mov=S.mov.filter(m=>!(m.kind==='sout'&&m.item&&S.items.some(i=>i.id===m.item)));
if(S.url&&!S._movSync){S._movSync=1;S.mov.forEach(m=>S.queue.push({op:'mupsert',id:m.id}));save()}
if(S._migrated){delete S._migrated;await doBackup('перенос в новое хранилище',true);await writeFile()}
setTimeout(()=>autoBackup().catch(e=>logErr('Копия: '+e.message)),3000);
{const pr=pendingRep();if(pr&&S.repAsk!==today()){S.repAsk=today();save();setTimeout(()=>{if($('#lock').hidden&&$('#sheet').hidden)openReport(pr)},900)}}
if(S.url){flush();if(!S.items.length)pull(false)}
/* офлайн-кэш для iPhone-версии */
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').then(r=>{r.addEventListener('updatefound',()=>{const w=r.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)toast(L2('Вышло обновление — закройте и откройте приложение','Вийшло оновлення — закрийте й відкрийте застосунок'),null,6000)})})}).catch(()=>{});
})();
