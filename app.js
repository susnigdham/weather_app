'use strict';
const $ = id => document.getElementById(id);
const DEFAULT = {id:'kolkata',name:'Kolkata',admin1:'West Bengal',country:'India',latitude:22.5726,longitude:88.3639};
const read = (key,fallback) => {try{return JSON.parse(localStorage.getItem('atmos:'+key)) ?? fallback}catch{return fallback}};
const write = (key,value) => {try{localStorage.setItem('atmos:'+key,JSON.stringify(value))}catch{}};
const state = {place:read('place',DEFAULT),saved:read('saved',[DEFAULT]),recent:read('recent',[]),unit:read('unit','C'),theme:read('theme','dark'),mode:'temp',data:null,aq:null,updated:null};
let loadToken=0, loadController, searchController, searchToken=0, timer, matches=[];
const number = n => typeof n==='number' && Number.isFinite(n);
const fmt = (n,d=0) => number(n)?n.toFixed(d):'—';
const temp = n => number(n)?Math.round(state.unit==='F'?n*9/5+32:n)+'°':'—';
const keyOf = p => p.id==='gps'?'gps:'+p.latitude.toFixed(3)+','+p.longitude.toFixed(3):String(p.id ?? p.latitude+','+p.longitude);
const locationText = p => [p.admin1,p.country].filter(Boolean).join(', ') || 'Location coordinates';
const el = (tag, cls, value) => {const node=document.createElement(tag);if(cls)node.className=cls;if(value!=null)node.textContent=value;return node};
const put = (id,value) => {$(id).textContent=value};
const conditions = {
  0:['Clear sky','☀️','clear'],1:['Mainly clear','🌤️','clear'],2:['Partly cloudy','⛅','cloud'],3:['Overcast','☁️','cloud'],
  45:['Fog','🌫️','cloud'],48:['Freezing fog','🌫️','cloud'],51:['Light drizzle','🌦️','rain'],53:['Drizzle','🌦️','rain'],55:['Heavy drizzle','🌧️','rain'],
  56:['Freezing drizzle','🌧️','rain'],57:['Freezing drizzle','🌧️','rain'],61:['Light rain','🌦️','rain'],63:['Rain','🌧️','rain'],65:['Heavy rain','🌧️','rain'],
  66:['Freezing rain','🌧️','rain'],67:['Freezing rain','🌧️','rain'],71:['Light snow','🌨️','cloud'],73:['Snow','🌨️','cloud'],75:['Heavy snow','❄️','cloud'],
  77:['Snow grains','❄️','cloud'],80:['Rain showers','🌦️','rain'],81:['Rain showers','🌧️','rain'],82:['Heavy showers','🌧️','rain'],
  85:['Snow showers','🌨️','cloud'],86:['Heavy snow showers','❄️','cloud'],95:['Thunderstorm','⛈️','rain'],96:['Thunderstorm with hail','⛈️','rain'],99:['Thunderstorm with hail','⛈️','rain']
};
function weather(code,day=1){const c=conditions[code]||['Conditions unavailable','—','cloud'];return day===0&&[0,1,2].includes(code)?[c[0],code===2?'☁️':'🌙','night']:c}
function status(message,error=false){put('status',message);$('status').classList.toggle('error',error)}
function clock(iso){if(!iso)return '—';const time=iso.split('T')[1];if(!time)return '—';const [h,m]=time.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')}
function weekday(date){return new Date(date+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'})}
function direction(degrees){return number(degrees)?['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8]:'—'}
function hourIndex(data){const t=data.current.time;const i=data.hourly.time.findIndex(x=>x>=t.slice(0,13)+':00');return Math.max(0,i)}
function fmtUnit(n,unit,d=0){return number(n)?fmt(n,d)+' '+unit:'—'}
async function json(base,params,signal){const url=new URL(base);Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));const response=await fetch(url,{signal});if(!response.ok)throw Error('Service returned '+response.status);return response.json()}
function getForecast(p,signal){return json('https://api.open-meteo.com/v1/forecast',{latitude:p.latitude,longitude:p.longitude,timezone:'auto',forecast_days:7,current:'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m',hourly:'temperature_2m,weather_code,is_day,precipitation_probability,visibility,uv_index,dew_point_2m',daily:'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,uv_index_max,precipitation_probability_max,precipitation_sum',wind_speed_unit:'kmh'},signal)}
function getAir(p,signal){return json('https://air-quality-api.open-meteo.com/v1/air-quality',{latitude:p.latitude,longitude:p.longitude,timezone:'auto',current:'us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide'},signal)}
function displayPlace(p){put('place-name',p.name);put('place-detail',locationText(p));$('weather-map').href='https://www.windy.com/?'+p.latitude+','+p.longitude+',8';renderPlaces()}
function touchRecent(p){state.recent=[p,...state.recent.filter(x=>keyOf(x)!==keyOf(p))].slice(0,5);write('recent',state.recent)}
async function loadWeather(p,{remember=true}={}){
  const token=++loadToken;loadController?.abort();loadController=new AbortController();const controller=loadController;
  const previous=state.place;const cacheKey='weather:'+keyOf(p);const cache=read(cacheKey,null);
  state.place=p;state.data=null;state.aq=null;displayPlace(p);$('save-place').disabled=false;$('dashboard').hidden=true;$('refresh').disabled=true;status('Loading forecast…');
  if(cache?.data){state.data=cache.data;state.aq=cache.aq;state.updated=cache.updated;render();status('Showing saved forecast while refreshing…')}
  const timeout=setTimeout(()=>controller.abort(),14000);
  try{
    const [forecast,air]=await Promise.allSettled([getForecast(p,controller.signal),getAir(p,controller.signal)]);
    if(token!==loadToken)return;
    if(forecast.status!=='fulfilled'||!forecast.value?.current||!forecast.value?.hourly?.time||!forecast.value?.daily?.time)throw Error('Weather unavailable');
    state.data=forecast.value;state.aq=air.status==='fulfilled'?air.value.current:null;state.updated=Date.now();
    const existing=read('cache-keys',[]).filter(k=>k!==cacheKey);existing.unshift(cacheKey);while(existing.length>8){try{localStorage.removeItem('atmos:'+existing.pop())}catch{break}}write('cache-keys',existing);
    write(cacheKey,{data:state.data,aq:state.aq,updated:state.updated});status('');render();
  }catch(err){
    if(token!==loadToken)return;
    if(cache?.data){status('Live data unavailable. Showing saved weather from '+new Date(cache.updated).toLocaleString()+'.',true)}
    else{status('Could not load weather for '+p.name+'. Check your connection and try Refresh.',true);$('dashboard').hidden=true}
  }finally{
    clearTimeout(timeout);if(token===loadToken){$('refresh').disabled=false;write('place',p);if(remember&&keyOf(previous)!==keyOf(p))touchRecent(p);renderPlaces()}
  }
}
function render(){
  if(!state.data)return;
  const {current:c,hourly:h,daily:d,timezone}=state.data,i=hourIndex(state.data);
  const [label,icon,sky]=weather(c.weather_code,c.is_day);
  put('local-time',(c.time?.split('T')[0]||'')+' · '+clock(c.time)+' local');
  put('condition',label);put('weather-icon',icon);$('hero').dataset.sky=sky;
  put('temperature',temp(c.temperature_2m)+(number(c.temperature_2m)?state.unit:''));put('feels-like','Feels like '+temp(c.apparent_temperature));
  put('range','H '+temp(d.temperature_2m_max?.[0])+'  ·  L '+temp(d.temperature_2m_min?.[0]));put('precipitation-now','Rain chance '+fmtUnit(h.precipitation_probability?.[i],'%'));
  renderHourly();renderWeekly();renderMetrics();renderAir();renderSun();
  const notice=$('weather-notice');const storms=d.weather_code?.slice(0,2).some(code=>[95,96,99].includes(code));
  notice.hidden=!storms;if(storms)notice.textContent='Thunderstorms are forecast today or tomorrow. Check your local weather authority for official warnings.';
  put('updated','Fetched '+(state.updated?new Date(state.updated).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'—')+' · '+(timezone||'Local time'));
  $('dashboard').hidden=false;
}
function renderHourly(){
  const h=state.data.hourly,i=hourIndex(state.data),end=Math.min(i+24,h.time.length);
  const values=(state.mode==='rain'?h.precipitation_probability:h.temperature_2m)||[];
  const valid=values.slice(i,end).filter(number);
  const min=state.mode==='rain'?0:Math.min(...valid),max=state.mode==='rain'?100:Math.max(...valid);
  $('chart').replaceChildren();$('hourly').replaceChildren();
  $('chart').setAttribute('aria-label',(state.mode==='rain'?'Rain probability':'Temperature')+' over the next 24 hours');
  for(let j=i;j<end;j++){
    const v=values[j],bar=el('div','chart-bar');
    bar.style.height=(number(v)?Math.max(4,Math.min(100,8+(v-min)/(max-min||1)*92)):0)+'%';bar.title=clock(h.time[j])+' · '+(state.mode==='rain'?fmtUnit(v,'%'):temp(v));$('chart').append(bar);
    const cell=el('div','hour-cell');cell.append(el('span','muted',j===i?'Now':clock(h.time[j])),el('span','hour-icon',weather(h.weather_code?.[j],h.is_day?.[j])[1]),el('strong','',temp(h.temperature_2m?.[j])),el('small','',fmtUnit(h.precipitation_probability?.[j],'%')));$('hourly').append(cell)
  }
}
function renderWeekly(){
  const d=state.data.daily, lows=d.temperature_2m_min||[], highs=d.temperature_2m_max||[];
  const min=Math.min(...lows.filter(number)),max=Math.max(...highs.filter(number)),span=max-min||1;
  $('weekly').replaceChildren();
  d.time.slice(0,7).forEach((date,i)=>{
    const row=el('div','weekly-row'), [label,icon]=weather(d.weather_code?.[i]);const cloud=el('span','weekly-icon',icon);cloud.title=label;
    const range=el('div','range-labels'),track=el('span','range-track'),fill=el('span','range-fill');
    if(number(lows[i])&&number(highs[i])){fill.style.left=(lows[i]-min)/span*100+'%';fill.style.width=Math.max(3,(highs[i]-lows[i])/span*100)+'%';track.append(fill)}
    range.append(el('span','low',temp(lows[i])),track);
    row.append(el('strong','',i===0?'Today':weekday(date)),cloud,el('span','rain-value',fmtUnit(d.precipitation_probability_max?.[i],'%')),range,el('span','high',temp(highs[i])));$('weekly').append(row)
  });
}
function renderMetrics(){
  const c=state.data.current,h=state.data.hourly,d=state.data.daily,i=hourIndex(state.data);
  const uv=h.uv_index?.[i],vis=h.visibility?.[i],wind=c.wind_speed_10m;
  const windUnit=state.unit==='F'?'mph':'km/h', speed=n=>number(n)?fmtUnit(state.unit==='F'?n/1.609344:n,windUnit):'—';
  const list=[
    ['◌','Humidity',fmtUnit(c.relative_humidity_2m,'%'),'Relative humidity'],
    ['➜','Wind',speed(wind),direction(c.wind_direction_10m)+' · Gusts '+speed(c.wind_gusts_10m)],
    ['☼','UV index',fmt(uv,1),'Daily max '+fmt(d.uv_index_max?.[0],1)],
    ['◉','Visibility',number(vis)?fmtUnit(vis/(state.unit==='F'?1609.344:1000),state.unit==='F'?'mi':'km',1):'—','Horizontal visibility'],
    ['⇅','Pressure',fmtUnit(c.pressure_msl,'hPa'),'Sea-level pressure'],
    ['☁','Cloud cover',fmtUnit(c.cloud_cover,'%'),'Sky coverage'],
    ['♧','Dew point',temp(h.dew_point_2m?.[i]),'Condensation temperature'],
    ['☂','Precipitation',fmtUnit(d.precipitation_sum?.[0],'mm',1),'Today’s forecast total'],
    ['◒','Feels like',temp(c.apparent_temperature),'Apparent temperature']
  ];
  $('metrics').replaceChildren();list.forEach(([icon,label,value,detail])=>{const card=el('article','metric'),heading=el('span','metric-label');heading.append(el('span','metric-icon',icon),el('span','',label));card.append(heading,el('strong','',value),el('small','',detail));$('metrics').append(card)})
}
function renderAir(){
  const a=state.aq,aq=a?.us_aqi;
  let label='Unavailable';if(number(aq))label=aq<=50?'Good':aq<=100?'Moderate':aq<=150?'Unhealthy for sensitive groups':aq<=200?'Unhealthy':aq<=300?'Very unhealthy':'Hazardous';
  put('aq-value',fmt(aq));put('aq-label',label);put('aq-text',number(aq)?'US Air Quality Index':'Air data unavailable');$('aq-marker').hidden=!number(aq);$('aq-marker').style.left=(number(aq)?Math.max(0,Math.min(100,aq/300*100)):0)+'%';
  $('pollutants').replaceChildren();[['PM2.5',a?.pm2_5],['PM10',a?.pm10],['Ozone',a?.ozone]].forEach(([label,value])=>{const node=el('div');node.append(el('small','muted',label),el('strong','',fmtUnit(value,'µg/m³',1)));$('pollutants').append(node)})
}
function renderSun(){
  const d=state.data.daily,c=state.data.current,sunrise=d.sunrise?.[0],sunset=d.sunset?.[0];
  put('sunrise',clock(sunrise));put('sunset',clock(sunset));const duration=d.daylight_duration?.[0];
  put('daylight',number(duration)?Math.floor(duration/3600)+'h '+Math.floor(duration%3600/60)+'m of daylight':'Daylight unavailable');
  const mins=t=>{if(!t)return NaN;const [h,m]=t.split('T')[1].split(':').map(Number);return h*60+m};
  const start=mins(sunrise),end=mins(sunset),now=mins(c.time),p=(now-start)/(end-start);
  $('sun-marker').hidden=!number(p)||p<0||p>1;
  if(number(p)){$('sun-marker').style.left=(12+76*p)+'%';$('sun-marker').style.bottom=(10+Math.sin(p*Math.PI)*76)+'px'}
}
function renderPlaces(){
  $('saved').replaceChildren();$('recent').replaceChildren();const active=keyOf(state.place);
  const make=(p,saved)=>{const row=el('div','place-row'),btn=el('button','place-button'+(keyOf(p)===active?' active':''));btn.type='button';btn.append(el('strong','',p.name),el('small','',locationText(p)));btn.onclick=()=>loadWeather(p);row.append(btn);
    if(saved){const remove=el('button','remove','×');remove.type='button';remove.setAttribute('aria-label','Remove '+p.name+' from saved places');remove.onclick=()=>{state.saved=state.saved.filter(x=>keyOf(x)!==keyOf(p));write('saved',state.saved);renderPlaces()};row.append(remove)}return row};
  state.saved.forEach(p=>$('saved').append(make(p,true)));state.recent.forEach(p=>$('recent').append(make(p,false)));
  if(!state.saved.length)$('saved').append(el('p','muted small','Save a city using +.'));
  if(!state.recent.length)$('recent').append(el('p','muted small','No recent searches.'));
  const saved=state.saved.some(p=>keyOf(p)===active);$('save-place').textContent=saved?'✓':'＋';$('save-place').disabled=saved||state.saved.length>=12;$('save-place').title=saved?'Already saved':state.saved.length>=12?'Maximum 12 saved cities':'Save current location';
}
function closeResults(){clearTimeout(timer);searchToken++;searchController?.abort();$('results').hidden=true;$('city-search').setAttribute('aria-expanded','false');matches=[]}
async function search(query,selectFirst=false){
  const token=++searchToken;searchController?.abort();searchController=new AbortController();
  if(query.length<2){closeResults();put('search-status','Enter at least two characters.');return}
  put('search-status','Searching…');
  try{
    const data=await json('https://geocoding-api.open-meteo.com/v1/search',{name:query,count:6,language:'en',format:'json'},searchController.signal);
    if(token!==searchToken)return;matches=data.results||[];$('results').replaceChildren();
    if(!matches.length){closeResults();put('search-status','No matching cities found.');return}
    if(selectFirst&&matches.length===1){selectPlace(matches[0]);return}
    matches.forEach(p=>{const b=el('button','',null);b.type='button';b.append(el('strong','',p.name),el('small','',locationText(p)));b.onclick=()=>selectPlace(p);$('results').append(b)});
    $('results').hidden=false;$('city-search').setAttribute('aria-expanded','true');put('search-status','Choose a matching city.');
    if(selectFirst)$('results').querySelector('button')?.focus();
  }catch(e){if(token===searchToken&&e.name!=='AbortError')put('search-status','Search unavailable. Try again.')}
}
function selectPlace(p){$('city-search').value='';closeResults();put('search-status','');touchRecent(p);loadWeather(p)}
$('city-search').addEventListener('input',()=>{closeResults();put('search-status','');const q=$('city-search').value.trim();if(q.length>=2)timer=setTimeout(()=>search(q),300)});
$('search-form').addEventListener('submit',e=>{e.preventDefault();clearTimeout(timer);search($('city-search').value.trim(),true)});
$('search-form').addEventListener('keydown',e=>{if(e.key==='Escape'){closeResults();$('city-search').focus()}if(e.key==='ArrowDown'&&document.activeElement===$('city-search')&&!$('results').hidden){e.preventDefault();$('results').querySelector('button')?.focus()}});
document.addEventListener('click',e=>{if(!$('search-form').contains(e.target))closeResults()});
$('save-place').onclick=()=>{if(!state.saved.some(p=>keyOf(p)===keyOf(state.place))&&state.saved.length<12){state.saved.push(state.place);write('saved',state.saved);renderPlaces()}};
$('clear-recent').onclick=()=>{state.recent=[];write('recent',[]);renderPlaces()};
$('refresh').onclick=()=>loadWeather(state.place,{remember:false});
$('locate').onclick=()=>{if(!navigator.geolocation){status('Geolocation is unavailable. Search for your city instead.',true);return}$('locate').disabled=true;status('Getting your location…');navigator.geolocation.getCurrentPosition(pos=>{$('locate').disabled=false;const {latitude,longitude}=pos.coords;loadWeather({id:'gps',name:'My location',country:latitude.toFixed(2)+'°, '+longitude.toFixed(2)+'°',latitude,longitude})},()=>{$('locate').disabled=false;status('Location access unavailable. Search for your city or enable location permission.',true)},{timeout:10000,maximumAge:300000})};
function preferences(){document.documentElement.dataset.theme=state.theme;$('theme').textContent=state.theme==='dark'?'☼':'☾';$('theme').setAttribute('aria-label','Switch to '+(state.theme==='dark'?'light':'dark')+' theme');$('celsius').setAttribute('aria-pressed',state.unit==='C');$('fahrenheit').setAttribute('aria-pressed',state.unit==='F')}
// Reveal the incoming theme from the center of the theme toggle.
function themeRippleGeometry(rect,width,height){
  const x=Math.max(0,Math.min(width,rect.left+rect.width/2));
  const y=Math.max(0,Math.min(height,rect.top+rect.height/2));
  return {x,y,radius:Math.ceil(Math.hypot(Math.max(x,width-x),Math.max(y,height-y)))+2};
}
let themeTransitioning=false;
function applyTheme(theme){
  state.theme=theme;
  write('theme',theme);
  preferences();
}
function toggleTheme(){
  if(themeTransitioning)return;
  const next=state.theme==='dark'?'light':'dark';
  if(!document.startViewTransition||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    applyTheme(next);
    return;
  }
  const root=document.documentElement;
  const {x,y,radius}=themeRippleGeometry($('theme').getBoundingClientRect(),window.innerWidth,window.innerHeight);
  root.style.setProperty('--theme-ripple-x',x+'px');
  root.style.setProperty('--theme-ripple-y',y+'px');
  root.style.setProperty('--theme-ripple-radius',radius+'px');
  root.classList.add('theme-ripple');
  themeTransitioning=true;
  const cleanup=()=>{
    root.classList.remove('theme-ripple');
    for(const name of ['--theme-ripple-x','--theme-ripple-y','--theme-ripple-radius'])root.style.removeProperty(name);
    themeTransitioning=false;
  };
  try{
    const transition=document.startViewTransition(()=>applyTheme(next));
    // The update still runs if the browser skips the visual transition.
    transition.ready.catch(()=>{});
    transition.finished.then(cleanup,()=>{applyTheme(next);cleanup()});
  }catch{
    applyTheme(next);
    cleanup();
  }
}
$('theme').onclick=toggleTheme;
for(const [id,unit] of [['celsius','C'],['fahrenheit','F']])$(id).onclick=()=>{state.unit=unit;write('unit',unit);preferences();render()};
for(const [id,mode] of [['chart-temp','temp'],['chart-rain','rain']])$(id).onclick=()=>{state.mode=mode;$('chart-temp').setAttribute('aria-pressed',mode==='temp');$('chart-rain').setAttribute('aria-pressed',mode==='rain');if(state.data)renderHourly()};
function connection(){put('connection',navigator.onLine?'Online':'Offline');document.body.classList.toggle('offline',!navigator.onLine)}
window.addEventListener('online',()=>{connection();loadWeather(state.place,{remember:false})});window.addEventListener('offline',connection);
preferences();connection();renderPlaces();loadWeather(state.place,{remember:false});
setInterval(()=>{if(navigator.onLine&&!document.hidden&&!$('refresh').disabled)loadWeather(state.place,{remember:false})},15*60*1000);
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

// Cursor-weighted 3D tilt. Delegate events so dynamically rendered metrics work too.
function cardTilt(clientX,clientY,rect,maxAngle){
  if(!rect.width||!rect.height)return {x:0,y:0};
  const clamp=n=>Math.max(-1,Math.min(1,n));
  const horizontal=clamp((clientX-rect.left)/rect.width*2-1);
  const vertical=clamp((clientY-rect.top)/rect.height*2-1);
  return {x:-vertical*maxAngle,y:horizontal*maxAngle};
}
function setupCardTilt(){
  if(!window.matchMedia)return;
  const preference=window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let active=null, bounds=null;
  function reset(){
    if(!active)return;
    active.classList.remove('is-tilting');
    active.style.removeProperty('--tilt-x');
    active.style.removeProperty('--tilt-y');
    active=null;bounds=null;
  }
  document.addEventListener('pointermove',event=>{
    if(!preference.matches||event.pointerType!=='mouse'){reset();return}
    const card=event.target.closest?.('.panel, .metric');
    if(!card){reset();return}
    if(card!==active){
      reset();
      active=card;
      // Capture the original rectangle before applying the transform to avoid wobble.
      bounds=card.getBoundingClientRect();
      card.classList.add('is-tilting');
    }
    const tilt=cardTilt(event.clientX,event.clientY,bounds,card.classList.contains('metric')?10:7);
    card.style.setProperty('--tilt-x',tilt.x.toFixed(2)+'deg');
    card.style.setProperty('--tilt-y',tilt.y.toFixed(2)+'deg');
  },{passive:true});
  document.addEventListener('pointerout',event=>{
    if(active&&(!event.relatedTarget||!active.contains(event.relatedTarget)))reset();
  },{passive:true});
  document.addEventListener('pointercancel',reset);
  window.addEventListener('resize',reset,{passive:true});
  window.addEventListener('scroll',reset,{passive:true,capture:true});
  window.addEventListener('blur',reset);
  preference.addEventListener?.('change',reset);
}
setupCardTilt();
