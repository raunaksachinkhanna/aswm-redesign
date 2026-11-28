'use strict';
// Thousands grouping: none, Western (5,000 or 5 000) or Indian (1,00,000). One separator style per value.
const GROUPED=/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,2}(?: \d{2})* \d{3})$/;
// n = input length, capped at 32 before any regex work. Time O(n), auxiliary space O(n) for the normalised copy.
// Trade-off: strict grouping rejects "1,5" (a decimal comma in many locales) instead of silently reading 15.
function parseQuantity(str,gramsPerPiece=1500){
  if(typeof str!=='string'&&typeof str!=='number')return null;
  const s=String(str).replace(/[\u00a0\u202f]/g,' ').trim();
  if(s.length>32||!GROUPED.test(s))return null;
  const digits=s.replace(/[, ]/g,'');
  if(digits[0]==='0')return null;
  const n=Number(digits);
  return Number.isSafeInteger(n)&&Number.isSafeInteger(n*gramsPerPiece)?n:null;
}
// n = 1 (two integers). Time O(1), auxiliary space O(1): at most two [count, piecesPerBale] groups.
// Trade-off: groups, not one entry per bale, so 999,999,999 pieces costs the same as 10.
function packBales(quantity,perBale,mode='extra'){
  if(!Number.isSafeInteger(quantity)||quantity<0)throw new RangeError('quantity must be a whole number, 0 or more');
  if(!Number.isSafeInteger(perBale)||perBale<1)throw new RangeError('perBale must be a whole number, 1 or more');
  if(mode!=='extra'&&mode!=='merge')throw new RangeError('mode must be "extra" or "merge"');
  if(quantity===0)return [];
  const full=Math.floor(quantity/perBale),rest=quantity%perBale;
  if(full===0)return [[1,quantity]];
  if(rest===0)return [[full,perBale]];
  if(mode==='extra')return [[full,perBale],[1,rest]];
  return full===1?[[1,perBale+rest]]:[[full-1,perBale],[1,perBale+rest]];
}
// n = digits in the number. Time O(n), auxiliary space O(n). International grouping (100,000, never 1,00,000), as the
// writing guide requires for international buyers. Trade-off: fixed locale, not the visitor's, so every buyer sees one format.
const formatNumber=n=>n.toLocaleString('en-GB',{maximumFractionDigits:1});
if(typeof module!=='undefined')module.exports={parseQuantity,packBales,formatNumber};
if(typeof document!=='undefined'){
const byId=id=>document.getElementById(id);
const fmt=formatNumber;
function renderCalculator(){
  const q=parseQuantity(byId('c-qty').value),b=parseQuantity(byId('c-bale').value);
  const valid=Boolean(q&&b);
  const choices=valid&&q>b&&q%b!==0;
  byId('c-left').hidden=!choices;
  const mode=choices?document.querySelector('[name="left"]:checked').value:'extra';
  const groups=valid?packBales(q,b,mode):[];
  byId('c-extra').textContent='Use a separate partial bale';
  byId('c-merge').textContent='Add the remainder to the last full bale';
  byId('c-err').textContent=!valid&&(byId('c-qty').value||!b)?'Enter whole numbers above zero for quantity and bale size, for example 5,000.':'';
  const arrangement=groups.map(([count,pieces])=>fmt(count)+' × '+fmt(pieces)+' pieces').join(' + ');
  byId('o-b').textContent=valid?fmt(groups.reduce((sum,[count])=>sum+count,0))+' bales ('+arrangement+')':'–';
  for(const [code,model,grams] of [['c','Calamity',1300],['a','Afghan',1500]]){
    byId('o-'+code+'w').textContent=valid?fmt(q*grams/1000)+' kg':'–';
    byId('o-'+code+'b').textContent=valid?groups.map(([count,size])=>fmt(count)+' × '+fmt(size*grams/1000)+' kg').join(' + '):'–';
    const params=new URLSearchParams({family:'Relief blankets',product:model});
    if(valid){params.set('qty',q);params.set('bale',arrangement)}
    const link=byId('o-'+code+'q');link.href='company.html?'+params+'#enquiry';link.hidden=!valid;
  }
  byId('o-diff').textContent=valid?'Afghan adds '+fmt(q*200/1000)+' kg of net blanket weight.':'';
}
if(byId('calc')){
  byId('calc').hidden=false;byId('nojs').hidden=true;
  byId('calc').addEventListener('input',renderCalculator);
  byId('calc').addEventListener('submit',e=>e.preventDefault());renderCalculator();
}
const rfq=byId('rfq');
if(rfq){
  const params=new URLSearchParams(location.search);
  for(const key of ['family','product','qty','bale']){ // a select only takes a value it has, else it shows blank
    const el=byId('f-'+key),v=params.get(key);
    if(v!==null&&(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===v)))el.value=v;
  }
  rfq.noValidate=true; // our summary replaces browser pop-ups; without JS the browser still checks required fields
  const rules=[
    ['org','Enter your organisation or company name.',v=>v.trim()!==''],
    ['name','Enter the name of the person we should reply to.',v=>v.trim()!==''],
    ['email','Enter an email address like name@organisation.org.',(v,el)=>v.trim()!==''&&!el.validity.typeMismatch],
    ['phone','Enter a phone or WhatsApp number with the country code.',v=>(v.match(/\d/g)||[]).length>=7&&/^\+?[\d\s()-]+$/.test(v.trim())],
    ['qty','Enter the quantity as a whole number of pieces, for example 5000.',v=>parseQuantity(v)!==null]
  ];
  const mark=(key,message)=>{
    byId('e-'+key).textContent=message;
    if(message)byId('f-'+key).setAttribute('aria-invalid','true');else byId('f-'+key).removeAttribute('aria-invalid');
  };
  // n = required fields (5). Time O(n), auxiliary space O(n) for the summary list. Reads every value before any
  // write, then builds the list in one replaceChildren call, so the browser lays out once. Typed values are kept.
  const validate=()=>{
    const problems=rules.filter(([key,,ok])=>!ok(byId('f-'+key).value,byId('f-'+key)));
    const bad=new Set(problems.map(p=>p[0])); // Set keeps the loop O(n), not O(n^2)
    for(const [key,message] of rules)mark(key,bad.has(key)?message:'');
    byId('error-list').replaceChildren(...problems.map(([key,message])=>{
      const li=document.createElement('li'),a=document.createElement('a');
      a.href='#f-'+key;a.textContent=message;li.append(a);return li;
    }));
    byId('errors').hidden=!problems.length;
    if(problems.length)byId('errors').focus();
    return !problems.length;
  };
  byId('error-list').addEventListener('click',event=>{
    const link=event.target.closest('a');
    if(link){event.preventDefault();byId(link.hash.slice(1)).focus();}
  });
  rfq.addEventListener('input',event=>{ // clear a field's message as soon as it is fixed
    const rule=rules.find(([key])=>'f-'+key===event.target.id);
    if(!rule||!byId('e-'+rule[0]).textContent||!rule[2](event.target.value,event.target))return;
    mark(rule[0],'');
    byId('error-list').querySelector('a[href="#f-'+rule[0]+'"]')?.parentElement.remove(); // keep the summary current
    if(!byId('error-list').children.length)byId('errors').hidden=true;
  });
  rfq.addEventListener('submit',event=>{
    event.preventDefault();
    if(!validate())return;
    const fields=new FormData(rfq);
    const body=[...fields].filter(([,value])=>value.trim()).map(([key,value])=>key+': '+value).join('\n');
    const what=byId('f-product').value.trim()||byId('f-family').value; // family is optional, so the subject may have neither
    const subject='Bulk enquiry'+(what?': '+what:'');
    location.href='mailto:info@aswm.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  });
}

// n = 1 click. Time O(1), auxiliary space O(1). Swaps the thumbnail for YouTube's no-cookie player only when the
// visitor asks for it, so the page makes no YouTube request on load. Without JavaScript the link opens YouTube.
for(const link of document.querySelectorAll('.video-link[data-video]')){
  link.addEventListener('click',event=>{
    event.preventDefault();
    const frame=document.createElement('iframe');
    frame.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(link.dataset.video)+'?autoplay=1&rel=0';
    frame.title='Recycled wool process, from recycling to finishing (video)';
    frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen=true;
    link.replaceWith(frame);frame.focus();
  });
}
if(rfq){
  const draft=()=>[...new FormData(rfq)].filter(([,v])=>v.trim()).map(([k,v])=>k+': '+v).join('\n');
  const refresh=()=>{byId('summary').textContent=draft();byId('copy-state').textContent=''};
  rfq.addEventListener('input',refresh);refresh();byId('preview').hidden=false;
  byId('copy').onclick=async()=>{try{await navigator.clipboard.writeText(draft());byId('copy-state').textContent=' Copied.'}catch{const range=document.createRange();range.selectNodeContents(byId('summary'));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);byId('copy-state').textContent=' Text selected. Use your device’s copy command.'}};
}
// n = 1 click. Time O(1), auxiliary space O(1). Light and dark switch. The dark palette is assets/dark.css, linked for
// prefers-color-scheme: dark; choosing sets that link's media to all or not all and remembers it (a snippet in each
// page head applies it before paint). Without JavaScript or storage the device setting decides. Trade-off: two states
// (light, dark), not three, so one button is enough; clearing site data returns to the device setting.
const dark=byId('dark'),head=document.querySelector('.site-head .wrap');
if(dark&&head){
  const button=document.createElement('button');
  const sync=()=>button.setAttribute('aria-pressed',String(matchMedia(dark.media).matches));
  button.type='button';button.className='theme';button.setAttribute('aria-label','Dark mode');sync();
  button.onclick=()=>{
    const next=button.getAttribute('aria-pressed')==='true'?'light':'dark';
    const apply=()=>{dark.media=next==='dark'?'all':'not all';sync()};
    try{localStorage.setItem('theme',next)}catch{}
    if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches)return apply();
    const r=button.getBoundingClientRect(),root=document.documentElement;
    root.style.setProperty('--x',r.left+r.width/2+'px');root.style.setProperty('--y',r.top+r.height/2+'px');
    root.classList.add('theming'); // motion.css reveals the new theme as a circle growing from the button
    document.startViewTransition(apply).finished.finally(()=>root.classList.remove('theming'));
  };
  head.append(button);
}
}
