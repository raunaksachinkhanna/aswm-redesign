'use strict';
// Tender specification matcher (blankets.html). A buyer types the figures from a tender; models that fit stay in full
// colour in the tables and are listed with their calculated area weight. The product tables stay the single source:
// they are read once on load. Without JavaScript the section stays hidden and the tables are unchanged.
// Inputs: width, length (cm), tolerance (+/- %), area weight range (g/m²), minimum weight per blanket (g), minimum
// wool (%). Edge cases: blank fields are ignored; non-numbers and negatives are flagged and ignored; "1,300" is read
// as 1300; a reversed g/m² range is swapped; width and length may be given in either order; a model whose size is
// "To be confirmed" is reported as needing confirmation, never as a fit; models listing several sizes or weights fit
// if any combination fits.

// n = characters in t. Time O(n), auxiliary space O(k) for k sizes. Each size is sorted short side first, so
// orientation never matters. Trade-off: parsing the visible text instead of duplicating it in data attributes.
const sizesOf=t=>[...t.matchAll(/(\d+)\s*×\s*(\d+)\s*cm/g)].map(m=>[+m[1],+m[2]].sort((a,b)=>a-b));
// n = characters in t. Time O(n), auxiliary space O(k) for k weights. Grouped thousands ("2,300 g") are joined.
const weightsOf=t=>[...t.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*g\b/g)].map(m=>+m[1].replace(/,/g,''));
// n = characters in t. Time O(n), auxiliary space O(k). Every "NN% wool" share listed for the model.
const woolOf=t=>[...t.matchAll(/(\d+)%\s*wool/g)].map(m=>+m[1]);
// n = 1. Time O(1), auxiliary space O(1). Area weight in g/m², rounded, from a sorted size in cm and a weight in g.
const gsm=(s,g)=>Math.round(g*1e4/(s[0]*s[1]));
// n = 1. Time O(1), auxiliary space O(1). True when a is within tol per cent of target t (tol 0 means exact).
const within=(a,t,tol)=>Math.abs(a-t)<=t*tol/100+1e-9;

// n = 1 field. Time O(length of v), auxiliary space O(1). Blank gives null; NaN marks invalid input.
function num(v){
  const s=String(v??'').replace(/[,\s]/g,'');
  if(s==='')return null;
  const x=Number(s);
  return Number.isFinite(x)&&x>=0?x:NaN;
}

// n = 7 fields. Time O(1), auxiliary space O(1). Turns raw field text into a query; invalid fields become null and
// are named in bad. Trade-off: invalid input is ignored (and flagged) rather than blocking the other filters.
function readQuery(get){
  const q={},bad=[];
  for(const k of ['w','l','tol','gmin','gmax','min','wool']){const x=num(get(k));if(Number.isNaN(x)){bad.push(k);q[k]=null}else q[k]=x}
  q.tol=Math.min(q.tol??0,50);
  if(q.gmin!==null&&q.gmax!==null&&q.gmin>q.gmax)[q.gmin,q.gmax]=[q.gmax,q.gmin];
  q.active=['w','l','gmin','gmax','min','wool'].some(k=>q[k]!==null);
  return {q,bad};
}

// n = sizes x weights for one model (at most 2 x 3 here). Time O(n), auxiliary space O(1). Returns {ok:'yes', size,
// area} for the first combination that fits, {ok:'ask'} when the model lacks the data to judge, else {ok:'no'}.
function fit(m,q){
  if(q.wool!==null&&!m.wool.some(p=>p>=q.wool))return {ok:'no'};
  const want=[q.w,q.l].filter(v=>v!==null).sort((a,b)=>a-b),needArea=q.gmin!==null||q.gmax!==null;
  if((want.length||needArea)&&!m.sizes.length)return {ok:'ask'};
  if((needArea||q.min!==null)&&!m.weights.length)return {ok:'ask'};
  const sizeOk=s=>want.length===2?within(s[0],want[0],q.tol)&&within(s[1],want[1],q.tol)
    :want.every(t=>s.some(d=>within(d,t,q.tol)));
  for(const s of m.sizes.length?m.sizes:[null]){
    if(s&&!sizeOk(s))continue;
    for(const g of m.weights.length?m.weights:[null]){
      if(q.min!==null&&g<q.min)continue;
      const area=s&&g?gsm(s,g):null;
      if(needArea&&((q.gmin!==null&&area<q.gmin)||(q.gmax!==null&&area>q.gmax)))continue;
      return {ok:'yes',size:s,area};
    }
  }
  return {ok:'no'};
}

