"""Incremental client archive. Secrets arrive only on hidden stdin."""
import hashlib,json,os,pathlib,sys,urllib.parse,urllib.request,datetime
ORIGIN='https://ritmo-gestao-criativa.agenciaminimumdesign.chatgpt.site'
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):raise ValueError('Redirecionamento bloqueado')
def request(url,headers,body=None):
 u=urllib.parse.urlsplit(url)
 if u.scheme+'://'+u.netloc!=ORIGIN:raise ValueError('Destino não autorizado')
 return urllib.request.build_opener(NoRedirect).open(urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),headers=headers),timeout=60)
def sha(path):
 h=hashlib.sha256()
 with open(path,'rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
 return h.hexdigest()
def download(url,headers,path):
 with request(url,headers) as src,open(path,'wb') as dest:
  for chunk in iter(lambda:src.read(1024*1024),b''):dest.write(chunk)
def prepare(data,output,export,headers):
 if data.get('formatVersion')!=2 or data.get('format')!='ritclean-clients' or 'workspace' in data:raise ValueError('Formato de clientes inválido')
 entities=data['entities'];keys=[e['key'] for e in entities]
 if len(keys)!=len(set(keys)):raise ValueError('Registros duplicados')
 known={x['entity_key']:x for x in data['known']};plan=[];now=datetime.datetime.now(datetime.timezone.utc)
 for e in entities:
  old=known.get(e['key']);same=old and old['source_signature']==e['sourceSignature']
  if same:
   verified=datetime.datetime.fromisoformat(old['verified_at'].replace('Z','+00:00'))
   if (now-verified).total_seconds()<86400:continue
  item={**e,'existing':old,'action':'verify' if same else 'update' if old else 'create'};item.pop('content',None)
  if e['kind']!='folder' and not same:
   path=output/(hashlib.sha256(e['key'].encode()).hexdigest()[:24]+('-Ficha.txt' if e['kind']=='summary' else '-'+str(e.get('attachmentId','arquivo'))))
   if e['kind']=='summary':path.write_text(e['content'],encoding='utf-8')
   else:
    sep='&' if '?' in export['downloadUrl'] else '?'
    download(export['downloadUrl']+sep+'fileId='+urllib.parse.quote(e['attachmentId'],safe=''),headers,path)
   if path.stat().st_size!=e['size']:raise ValueError('Arquivo incompleto: '+e['name'])
   actual=sha(path)
   if e['sha256'] and actual!=e['sha256']:raise ValueError('Ficha divergente')
   item.update(localPath=str(path.resolve()),sha256=actual)
  elif old:item['sha256']=old.get('sha256')
  plan.append(item)
 return {'formatVersion':2,'runId':data['runId'],'rootFolderId':export['folderId'],'entityCount':len(entities),'clientCount':len(data['clients']),'fileCount':len(data['attachments']),'pendingCount':len(plan),'items':plan,'known':data['known']}
def main():
 prev_attrs=None;termios_mod=None
 if sys.stdin.isatty():
  try:
   import termios as termios_mod
   prev_attrs=termios_mod.tcgetattr(sys.stdin);a=termios_mod.tcgetattr(sys.stdin);a[3]&=~(termios_mod.ECHO|termios_mod.ICANON);a[6][termios_mod.VMIN]=1;a[6][termios_mod.VTIME]=0;termios_mod.tcsetattr(sys.stdin,termios_mod.TCSANOW,a);print('Ready for client backup JSON (hidden stdin)',flush=True)
  except ImportError:termios_mod=None
 try:
  c=json.loads(sys.stdin.readline());e=c['export'];headers={'Content-Type':'application/json','OAI-Sites-Authorization':'Bearer '+c['siteToken'],'X-RitClean-Backup-Token':e['downloadToken']}
  if c.get('action')=='sync':
   with request(e['syncUrl'],headers,c['body']) as response:print(response.read().decode())
   return
  output=pathlib.Path(c['outputDir']).resolve();output.mkdir(parents=True,exist_ok=True);os.chmod(output,0o700)
  snapshot=output/'clientes.json';download(e['downloadUrl'],headers,snapshot)
  if sha(snapshot)!=e['snapshotSha256']:raise ValueError('Snapshot divergente')
  data=json.loads(snapshot.read_bytes());plan=prepare(data,output,e,headers);plan_path=output/'plano.json';plan_path.write_text(json.dumps(plan,ensure_ascii=False,indent=2),encoding='utf8')
  print(json.dumps({'planPath':str(plan_path),'pendingCount':plan['pendingCount'],'clients':plan['clientCount'],'files':plan['fileCount']},ensure_ascii=False))
 finally:
  if termios_mod and prev_attrs is not None:termios_mod.tcsetattr(sys.stdin,termios_mod.TCSANOW,prev_attrs)
if __name__=='__main__':
 try:main()
 except Exception as ex:print(json.dumps({'error':str(ex)}));sys.exit(1)
