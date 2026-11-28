'use strict';
const byId = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-IN', {maximumFractionDigits: 1});
function integer(s) {
  if (!/^[1-9]\d*$/.test(s.trim())) return null;
  const n = Number(s);
  return Number.isSafeInteger(n * 1500) ? n : null;
}
function packing(q, b, merge) {
  const full = Math.floor(q/b), rest = q%b;
  if (!full) return [[1,q]];
  if (!rest) return [[full,b]];
  return (merge ? [[full-1,b],[1,b+rest]] : [[full,b],[1,rest]]).filter(([count]) => count>0);
}
function renderCalculator(){
  const q=integer(byId('c-qty').value), b=integer(byId('c-bale').value);
  const valid=Boolean(q&&b);
  const choices=valid&&q>b&&q%b!==0;
  byId('c-left').hidden=!choices;
  const merge=choices&&document.querySelector('[name="left"]:checked').value==='merge';
  const groups=valid?packing(q,b,merge):[];
  byId('c-extra').textContent='Use a separate partial bale';
  byId('c-merge').textContent='Add the remainder to the last full bale';
  byId('c-err').textContent=!valid&&(byId('c-qty').value||!b)?'Enter positive whole numbers for quantity and bale size.':'';
  const arrangement=groups.map(([count,pieces])=>fmt(count)+' × '+fmt(pieces)+' pcs').join(' + ');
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
  for(const key of ['family','product','qty','bale'])if(params.has(key))byId('f-'+key).value=params.get(key);
  rfq.addEventListener('submit',event=>{
    event.preventDefault();
    const fields=new FormData(rfq);
    const body=[...fields].filter(([,value])=>value.trim()).map(([key,value])=>key+': '+value).join('\n');
    const subject='Bulk enquiry — '+(byId('f-product').value||byId('f-family').value);
    location.href='mailto:info@aswm.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  });
}

const nav=document.querySelector('.site-head nav');
if(nav){
  nav.id='main-navigation';
  const toggle=document.createElement('button');
  toggle.type='button';toggle.textContent='Menu';toggle.className='nav-toggle';
  toggle.setAttribute('aria-controls',nav.id);toggle.setAttribute('aria-expanded','false');
  nav.before(toggle);nav.classList.add('compact-menu');
  toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(nav.classList.toggle('expanded')));
}
if(rfq){
  const draft=()=>[...new FormData(rfq)].filter(([,v])=>v.trim()).map(([k,v])=>k+': '+v).join('\n');
  const refresh=()=>{byId('summary').textContent=draft();byId('copy-state').textContent=''};
  rfq.addEventListener('input',refresh);refresh();
  byId('copy').onclick=async()=>{try{await navigator.clipboard.writeText(draft());byId('copy-state').textContent=' Copied.'}catch{const range=document.createRange();range.selectNodeContents(byId('summary'));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);byId('copy-state').textContent=' Text selected. Use your device’s copy command.'}};
}
