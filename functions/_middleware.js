// Runs in front of every page. Adds the editable-content layer without touching the original site files.
// Plain string replacements: if a pattern is not found it is skipped and the site stays as it was.
const INJECT = "(function(){\nif(/[?&]raw=1/.test(location.search))return;\nvar K=\"bella-store-v1\",D=null;\nfunction ctext(n){return n.nodeValue.trim()}\nfunction apply(){\n if(!D)return;\n var T=D.texts||{},I=D.images||{},L=D.links||{},M=D.meta||{};\n try{\n  if(M.title&&document.title!==M.title)document.title=M.title;\n  if(M.description){var m=document.querySelector('meta[name=\"description\"]');if(m&&m.content!==M.description)m.content=M.description}\n  var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null),n,list=[];\n  while(n=w.nextNode()){var p=n.parentNode&&n.parentNode.nodeName;if(p===\"SCRIPT\"||p===\"STYLE\"||p===\"TEXTAREA\")continue;list.push(n)}\n  list.forEach(function(n){var k=ctext(n);if(k&&Object.prototype.hasOwnProperty.call(T,k)&&T[k]){var v=n.nodeValue.replace(k,T[k].replace(/\\$/g,\"$$$$\"));if(n.nodeValue!==v)n.nodeValue=v}});\n  document.querySelectorAll(\"[placeholder],[alt],[title]\").forEach(function(e){[\"placeholder\",\"alt\",\"title\"].forEach(function(a){var v=e.getAttribute(a);if(v&&T[v.trim()]&&T[v.trim()]!==v)e.setAttribute(a,T[v.trim()])})});\n  document.querySelectorAll(\"img\").forEach(function(e){var s=e.getAttribute(\"src\");if(s&&I[s]&&I[s]!==s){e.setAttribute(\"src\",I[s]);e.removeAttribute(\"srcset\")}});\n  document.querySelectorAll(\"a[href]\").forEach(function(e){var h=e.getAttribute(\"href\");if(h&&L[h]&&L[h]!==h)e.setAttribute(\"href\",L[h])});\n }catch(e){}\n}\nvar pend=false;function sched(){if(pend)return;pend=true;requestAnimationFrame(function(){pend=false;apply()})}\nfunction start(){apply();[300,1000,2500].forEach(function(t){setTimeout(apply,t)});try{new MutationObserver(sched).observe(document.body,{childList:true,subtree:true,characterData:true})}catch(e){}}\nfunction hide(x){\n var h=(x&&x.hidden)||[];var st=document.getElementById(\"bx-hide\");\n if(!st){st=document.createElement(\"style\");st.id=\"bx-hide\";document.head.appendChild(st)}\n st.textContent=h.map(function(i){return \"#\"+i+',a[href=\"#'+i+'\"]{display:none!important}'}).join(\"\\n\")\n}\nfunction commit(d){\n var c={};try{c=JSON.parse(localStorage.getItem(K)||\"{}\")}catch(e){}\n c.products=d.products;c.offers=d.offers;c.orders=c.orders||[];\n try{localStorage.setItem(K,JSON.stringify(c))}catch(e){}\n D=d;window.__bx=d.extras||null;hide(d.extras);window.dispatchEvent(new Event(\"bella-store\"));start()\n}\nfunction load(d){\n if(!d||!d.products||!d.offers)return;\n if(document.readyState===\"complete\")setTimeout(function(){commit(d)},300);\n else window.addEventListener(\"load\",function(){setTimeout(function(){commit(d)},500)})\n}\nfetch(\"/api/store\",{cache:\"no-store\"}).then(function(r){return r.ok?r.json():null}).then(load).catch(function(){})\n})();\n";
const HELPER = "function __m(x,o,f){if(!Array.isArray(x)||!x.length)return o;return x.map((it,i)=>({...it,icon:it.icon||(o[i]&&o[i].icon)||f}))}function __bx(k){var b=typeof window<`u`&&window.__bx;return b&&Array.isArray(b[k])?b[k]:null}\n";
const REPS = [["children:`خصم 25%`", "children:n.oldPrice>n.price?`خصم ${Math.round((1-n.price/n.oldPrice)*100)}%`:``"], ["I.map(", "__m(__bx(`benefits`),I,u).map("], ["L.map(", "__m(__bx(`why`),L,u).map("], ["R.map(", "(__bx(`reviews`)||R).map("], ["z.map(", "(__bx(`faq`)||z).map("], ["[{icon:v,t:`Premium Quality`},{icon:E,t:`Secure Ordering`},{icon:A,t:`Fast Delivery`},{icon:b,t:`Customer Satisfaction`}].map(", "__m(__bx(`trust`),[{icon:v,t:`Premium Quality`},{icon:E,t:`Secure Ordering`},{icon:A,t:`Fast Delivery`},{icon:b,t:`Customer Satisfaction`}],u).map("]];

export async function onRequest(context) {
  const res = await context.next();
  const url = new URL(context.request.url);
  const ct = res.headers.get("content-type") || "";
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/edit")) return res;
  if (ct.includes("text/html")) {
    let html = await res.text();
    if (html.includes("</head>")) html = html.replace("</head>", () => "<script>" + INJECT + "</script></head>");
    const h = new Headers(res.headers);
    h.delete("content-length");
    return new Response(html, { status: res.status, headers: h });
  }
  if (/^\/routes-[\w-]+\.js$/.test(url.pathname)) {
    let js = await res.text();
    for (const [a, b] of REPS) if (js.includes(a)) js = js.replace(a, () => b);
    js = HELPER + js;
    const h = new Headers(res.headers);
    h.delete("content-length");
    return new Response(js, { status: res.status, headers: h });
  }
  return res;
}