// n = 1 query. Time O(1), auxiliary space O(1). The figures in words, for the enquiry message.
function describe(q){
  const f=x=>x.toLocaleString('en-IN'),p=[];
  if(q.w!==null||q.l!==null)p.push(`size ${q.w===null?'any':f(q.w)} × ${q.l===null?'any':f(q.l)} cm`+(q.tol?`, ±${q.tol}%`:''));
  if(q.gmin!==null||q.gmax!==null)p.push(`${q.gmin===null?'up':f(q.gmin)} to ${q.gmax===null?'any':f(q.gmax)} g/m²`);
  if(q.min!==null)p.push(`at least ${f(q.min)} g per blanket`);
  if(q.wool!==null)p.push(`at least ${q.wool}% wool`);
  return 'Tender specification: '+p.join('; ')+'.';
}

if(typeof module!=='undefined')module.exports={sizesOf,weightsOf,woolOf,gsm,within,num,readQuery,fit,describe};

if(typeof document!=='undefined'){
const form=document.getElementById('match'),out=document.getElementById('m-out');
if(form&&out){
  // n = table rows (31). Time O(n x row text), auxiliary space O(n). Runs once; updates never re-read the DOM text.
  const rows=[...document.querySelectorAll('table.cols tbody tr')].map(tr=>{
    const c=tr.cells,a=tr.cells[0].querySelector('a'),quote=c[c.length-1].querySelector('a');
    return {tr,name:a.textContent.trim(),href:a.getAttribute('href'),
      family:new URL(quote.getAttribute('href'),location.href).searchParams.get('family'),
      sizes:sizesOf(c[2].textContent),weights:weightsOf(c[3].textContent),wool:woolOf(c[1].textContent)};
  });
  const el=(tag,text,attrs={})=>{const e=Object.assign(document.createElement(tag),attrs);if(text)e.textContent=text;return e};
  const params=new URLSearchParams(location.search);
  for(const k of ['w','l','tol','gmin','gmax','min','wool'])if(params.has(k))form.elements[k].value=params.get(k);

  // n = rows (31). Time O(n), auxiliary space O(n). Writes classes and the result list in one pass each; no layout
  // reads. Trade-off: the list is rebuilt on every input, which is cheaper to reason about than diffing 31 items.
  const update=()=>{
    const {q,bad}=readQuery(k=>form.elements[k].value);
    for(const k of ['w','l','tol','gmin','gmax','min','wool'])form.elements[k].setAttribute('aria-invalid',bad.includes(k));
    const res=rows.map(r=>({r,f:q.active?fit(r,q):{ok:'none'}}));
    for(const {r,f} of res){r.tr.classList.toggle('miss',f.ok==='no');r.tr.classList.toggle('fit',f.ok==='yes')}
    const yes=res.filter(x=>x.f.ok==='yes'),ask=res.filter(x=>x.f.ok==='ask');
    const p=new URLSearchParams();
    for(const k of ['w','l','tol','gmin','gmax','min','wool']){const v=form.elements[k].value.trim();if(v)p.set(k,v)}
    history.replaceState(null,'',(p.size?'?'+p:location.pathname)+location.hash);
    out.replaceChildren();
    if(!q.active){out.append(el('p','Type any figure from your tender. Models that fit stay in full colour in the tables below.',{className:'muted'}));return}
    out.append(el('p',`${yes.length} of ${rows.length} models fit.`+(ask.length?` ${ask.length} more list no size yet: ask ASWM.`:''),{className:'m-count'}));
    if(yes.length){
      const ul=el('ul');
      for(const {r,f} of yes){
        const li=el('li');li.append(el('a',r.name,{href:r.href}));
        const d=[f.size&&`${f.size[0]} × ${f.size[1]} cm`,f.area&&`${f.area} g/m² (calculated)`].filter(Boolean).join(', ');
        if(d)li.append(el('span',d));
        ul.append(li);
      }
      out.append(ul);
    }
    const families=new Set(yes.map(x=>x.r.family)),link=new URLSearchParams();
    if(families.size===1)link.set('family',[...families][0]);
    if(yes.length&&yes.length<=8)link.set('product',yes.map(x=>x.r.name).join(', '));
    link.set('msg',describe(q));
    out.append(el('a',yes.length?'Request a quotation against this specification':'No listed model fits. Send the figures with a quotation request',
      {className:'btn',href:'company.html?'+link+'#enquiry'}));
  };
  form.addEventListener('input',update);
  form.addEventListener('reset',()=>setTimeout(update));
  form.addEventListener('submit',e=>e.preventDefault());
  form.closest('section').hidden=false;
  update();
}
}
