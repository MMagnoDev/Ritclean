"""RitClean backup builder. Credentials arrive only on hidden stdin, never in files."""
import csv, datetime, hashlib, io, json, os, pathlib, re, sqlite3, sys, tempfile, urllib.parse, urllib.request, zipfile
ORIGIN = 'https://ritmo-gestao-criativa.agenciaminimumdesign.chatgpt.site'
STAGES = ['Prévia','Paleta','Apresentação','Artes personalizadas','Social media','Site','Consultoria','Finalização','Material de apoio','Fotos de IA','Posts','Montagem de prévia','Vetores','Enviar e-mail','Mini site','Landing page','Institucional','E-commerce','Cartão digital','Bio personalizada','Estrutura da bio']
def safe(value):
    value=re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', str(value)).strip(' .')[:100]
    return value or 'sem-nome'
def sha(path, method='sha256'):
    h=hashlib.new(method)
    with open(path,'rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    return h.hexdigest()
def excel(value):
    s=str(value or '')
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) else s
def validate(data):
    if data.get('format')!='ritclean-backup' or data.get('formatVersion')!=1: raise ValueError('Formato de backup inválido')
    w=data['workspace']; projects={p['id'] for p in w['projects']}; activities={a['id'] for a in w['activities']}
    if len(projects)!=len(w['projects']) or len(activities)!=len(w['activities']): raise ValueError('IDs duplicados')
    if any(a['projectId'] not in projects for a in w['activities']): raise ValueError('Projeto ausente')
    if len({f['id'] for f in data['attachments']})!=len(data['attachments']):raise ValueError('Anexos duplicados')
    for f in data['attachments']:
        if not re.fullmatch(r'[\w-]{1,100}',f['id']) or f['size']<0: raise ValueError('Anexo inválido')
        if f['project_id'] not in projects: raise ValueError('Projeto do anexo ausente')
        # Archived/expired cards can leave metadata queued for storage cleanup;
        # keep those bytes too rather than silently discard them.
    return w
def bundle(snapshot_path, file_dir, output_dir):
    data=json.loads(pathlib.Path(snapshot_path).read_bytes());w=validate(data)
    output=pathlib.Path(output_dir);output.mkdir(parents=True,exist_ok=True)
    projects={p['id']:p for p in w['projects']};activities={a['id']:a for a in w['activities']};people={p['id']:p['name'] for p in w['people']}
    index=[];used=set()
    for f in data['attachments']:
        source=pathlib.Path(file_dir)/f['id']
        if not source.is_file() or source.stat().st_size!=f['size']:raise ValueError('Arquivo ausente ou incompleto: '+f['name'])
        p=projects[f['project_id']];a=activities.get(f['activity_id']);stage='Briefing' if f['kind']=='briefing' else (STAGES[a['stage']] if a and a['stage']<len(STAGES) else 'Histórico')
        path='Clientes/'+safe(p['agency'])+'/'+safe(p['name'])+'-'+safe(p['id'])+'/'+safe(stage)+'/'+safe(f['id'])+'-'+safe(f['name'])
        if path in used:raise ValueError('Caminho de anexo duplicado')
        used.add(path);index.append({'id':f['id'],'path':path,'size':f['size'],'sha256':sha(source),'objectKey':f['object_key']})
    csv_path=output/'Consulta-projetos.csv'
    with csv_path.open('w',encoding='utf-8-sig',newline='') as out:
        writer=csv.writer(out,delimiter=';');writer.writerow(['ID do projeto','Agência','Cliente','Pacote','Etapa','Responsável','Status','Dia de trabalho','Prazo','Produção prevista (min)','Tempo registrado (min)','Alterações','Briefing','Anotações importantes','Promessas e condições','Card excluído'])
        for a in w['activities']:
            p=projects[a['projectId']];writer.writerow([excel(v) for v in [p['id'],p['agency'],p['name'],p.get('packageName'),a.get('serviceId') or STAGES[a['stage']],people.get(a['ownerId']),a['status'],a.get('scheduled'),a.get('due'),a['estimate'],sum(l['minutes'] for l in a['logs']),sum(d['type']=='changes' for d in a['decisions']),p.get('briefing'),p.get('importantNotes'),p.get('specialConditions'),'Sim' if a.get('deleted') else 'Não']])
    manifest={'format':'ritclean-files','version':1,'runId':data['runId'],'snapshotSha256':sha(snapshot_path),'files':index}
    manifest_path=output/'manifesto.json';manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
    recovery='''# Recuperação do RitClean

Esta cópia contém dados.json, manifesto.json, Consulta-projetos.csv e todos os anexos listados, organizados em Clientes/Agência/Cliente/Etapa.

1. Preserve o ZIP original. Confira os hashes SHA-256 do manifesto e do snapshot.
2. Para consultar sem o site, abra Consulta-projetos.csv no Excel/Sheets e a pasta Clientes. Os históricos completos, tempos, decisões, briefings, notas e condições estão em dados.json.
3. Para recuperar o sistema, use uma instalação isolada do mesmo código do RitClean e as migrações do banco. Carregue workspace em workspaces (id main) com a versão registrada. Importe cada linha de attachments e grave seu arquivo no bucket usando o object_key original. Nunca substitua um banco de produção sem conferir o estado atual e fazer uma nova cópia.
4. Antes de reabrir para a equipe, encerre cronômetros abertos no horário createdAt deste backup, para não contar como trabalho o período em que o sistema esteve fora do ar. Confira relações de projetos, etapas, arquivos e histórico.
5. Reconfigure o PIN e o acesso. Credenciais, PINs, sessões e chaves não são exportados. A restauração deve ser conduzida pela liderança. O teste automático valida restauração isolada dos registros e bytes, sem alterar os projetos em produção.

O horário do snapshot e sua versão constam em dados.json. Alterações posteriores a esse horário pertencem à próxima cópia. Não exclua o original depois de restaurar.
'''
    archive=output/('RitClean-'+data['createdAt'].replace(':','-')+'.zip')
    with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,allowZip64=True) as z:
        z.write(snapshot_path,'dados.json');z.write(csv_path,'Consulta-projetos.csv');z.write(manifest_path,'manifesto.json');z.writestr('COMO-RECUPERAR.md',recovery)
        for item in index:z.write(pathlib.Path(file_dir)/item['id'],item['path'])
    # Restore into a fresh disposable database and verify every file. No live
    # workspace, bucket, security table or source data is modified.
    verify_archive(archive)
    return {'archive':str(archive.resolve()),'csv':str(csv_path.resolve()),'manifest':str(manifest_path.resolve()),'snapshot':str(pathlib.Path(snapshot_path).resolve()),'archiveBytes':archive.stat().st_size,'archiveSha256':sha(archive),'archiveMd5':sha(archive,'md5'),'snapshotSha256':sha(snapshot_path),'fileCount':len(index),'projectCount':len(projects),'activityCount':len(activities),'runId':data['runId'],'createdAt':data['createdAt'],'restoreTestPassed':True}
