// Run with node tests/smoke.cjs. Minimal DOM and mocked API responses.
// This tests the application logic, not browser rendering or live provider availability.
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict'), path=require('node:path');
const root=path.join(__dirname,'..');
const ids=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
class Element {
  constructor(){this.children=[];this.dataset={};this.style={};this.attrs={};this.events={};this.hidden=false;this.textContent='';this.value='';this.classList={toggle(){}}}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(){this.children=[]}
  setAttribute(k,v){this.attrs[k]=String(v)}
  addEventListener(k,v){this.events[k]=v}
  querySelector(){return this.children[0]}
  focus(){}
  contains(){return false}
}
const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
const document={getElementById:id=>elements[id],createElement:()=>new Element(),documentElement:new Element(),body:new Element(),addEventListener(){}};
const days=Array.from({length:7},(_,i)=>'2026-12-'+(19+i));
const hours=days.flatMap(d=>Array.from({length:24},(_,i)=>d+'T'+String(i).padStart(2,'0')+':00'));
const series=fn=>hours.map((_,i)=>fn(i));
const fixture={timezone:'Asia/Kolkata',current:{time:days[0]+'T12:15',temperature_2m:24,relative_humidity_2m:53,apparent_temperature:25,is_day:1,weather_code:2,wind_speed_10m:12,wind_direction_10m:100,wind_gusts_10m:19,pressure_msl:1014,cloud_cover:35},hourly:{time:hours,temperature_2m:series(i=>22+Math.sin(i/3)*5),weather_code:series(()=>2),is_day:series(i=>i%24>6&&i%24<18?1:0),precipitation_probability:series(i=>i%10*10),visibility:series(()=>10000),uv_index:series(()=>4),dew_point_2m:series(()=>13)},daily:{time:days,weather_code:[2,0,95,3,2,1,0],temperature_2m_max:[26,27,25,26,28,29,25],temperature_2m_min:[15,16,17,18,19,16,16],sunrise:days.map(d=>d+'T06:10'),sunset:days.map(d=>d+'T17:10'),daylight_duration:days.map(()=>39600),uv_index_max:days.map(()=>5),precipitation_probability_max:[10,20,80,0,10,10,0],precipitation_sum:[0,1,8,0,0,0,0]}};
const storage=new Map();let fail=false;
const ctx=vm.createContext({document,window:{addEventListener(){}},navigator:{onLine:true},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async url=>{if(fail)throw Error('offline');return {ok:true,json:async()=>url.hostname.startsWith('air-quality')?{current:{us_aqi:87,pm2_5:25,pm10:40,ozone:19}}:url.hostname.startsWith('geocoding')?{results:[{id:1,name:'London',admin1:'England',country:'United Kingdom',latitude:51.5,longitude:-.12}]}:fixture}},URL,AbortController,setTimeout,clearTimeout,setInterval:()=>{},location:{protocol:'http:'},console});
vm.runInContext(fs.readFileSync(path.join(root,'app.js'),'utf8'),ctx);
(async()=>{
 await new Promise(r=>setImmediate(r));
 assert.equal(elements.temperature.textContent,'24°C');assert.equal(elements.hourly.children.length,24);assert.equal(elements.weekly.children.length,7);assert.equal(elements.metrics.children.length,9);assert.equal(elements['aq-value'].textContent,'87');
 elements.fahrenheit.onclick();assert.equal(elements.temperature.textContent,'75°F');
 elements.theme.onclick();assert.equal(document.documentElement.dataset.theme,'light');
 elements['chart-rain'].onclick();assert.match(elements.chart.attrs['aria-label'],/Rain/);
 await vm.runInContext("search('London')",ctx);assert.equal(elements.results.children.length,1);elements.results.children[0].onclick();await new Promise(r=>setImmediate(r));
 assert.equal(elements['place-name'].textContent,'London');
 elements['save-place'].onclick();assert.equal(JSON.parse(storage.get('atmos:saved')).at(-1).name,'London');
 fail=true;await vm.runInContext('loadWeather(state.place)',ctx);assert.match(elements.status.textContent,/Showing saved weather/);assert.equal(elements.dashboard.hidden,false);
 assert.equal(vm.runInContext("weather(95)[0]",ctx),'Thunderstorm');
 assert.equal(vm.runInContext("weather(0,0)[2]",ctx),'night');
 const tilt=(x,y)=>vm.runInContext('JSON.stringify(cardTilt('+x+','+y+',{left:0,top:0,width:100,height:100},10))',ctx);
 assert.deepEqual(JSON.parse(tilt(50,50)),{x:0,y:0});
 assert.deepEqual(JSON.parse(tilt(100,0)),{x:10,y:10});
 assert.deepEqual(JSON.parse(tilt(0,100)),{x:-10,y:-10});
 assert.deepEqual(JSON.parse(tilt(200,-50)),{x:10,y:10});
 const ripple=JSON.parse(vm.runInContext('JSON.stringify(themeRippleGeometry({left:90,top:0,width:20,height:20},400,300))',ctx));
 assert.deepEqual({x:ripple.x,y:ripple.y},{x:100,y:10});
 assert.ok(ripple.radius>=Math.hypot(300,290));
 elements.theme.onclick();assert.equal(document.documentElement.dataset.theme,'dark');
 elements.theme.onclick();assert.equal(document.documentElement.dataset.theme,'light');
 let updateView, finishView;
 document.documentElement.classList={add(){},remove(){},toggle(){}};
 document.documentElement.style={setProperty(){},removeProperty(){}};
 elements.theme.getBoundingClientRect=()=>({left:90,top:0,width:20,height:20});
 ctx.window.innerWidth=400;ctx.window.innerHeight=300;
 ctx.window.matchMedia=()=>({matches:false});
 document.startViewTransition=callback=>{updateView=callback;return {ready:Promise.resolve(),finished:new Promise(r=>{finishView=r})}};
 elements.theme.onclick();assert.equal(document.documentElement.dataset.theme,'light');
 updateView();assert.equal(document.documentElement.dataset.theme,'dark');
 elements.theme.onclick();assert.equal(document.documentElement.dataset.theme,'dark');
 finishView();await new Promise(r=>setImmediate(r));
 ctx.window.matchMedia=()=>({matches:true});
 elements.theme.onclick();assert.equal(document.documentElement.dataset.theme,'light');
 console.log('PASS: transition update timing, rapid-click guard, reduced-motion fallback');
 console.log('PASS: theme ripple origin, viewport coverage, both fallback theme directions');
 console.log('PASS: cursor tilt direction, center and angle bounds');
 console.log('PASS: mocked forecast, 24 hours, seven days, highlights, AQI, unit/theme/chart controls, autocomplete, saved places, fallback and night conditions.');
})().catch(e=>{console.error(e);process.exitCode=1});
