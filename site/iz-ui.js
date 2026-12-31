/* iziker app family — shared behaviour: mark, app switcher, scroll-aware header */
(function(){
  var h=location.hostname,app=window.IZ_APP||(/bookings/.test(h)?'bookings':/stocki/.test(h+location.pathname)?'stocki':'restobar');
  var de=document.documentElement;de.classList.add('iz-app');de.setAttribute('data-iz',app);
  var MARK='<svg viewBox="0 0 52 28" aria-hidden="true"><rect x="1" y="1" width="50" height="26" rx="13" fill="#D4AF37"/><circle class="k" cx="38" cy="14" r="9" fill="#0B0B0B"/></svg>';
  var APPS=[
    {k:'restobar',n:'Restobar',d:'Floor, bar and kitchen on every order',u:'https://restobar.iziker.com',g:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="10" r="5"/><path d="M12 15v6M8 21h8"/></svg>'},
    {k:'bookings',n:'Bookings',d:'Bookings from your own website',u:'https://bookings.iziker.com',g:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'},
    {k:'stocki',n:'Stocki',d:'Stock, orders and counts',u:'https://zbayla.github.io/iziker-stocki/',g:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>'},
    {k:'site',n:'iziker.com',d:'All apps and the studio',u:'https://iziker.com',g:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>'}];
  var last=null;
  function open(){if(document.getElementById('izf'))return;last=document.activeElement;var o=document.createElement('div');o.id='izf';
    o.innerHTML='<div class="p" role="dialog" aria-modal="true" aria-label="iziker apps"><div class="hd"><span class="izm" aria-hidden="true">'+MARK+'</span><b>iziker</b><small>Apps for small businesses</small></div>'+
    APPS.map(function(a){var me=a.k===app;return '<a href="'+a.u+'"'+(me?' aria-current="page"':'')+'><span class="g">'+a.g+'</span><div><b>'+a.n+'</b><span>'+a.d+'</span></div>'+(me?'<em>Here</em>':'')+'</a>'}).join('')+'</div>';
    o.addEventListener('click',function(e){if(e.target===o)close();var a=e.target.closest('a[aria-current]');if(a){e.preventDefault();close()}});
    document.body.appendChild(o);var f=o.querySelector('a');f&&f.focus()}
  function close(){var o=document.getElementById('izf');if(o)o.remove();last&&last.focus&&last.focus()}
  document.addEventListener('click',function(e){var m=e.target.closest&&e.target.closest('[data-izf]');if(m){e.preventDefault();e.stopPropagation();open()}},true);
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  var tick=false;function sc(e){if(tick)return;tick=true;requestAnimationFrame(function(){tick=false;var t=e&&e.target&&e.target.nodeType===1?e.target.scrollTop:(window.scrollY||0);de.classList.toggle('izs',t>8)})}
  window.addEventListener('scroll',sc,{passive:true});document.addEventListener('scroll',function(e){if(e.target&&e.target.id==='main')sc(e)},{passive:true,capture:true});
  window.IZ={app:app,mark:function(label){return '<button type="button" class="izm" data-izf aria-label="'+(label||'Switch iziker app')+'">'+MARK+'</button>'},open:open,close:close};
})();

/* shared motion: pointer light on surfaces, counting numbers */
(function(){
  var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SURF='.g,.card,.row,.stat,.hero,.em-row,.lg-row,.lg-card,.tb2 .top,.fl-pass>div';
  document.addEventListener('pointermove',function(e){if(e.pointerType!=='mouse')return;var t=e.target.closest&&e.target.closest(SURF);if(!t)return;var r=t.getBoundingClientRect();t.style.setProperty('--lx',(e.clientX-r.left)+'px');t.style.setProperty('--ly',(e.clientY-r.top)+'px')},{passive:true});
  if(reduce)return;
  var NUM='.fl-n,.stat b,.hero .big,b[style*="font-size:26px"],.izn';var last={};
  function key(el,i){return el.className+'|'+i}
  function run(){var els=document.querySelectorAll(NUM);els.forEach(function(el,i){var tx=el.textContent.trim(),m=tx.match(/^([^\d-]*)(-?[\d,.]+)(.*)$/);if(!m)return;var v=parseFloat(m[2].replace(/,/g,''));if(!isFinite(v))return;var k=key(el,i),p=last[k];last[k]=v;if(p===undefined||p===v||el.dataset.izc)return;
    var dec=(m[2].split('.')[1]||'').length,t0=performance.now(),from=p;el.dataset.izc=1;(function f(t){var q=Math.min(1,(t-t0)/600),e=1-Math.pow(1-q,3),x=from+(v-from)*e;el.textContent=m[1]+x.toFixed(dec)+m[3];if(q<1)requestAnimationFrame(f);else{el.textContent=tx;delete el.dataset.izc}})(t0)})}
  var pend=0;new MutationObserver(function(){if(pend)return;pend=requestAnimationFrame(function(){pend=0;run()})}).observe(document.documentElement,{childList:true,subtree:true});
})();

/* View mode: Mobile / Web. Remembered per app; default follows the screen. */
(function(){
  var K='iz-view',de=document.documentElement,WIDE=900;
  var vp=document.querySelector('meta[name=viewport]'),vp0=vp&&vp.content;
  var natW=window.innerWidth; /* width before any forced viewport */
  function saved(){try{var v=localStorage.getItem(K);return v==='web'||v==='mobile'?v:null}catch(e){return null}}
  function auto(){return (vp&&vp.content!==vp0?natW:window.innerWidth)>=WIDE?'web':'mobile'}
  function cur(){return saved()||auto()}
  function apply(v){
    de.setAttribute('data-view',v);
    /* Web on a phone: lay the page out at desktop width, like "desktop site" */
    if(vp){var want=v==='web'&&natW<WIDE?'width=1280':vp0;if(vp.content!==want)vp.content=want}
    document.querySelectorAll('.izv button').forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-izv')===v?'true':'false')});
  }
  apply(cur());
  var PH='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/></svg>';
  var PC='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></svg>';
  function ctl(){var v=cur(),d=document.createElement('div');d.className='izv';d.setAttribute('role','group');d.setAttribute('aria-label','View');
    d.innerHTML='<button type="button" data-izv="mobile" aria-label="Mobile view" title="Mobile view" aria-pressed="'+(v==='mobile')+'">'+PH+'<span>Mobile</span></button><button type="button" data-izv="web" aria-label="Web view" title="Web view" aria-pressed="'+(v==='web')+'">'+PC+'<span>Web</span></button>';return d}
  function place(){
    document.querySelectorAll('#app header').forEach(function(h){
      if(h.querySelector('.izv'))return;var c=ctl(),r=h.querySelector('#role');
      if(r){h.insertBefore(c,r);return}
      var kids=[].slice.call(h.children),t=-1;kids.forEach(function(k,i){if(k.matches('h1,.izh,div')&&(k.querySelector('h1')||k.tagName==='H1'))t=i});
      var after=kids.slice(t+1).filter(function(k){return k.matches('button,a,.chip,div')})[0];
      if(t>=0&&after)h.insertBefore(c,after);else h.appendChild(c)})}
  function set(v){
    if(v===cur()&&saved())return;
    try{localStorage.setItem(K,v)}catch(e){}
    var go=function(){apply(v);window.dispatchEvent(new CustomEvent('izview',{detail:v}));window.dispatchEvent(new Event('resize'))};
    if(document.startViewTransition&&natW>=WIDE&&!matchMedia('(prefers-reduced-motion:reduce)').matches){var t=document.startViewTransition(go),n=function(){};t.ready.catch(n);t.finished.catch(n);t.updateCallbackDone.catch(n)}else go();
  }
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.izv [data-izv]');if(b){e.preventDefault();e.stopPropagation();set(b.getAttribute('data-izv'))}},true);
  window.addEventListener('resize',function(){if(!saved()){var v=auto();if(de.getAttribute('data-view')!==v){apply(v);window.dispatchEvent(new CustomEvent('izview',{detail:v}))}}});
  var pend=0;function tick(){if(pend)return;pend=requestAnimationFrame(function(){pend=0;place()})}
  new MutationObserver(tick).observe(de,{childList:true,subtree:true});
  window.izView={get:cur,set:set};
})();