def verify_archive(archive):
    with zipfile.ZipFile(archive) as z:
        if z.testzip():raise ValueError('ZIP corrompido')
        raw=z.read('dados.json');data=json.loads(raw);w=validate(data);manifest=json.loads(z.read('manifesto.json'))
        if hashlib.sha256(raw).hexdigest()!=manifest['snapshotSha256']:raise ValueError('Snapshot divergente')
        if {f['id'] for f in manifest['files']}!={f['id'] for f in data['attachments']}:raise ValueError('Lista de anexos divergente')
        for f in manifest['files']:
            path=pathlib.PurePosixPath(f['path'])
            if path.is_absolute() or '..' in path.parts:raise ValueError('Caminho inseguro')
            h=hashlib.sha256();size=0
            with z.open(f['path']) as src:
                for chunk in iter(lambda:src.read(1024*1024),b''):h.update(chunk);size+=len(chunk)
            if h.hexdigest()!=f['sha256'] or size!=f['size']:raise ValueError('Anexo divergente')
        db=sqlite3.connect(':memory:');db.execute('CREATE TABLE workspaces(id TEXT PRIMARY KEY NOT NULL,data TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1)');db.execute('CREATE TABLE attachments(id TEXT PRIMARY KEY NOT NULL,project_id TEXT NOT NULL,activity_id TEXT,kind TEXT NOT NULL,name TEXT NOT NULL,size INTEGER NOT NULL,mime TEXT NOT NULL,object_key TEXT NOT NULL,created_at TEXT NOT NULL)')
        db.execute('INSERT INTO workspaces VALUES(?,?,?)',('main',json.dumps(w),data['workspaceVersion']))
        fields=['id','project_id','activity_id','kind','name','size','mime','object_key','created_at']
        db.executemany('INSERT INTO attachments VALUES(?,?,?,?,?,?,?,?,?)',[[f[k] for k in fields] for f in data['attachments']])
        assert json.loads(db.execute('SELECT data FROM workspaces').fetchone()[0])==w
        assert {r[0]:dict(zip(fields,r)) for r in db.execute('SELECT * FROM attachments')}=={f['id']:f for f in data['attachments']}
        db.close()
    return True
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise ValueError('Redirecionamento bloqueado')
def download(url,headers,target):
    if urllib.parse.urlsplit(url).scheme+'://'+urllib.parse.urlsplit(url).netloc!=ORIGIN:raise ValueError('Destino de download não autorizado')
    with urllib.request.build_opener(NoRedirect).open(urllib.request.Request(url,headers=headers),timeout=60) as response,open(target,'wb') as out:
        while True:
            chunk=response.read(1024*1024)
            if not chunk:break
            out.write(chunk)
def main():
    prev_attrs=None;termios_mod=None
    if sys.stdin.isatty():
        try:
            import termios as termios_mod
            prev_attrs=termios_mod.tcgetattr(sys.stdin);attrs=termios_mod.tcgetattr(sys.stdin);attrs[3]&=~termios_mod.ECHO;termios_mod.tcsetattr(sys.stdin,termios_mod.TCSANOW,attrs);print('Ready for backup JSON (hidden stdin).',flush=True)
        except ImportError:termios_mod=None
    try:
        config=json.loads(sys.stdin.readline());export=config['export'];output=pathlib.Path(config['outputDir']).resolve();output.mkdir(parents=True,exist_ok=True);os.chmod(output,0o700)
        headers={'OAI-Sites-Authorization':'Bearer '+config['siteToken'],'X-RitClean-Backup-Token':export['downloadToken']}
        snapshot=output/'dados.json';download(export['downloadUrl'],headers,snapshot)
        if sha(snapshot)!=export['snapshotSha256']:raise ValueError('Snapshot não confere com o servidor')
        data=json.loads(snapshot.read_bytes());validate(data);files=output/'raw';files.mkdir(exist_ok=True)
        sep='&' if '?' in export['downloadUrl'] else '?'
        for f in data['attachments']:
            download(export['downloadUrl']+sep+'fileId='+urllib.parse.quote(f['id'],safe=''),headers,files/f['id'])
        print(json.dumps(bundle(snapshot,files,output),ensure_ascii=False),flush=True)
    finally:
        if termios_mod and prev_attrs is not None:termios_mod.tcsetattr(sys.stdin,termios_mod.TCSANOW,prev_attrs)
if __name__=='__main__':
    try:main()
    except Exception as e:print(json.dumps({'error':str(e)}));sys.exit(1)
