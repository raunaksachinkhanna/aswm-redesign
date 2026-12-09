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
// n = quantity length, as parseQuantity. Time O(n), auxiliary space O(n). Net weight in kg from the published weight
// per piece, before packing. Trade-off: rejects a missing or non-integer gram weight rather than guessing one.
function netWeightKg(qty,grams){
  if(!Number.isSafeInteger(grams)||grams<1)return null;
  const n=parseQuantity(qty,grams);
  return n===null?null:n*grams/1000;
}
// n = 1 date. Time O(1), auxiliary space O(1). The visitor's local calendar date as YYYY-MM-DD, the format a date
// input's min and value use. Trade-off: toISOString alone gives the UTC date, a day out near midnight in India.
const localDate=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
// n = 1 family. Time O(1), auxiliary space O(1). The unit a family is quoted in, or '' to leave the unit alone.
const unitFor=f=>f==='Woollen fabric'?'metres':f==='Woollen yarn'?'kg':f&&f!=='Not sure yet'?'pieces':'';
if(typeof module!=='undefined')module.exports={parseQuantity,netWeightKg,localDate,unitFor};
if(typeof document!=='undefined'){
const byId=id=>document.getElementById(id);
const rfq=byId('rfq');
if(rfq){
  const params=new URLSearchParams(location.search);
  for(const key of ['family','product','qty','unit','bale','msg']){ // a select only takes a value it has, else it shows blank
    const el=byId('f-'+key),v=params.get(key);
    if(v!==null&&(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===v)))el.value=v;
  }
  if(byId('f-bale').value)byId('f-bale').closest('details').open=true; // show a prefilled field
  byId('f-date').min=localDate(new Date());
  byId('f-family').addEventListener('change',e=>{const u=unitFor(e.target.value);if(u)byId('f-unit').value=u});
  rfq.noValidate=true; // our summary replaces browser pop-ups; without JS the browser still checks required fields
  const rules=[
    ['org','Enter your organisation or company name.',v=>v.trim()!==''],
    ['name','Enter the name of the person we should reply to.',v=>v.trim()!==''],
    ['email','Enter an email address like name@organisation.org.',(v,el)=>v.trim()!==''&&!el.validity.typeMismatch],
    ['phone','Enter a phone or WhatsApp number with the country code.',v=>(v.match(/\d/g)||[]).length>=7&&/^\+?[\d\s()-]+$/.test(v.trim())],
    ['qty','Enter the quantity as a whole number, for example 5000.',v=>parseQuantity(v)!==null],
    ['date','Choose a delivery date from today onwards.',(v,el)=>!v||v>=el.min]
  ];
  const mark=(key,message)=>{
    byId('e-'+key).textContent=message;
    if(message)byId('f-'+key).setAttribute('aria-invalid','true');else byId('f-'+key).removeAttribute('aria-invalid');
  };
  // n = checked fields (6). Time O(n), auxiliary space O(n) for the summary list. Reads every value before any
  // write, then builds the list in one replaceChildren call, so the browser lays out once. Typed values are kept.
  const validate=()=>{
    const problems=rules.filter(([key,,ok])=>!ok(byId('f-'+key).value,byId('f-'+key)));
    const bad=new Set(problems.map(p=>p[0])); // Set keeps the loop O(n), not O(n^2)
    for(const [key,message] of rules)mark(key,bad.has(key)?message:'');
    byId('error-list').replaceChildren(...problems.map(([key,message])=>{
      const li=document.createElement('li'),a=document.createElement('a');
      a.href='#f-'+key;a.textContent=message;li.append(a);return li;
    }));
    if(bad.has('date'))byId('f-date').closest('details').open=true; // the summary link must reach a visible field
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
    location.href='mailto:info@hansablankets.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
    byId('preview').open=true; // no email app, or a body too long for it: the text stays one click from copying
    byId('copy-state').textContent=' If no email opened, copy the enquiry and send it to info@hansablankets.com.';
  });
}

// n = 1 click. Time O(1), auxiliary space O(1). Swaps the thumbnail for YouTube's no-cookie player only when the
// visitor asks for it, so the page makes no YouTube request on load. Without JavaScript the link opens YouTube.
// Each player is named after its figure's heading, so several videos on one page get distinct frame titles.
for(const link of document.querySelectorAll('.video-link[data-video]')){
  link.addEventListener('click',event=>{
    event.preventDefault();
    const frame=document.createElement('iframe');
    frame.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(link.dataset.video)+'?autoplay=1&rel=0';
    frame.title=(link.closest('figure')?.querySelector('h3')?.textContent.replace(/\s+/g,' ').trim()||'Video')+' (video)';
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
// n = spec rows (under 10) once, then quantity length per keystroke. Time O(rows) on load, O(n + links) per input, auxiliary
// space O(n). Blanket model pages: estimates net order weight from the "Weight per blanket" row and carries the
// quantity into every quotation link on the page. A malformed quantity is reported on change (blur or Enter), not
// on every keystroke, so screen readers are not interrupted while the number is typed. Rows with two weights ("2,300 g or 2,400 g") get no estimate rather than a guess.
// Without JavaScript the page is unchanged.
const quote=document.querySelector('.model a.btn[href*="#enquiry"]');
const row=[...document.querySelectorAll('.model .spec th')].find(th=>th.textContent==='Weight per blanket');
const per=/^(\d{1,3}(?:,\d{3})*) g$/.exec(row?row.nextElementSibling.textContent.trim():'');
if(quote&&per){
  const grams=Number(per[1].replace(/,/g,'')),box=document.createElement('div');
  const links=[...document.querySelectorAll('main a[href*="#enquiry"]')].map(a=>[a,a.href]);
  box.className='estimate';
  box.innerHTML='<label for="est">Estimate order weight: quantity in pieces<input id="est" inputmode="numeric" autocomplete="off" placeholder="for example 5,000"></label><output for="est" aria-live="polite"></output>';
  const out=box.querySelector('output');
  const show=event=>{
    const v=event.target.value.trim(),kg=netWeightKg(v,grams);
    for(const [a,base] of links){const url=new URL(base);if(kg!==null)url.searchParams.set('qty',String(parseQuantity(v,grams)));a.href=url.href}
    out.textContent=kg!==null?'Net weight approx. '+kg.toLocaleString('en-GB',{maximumFractionDigits:1})+' kg (calculated from '+per[1]+' g per blanket, before packing).':v&&event.type==='change'?'Enter a whole number of pieces, for example 5000.':'';
  };
  box.querySelector('input').addEventListener('input',show);box.querySelector('input').addEventListener('change',show);
  quote.parentElement.before(box);
}
// n = 1 click. Time O(1), auxiliary space O(1). Light and dark switch: sets the media of the assets/dark.css link to
// all or not all and remembers it (assets/theme.js applies it before paint). Without JavaScript or storage the device
// setting decides. Trade-off: two states, not three, so one button; clearing site data returns to the device setting.
// While the device decides, a device switch (macOS "Auto" at sunset) re-syncs the button, or its first press would
// change nothing.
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
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',sync);
}
}
