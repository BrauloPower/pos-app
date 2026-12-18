(function(){
  document.documentElement.classList.add('js');
  var b=document.querySelector('.burger'),n=document.getElementById('nav');
  if(b&&n){b.addEventListener('click',function(){var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o?'true':'false');});}
  var els=document.querySelectorAll('.rv');
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.12});
    els.forEach(function(e){io.observe(e);});
  }else{els.forEach(function(e){e.classList.add('in');});}
  var f=document.getElementById('cf');
  if(f){
    try{var q=new URLSearchParams(location.search).get('usluga');var sel=document.getElementById('usluga');if(q&&sel){for(var k=0;k<sel.options.length;k++){if(sel.options[k].text===q){sel.selectedIndex=k;}}}}catch(e){}
    f.addEventListener('submit',function(ev){
    ev.preventDefault();
    var hp=document.getElementById('firma');if(hp&&hp.value){return;}
    var v=function(id){return (document.getElementById(id).value||'').trim();};
    var usluga=v('usluga');
    var to=(usluga==='Bikefitting')?f.getAttribute('data-mailf'):f.getAttribute('data-mail');
    var subject='Zapytanie: '+usluga;
    var body='Imię i nazwisko: '+v('imie')+'\nE-mail: '+v('email')+'\nTelefon: '+v('tel')+'\n\n'+v('wiadomosc');
    window.location.href='mailto:'+to+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  });}
})();
(function(){
  var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
  // counters
  var cs=document.querySelectorAll('[data-count]');
  function run(el){var t=parseFloat(el.getAttribute('data-count')),suf=el.getAttribute('data-suf')||'',pre=el.getAttribute('data-pre')||'',d=900+Math.min(t,100)*8,s=null;
    function f(ts){if(!s)s=ts;var p=Math.min((ts-s)/d,1),e=1-Math.pow(1-p,3);el.firstChild.nodeValue=pre+Math.round(t*e)+'';if(p<1)requestAnimationFrame(f);}
    requestAnimationFrame(f);setTimeout(function(){el.firstChild.nodeValue=pre+t;},d+400);}
  if(cs.length&&'IntersectionObserver' in window&&!rm){
    cs.forEach(function(el){el.firstChild.nodeValue=(el.getAttribute('data-pre')||'')+'0';});
    var io2=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){run(e.target);io2.unobserve(e.target);}});},{threshold:.3});
    cs.forEach(function(el){io2.observe(el);});
  }
  // tabs
  var tl=document.querySelectorAll('.tab');
  if(tl.length){tl.forEach(function(t){t.addEventListener('click',function(){
    tl.forEach(function(x){x.setAttribute('aria-selected',x===t?'true':'false');});
    document.querySelectorAll('.panel').forEach(function(p){p.classList.toggle('on',p.id===t.getAttribute('aria-controls'));});
  });});}
})();

(function(){
  if(!document.querySelector('.gr')||!window.fetch)return;
  fetch('/api/reviews').then(function(r){return r.ok?r.json():{};}).then(function(d){
    if(!d||!d.rating)return;
    document.querySelectorAll('.gr').forEach(function(e){e.textContent=String(d.rating.toFixed(1)).replace('.',',');});
    document.querySelectorAll('.gc').forEach(function(e){e.textContent=d.count;});
    var g=document.getElementById('rg');if(!g||!d.reviews)return;
    d.reviews.slice(0,3).forEach(function(v){
      var c=document.createElement('div');c.className='rc';
      var st=document.createElement('div');st.className='stars';st.textContent='★★★★★'.slice(0,v.rating);
      var p=document.createElement('p');var t=v.text||'';p.textContent='„'+(t.length>260?t.slice(0,257)+'…':t)+'”';
      var s=document.createElement('small');s.textContent=(v.author||'')+(v.when?' · '+v.when:'')+' · Google';
      c.appendChild(st);c.appendChild(p);c.appendChild(s);g.appendChild(c);
    });
  }).catch(function(){});
})();
