'use strict';
const A=window.Analytics,$=id=>document.getElementById(id),data=window.DATA||[],keys=['AQI','PM2.5','PM10','NO2','SO2','CO','Ozone'];let page=0;
const fmt=v=>A.finite(v)?new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(v):'—';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value;}
function viewURL(){const url=new URL(location.href);for(const id of ['start','end','metric','rolling','threshold'])url.searchParams.set(id,$(id).value);return url.href;}
const params=new URLSearchParams(location.search);for(const id of ['start','end'])if(validDate(params.get(id)))$(id).value=params.get(id);if(keys.includes(params.get('metric')))$('metric').value=params.get('metric');if(['1','7','30'].includes(params.get('rolling')))$('rolling').value=params.get('rolling');if(params.has('threshold')&&Number.isFinite(+params.get('threshold')))$('threshold').value=String(Math.max(0,Math.min(500,+params.get('threshold'))));
function toast(s){$('toast').textContent=s;$('toast').classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.add('hidden'),3500);}
function save(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function rows(){return A.range(data,$('start').value,$('end').value);}
function longestRun(rs,threshold){let best=0,run=0,previous=null;for(const r of rs){const time=Date.parse(r.date+'T00:00:00Z');run=r.AQI>threshold?(previous!==null&&time-previous===86400000?run+1:1):0;best=Math.max(best,run);previous=time;}return best;}
function bars(entries){const max=Math.max(0,...entries.map(r=>r.value||0));return entries.map(r=>`<div class="bar-row"><span>${esc(r.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${max?(r.value||0)/max*100:0}%"></div></div><strong>${fmt(r.value)}${r.suffix||''}</strong></div>`).join('')||'<p class="empty">No observations in this range.</p>';}
function lineChart(rs,key,n){if(!rs.length)return '<p class="empty">Choose a date range containing observations.</p>';const w=1100,h=270,p=44,vals=rs.map(r=>r[key]),avg=A.rolling(rs,key,n),max=Math.max(1,...vals.filter(A.finite)),x=i=>p+i/Math.max(1,rs.length-1)*(w-2*p),y=v=>h-p-v/max*(h-2*p);function path(values){let open=false;return values.map((v,i)=>{if(!A.finite(v)){open=false;return '';}const command=open?'L':'M';open=true;return `${command}${x(i).toFixed(1)},${y(v).toFixed(1)}`;}).join(' ');}return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Daily ${esc(key)} and trailing mean, ${rs[0].date} through ${rs.at(-1).date}. Detailed observations appear in the table.">${[0,.25,.5,.75,1].map(f=>`<line class="gridline" x1="${p}" x2="${w-p}" y1="${y(max*f)}" y2="${y(max*f)}"/><text x="3" y="${y(max*f)+4}">${fmt(max*f)}</text>`).join('')}<path class="series" style="opacity:${n>1?.35:1};stroke-width:1.5" d="${path(vals)}"/>${n>1?`<path class="average" d="${path(avg)}"/>`:''}${rs.map((row,i)=>i>0 && i<rs.length-1 && rs.length>700 && row.date.endsWith("-01-01") && i/rs.length>.07 && i/rs.length<.93 ? `<text text-anchor="middle" x="${x(i)}" y="${h-10}">${row.date.slice(0,4)}</text>` : "").join("")}<text x="${p}" y="${h-10}">${rs[0].date}</text><text text-anchor="end" x="${w-p}" y="${h-10}">${rs.at(-1).date}</text></svg>`;}
function renderCalendar(records, threshold) {
  const months = new Map();
  for (const row of records) {
    if (!A.finite(row.AQI)) continue;
    const key = row.date.slice(0, 7);
    const cell = months.get(key) || { days: 0, above: 0 };
    cell.days++;
    if (row.AQI > threshold) cell.above++;
    months.set(key, cell);
  }
  const years = [...new Set(records.map(row => row.date.slice(0, 4)))].sort();
  const labels = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const colors = ['#e9f2f0','#c4dfd6','#85bbac','#397c70','#124b44'];
  const body = years.map(year => '<tr><th scope="row">'+year+'</th>'+labels.map((label, i) => {
    const cell = months.get(year+'-'+String(i+1).padStart(2,'0'));
    if (!cell) return '<td>�</td>';
    const level = Math.ceil(cell.above / cell.days * 4);
    return '<td style="background:'+colors[level]+';color:'+(level>2?'white':'#123a33')+'" title="'+label+' '+year+': '+cell.above+' of '+cell.days+' days">'+cell.above+'</td>';
  }).join('')+'</tr>').join('');
  $('season-grid').innerHTML='<table aria-label="Days above AQI '+threshold+'"><thead><tr><th>Year</th>'+labels.map(m=>'<th scope="col">'+m+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>';
  const days = [...months.values()].reduce((sum,c)=>sum+c.days,0);
  const above = [...months.values()].reduce((sum,c)=>sum+c.above,0);
  $('season-summary').textContent = days ? above+' of '+days+' observed days exceeded AQI '+threshold+' ('+fmt(100*above/days)+'%).' : 'No observations in this range.';
}
function render(){const rs=rows(),key=$('metric').value,n=+$('rolling').value,threshold=+$('threshold').value,values=rs.map(r=>r[key]).filter(A.finite),count=rs.filter(r=>r.AQI>threshold).length;
if ($('season-grid')) renderCalendar(rs, threshold);
$('status').textContent=$('start').value>$('end').value?'Start date is after the end date. Choose a valid range.':`${rs.length} daily observations · ${key}${key==='AQI'?' index':' in source units'} · ${$('start').value||'first date'} to ${$('end').value||'last date'}`;
$('metrics').innerHTML=[['Days in range',rs.length],['Mean '+key,fmt(A.mean(values))],['Median '+key,fmt(A.median(values))],['Highest '+key,fmt(values.length?Math.max(...values):null)]].map(([l,v])=>`<div class="metric"><strong>${v}</strong><span>${l}</span></div>`).join('');
$('meanLegend').style.display=n>1?'':'none';$('trendTitle').textContent=`Daily ${key}${key==='AQI'?'':' · source units'}`;if ($('trendMeaning')) {
  const monthly = A.groupMean(rs, row => row.date.slice(0,7), key).filter(row => A.finite(row.value));
  const peak = monthly.reduce((best,row) => !best || row.value > best.value ? row : best, null);
  $('trendTitle').textContent = key === 'AQI' ? 'When was Delhi’s air most polluted?' : key + ' levels over time';
  const month = peak && new Date(peak.label+'-01T00:00:00Z').toLocaleString('en',{month:'long',year:'numeric',timeZone:'UTC'});
  $('trendMeaning').textContent = peak ? month+' had the highest average in this selection: '+fmt(peak.value)+' '+(key==='AQI'?'AQI':'in source units')+' across '+peak.count+' recorded '+(peak.count===1?'day':'days')+'.'+(key==='AQI'?' Higher AQI means worse air.':'') : 'No readings for the selected dates.';
  $('meanLegend').innerHTML='<i class="orange"></i>'+n+'-day average';
}
$('trend').innerHTML=lineChart(rs,key,n);$('thresholdLabel').textContent=threshold;$('exceedance').textContent=`${count} days · ${rs.length?fmt(count/rs.length*100):'0'}%`;$('streak').textContent=`Longest consecutive run above ${threshold}: ${longestRun(rs,threshold)} days.`;
const cats=['Good','Satisfactory','Moderate','Poor','Very poor','Severe'];$('categories').innerHTML=bars(cats.map(label=>({label,value:rs.filter(r=>A.category(r.AQI)===label).length,suffix:' days'})));
const months=A.groupMean(rs,r=>r.date.slice(5,7),key).map(r=>({...r,label:new Date(Date.UTC(2024,+r.label-1,1)).toLocaleString('en',{month:'short',timeZone:'UTC'})}));$('monthly').innerHTML=bars(months);
const years=A.groupMean(rs,r=>r.date.slice(0,4),key);$('yearly').innerHTML=bars(years.map(r=>({...r,label:r.label+' · '+r.count+' days'})));$('yearNote').textContent=years.length>1?'Compare like periods: a partial winter and a full year have different seasonal coverage.':'Expand the range to compare more years.';
renderTable();const url=new URL(location.href);for(const id of ['start','end','metric','rolling','threshold'])url.searchParams.set(id,$(id).value);try{history.replaceState(null,'',url);}catch{}
}
function renderTable(){const key=$('metric').value,rs=rows().slice();if($('sort').value==='worst')rs.sort((a,b)=>(b[key]??-Infinity)-(a[key]??-Infinity)||a.date.localeCompare(b.date));if($('sort').value==='recent')rs.reverse();page=Math.max(0,Math.min(page,Math.ceil(rs.length/50)-1));const subset=rs.slice(page*50,page*50+50);$('rows').innerHTML=subset.map(r=>`<tr><td>${r.date}</td><td class="num">${fmt(r.AQI)}</td><td>${A.category(r.AQI)}</td>${keys.slice(1).map(k=>`<td class="num">${fmt(r[k])}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="9">No observations in the selected range.</td></tr>';$('page').textContent=`Page ${rs.length?page+1:0} of ${Math.ceil(rs.length/50)}`;$('previous').disabled=page===0;$('next').disabled=(page+1)*50>=rs.length;$('tableCaption').textContent=`Showing ${subset.length} of ${rs.length} matching observations.`;}
for(const id of ['start','end','metric','rolling','threshold'])$(id).addEventListener('input',()=>{page=0;render();});$('sort').onchange=()=>{page=0;renderTable();};$('previous').onclick=()=>{page--;renderTable();};$('next').onclick=()=>{page++;renderTable();};$('reset').onclick=()=>{$('start').value='2021-01-01';$('end').value='2024-12-31';$('metric').value='AQI';$('rolling').value='7';$('threshold').value='200';page=0;render();};
$('export').onclick=()=>save('delhi-air-quality-filtered.csv',A.csv([['Date',...keys],...rows().map(r=>[r.date,...keys.map(k=>r[k])])]),'text/csv;charset=utf-8');
$('summary').onclick=()=>{const rs=rows(),key=$('metric').value;save('delhi-research-summary.md',`# Delhi historical air-quality summary\n\nRange: ${$('start').value} through ${$('end').value}\nObservations: ${rs.length}\nTrailing mean window: ${$('rolling').value} days\nMetric: ${key}${key==='AQI'?'':' (source units)'}\nMean: ${fmt(A.mean(rs.map(r=>r[key])))}\nMedian: ${fmt(A.median(rs.map(r=>r[key])))}\nDays with AQI above ${$('threshold').value}: ${rs.filter(r=>r.AQI>+$('threshold').value).length}\n\nSource: repository-owned 2021–2024 CSV. Upstream methodology and units are not fully documented. Historical analysis only.\n\nView: ${viewURL()}\n`,'text/markdown;charset=utf-8');};
const unique=new Set(data.map(r=>r.date)),expected=data.length?(Date.parse(data.at(-1).date)-Date.parse(data[0].date))/86400000+1:0;$('quality').textContent=`${data.length} rows; ${unique.size} unique dates; ${data.length-unique.size} duplicate dates; ${expected-unique.size} missing calendar dates; ${data.reduce((s,r)=>s+keys.filter(k=>!A.finite(r[k])).length,0)} missing numeric cells. Snapshot coverage: ${data[0]?.date||'none'} to ${data.at(-1)?.date||'none'}.`;
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(viewURL());toast('Filtered view link copied.');}catch{toast('Copy the address bar to share this view.');}};try{document.body.classList.toggle('dark',localStorage.getItem('atmos.theme')==='dark');}catch{}function themeLabel(){$('theme').textContent=document.body.classList.contains('dark')?'Light theme':'Dark theme';}themeLabel();$('theme').onclick=()=>{document.body.classList.toggle('dark');try{localStorage.setItem('atmos.theme',document.body.classList.contains('dark')?'dark':'light');}catch{}themeLabel();};function motion(){const p=document.body.classList.toggle('paused');$('motion').textContent=p?'Resume motion':'Pause motion';$('motion').setAttribute('aria-pressed',String(p));}$('motion').onclick=motion;$('orb').onclick=motion;render();

document.addEventListener('visibilitychange',()=>document.body.classList.toggle('hidden-page',document.hidden));
