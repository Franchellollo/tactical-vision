import http from 'node:http';
import fs from 'node:fs/promises';
const host='127.0.0.1';
const privateMode = process.argv[2]==='--grid';
const port = privateMode ? 8867 : 8866;
const origin='http://'+host+':'+port;
let report;
if(privateMode) {
  if(!process.argv[3]) throw Error('Supply the private GRID pilot directory');
  const {readSeries} = await import('./tools/series.mjs');
  const folders=process.argv.slice(3);
  if(folders.length>8)throw Error('Use up to eight local series at a time.');
  const study=await readSeries(folders);
  report=Buffer.from(JSON.stringify(study));
}
const files=new Map();
for(const name of ['index.html','main.css','mark.svg','board.mjs','board.css','rehearsal.mjs','rehearsal.css','playbook.mjs','playbook.css','pregame.mjs','pregame.css','review.mjs','review.css','replay.mjs','replay.css','insights.mjs','main.mjs','map.mjs','metrics.mjs','demo.mjs','coach.mjs','compare.mjs','scouting.mjs']){
  const file=new URL('./app/'+name,import.meta.url);
  const stat=await fs.lstat(file);
  if(!stat.isFile()||stat.nlink!==1)throw Error('Requires regular app files');
  files.set('/'+name,{file,mime:({mjs:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'})[name.split('.').pop()]});
}
files.set('/',files.get('/index.html'));
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src "+(privateMode?"'self'":"'none'")+"; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if(req.headers.host!==host+':'+port && (privateMode||req.headers.host!=='localhost:'+port))return res.writeHead(403).end();
  if(privateMode && req.url==='/local/scout'){
    // A cross-origin page cannot read or trigger a data import. No file paths,
    // input data or actor identifiers are ever accepted over HTTP.
    if(req.method!=='POST' || req.headers.origin!==origin ||
       req.headers['x-tactical-view']!=='local' ||
       (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin') ||
       req.headers['transfer-encoding'] || Number(req.headers['content-length']||0)!==0)
      return res.writeHead(403).end();
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Length':report.length});
    return res.end(report);
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
  const entry=files.get(req.url.split('?')[0]);
  if(!entry)return res.writeHead(404).end();
  try{
    let out=await fs.readFile(entry.file);
    if(privateMode && entry.mime==='text/html'){
      out=Buffer.from(out.toString().replace('<head>','<head><meta name="local-pilot" content="grid">'));
    }
    res.writeHead(200,{'Content-Type':entry.mime+'; charset=utf-8','Content-Length':out.length});
    res.end(req.method==='HEAD'?undefined:out);
  }catch{res.writeHead(500).end()}
});
server.listen(port,host,()=>console.log('Tactical Vision '+(privateMode?'(local GRID) ':'')+origin+'/'));
