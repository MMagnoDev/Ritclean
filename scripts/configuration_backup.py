"""Build a versioned recovery package. Secrets enter via hidden stdin only."""
import datetime as dt
import os
import gzip
import hashlib
import io
import json
import pathlib
import subprocess
import sys
import tarfile
import urllib.request
from zoneinfo import ZoneInfo

SITE_ID = 'appgprj_6af0b6990fdc8191acfad1852fd65c02'
SITE_URL = 'https://ritmo-gestao-criativa.agenciaminimumdesign.chatgpt.site'
ROOT_FOLDER = '1FUIqFARIio0BaQYTeWrP_UXJCjBvAQIi'
CONFIG_FOLDER = '12x1qsI6e9aMhjLuu-HfMBO_0gsvCxsxD'


def encoded(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def app_configuration(workspace):
    # Deliberate whitelist: no client data, deliveries, timers, logs, PINs,
    # sessions, monthly metric snapshots, movements or backup credentials.
    return {key: workspace[key] for key in ['people', 'archivedPeople', 'settings', 'setupVersion', 'activityPlanVersion', 'deliveryServiceVersion', 'weeklyCapacityVersion', 'holdingVersion'] if key in workspace}


def platform_configuration(site, environment, schedules):
    if site.get('id') != SITE_ID:
        raise ValueError('Site diferente do destino autorizado.')
    policy = site.get('access_policy', {})
    if policy.get('external_visitor_count') or policy.get('allowed_groups') or policy.get('allowed_editors') or len(policy.get('allowed_users', [])) != 1 or policy['allowed_users'][0].get('role') != 'owner':
        raise ValueError('Acesso do Site precisa continuar restrito ao proprietário.')
    return {
        'site': {key: site.get(key) for key in ['id', 'title', 'description', 'slug', 'access_mode']},
        'url': SITE_URL,
        'access': {key: policy.get(key) for key in ['access_mode', 'allowed_account_user_ids', 'allowed_users', 'external_visitor_count', 'allowed_groups', 'allowed_workspace_group_ids', 'allowed_tenant_group_ids', 'allowed_editors']},
        # Values are deliberately omitted, including variables not flagged secret.
        'environment': {'keys': sorted([{'key': e['key'], 'isSecret': bool(e.get('is_secret')), 'restore': 'Reconfigurar na hospedagem; valor não exportado.'} for e in environment.get('entries', [])], key=lambda e: e['key'])},
        'automations': sorted([{key: s.get(key) for key in ['id', 'title', 'prompt', 'schedule', 'default_timezone', 'timezone', 'is_enabled']} for s in schedules], key=lambda s: s['id']),
        'backup': {'rootFolderId': ROOT_FOLDER, 'configurationFolderId': CONFIG_FOLDER, 'clientsRunbook': SITE_URL + '/api/backups/runbook'},
    }


def source_archive(source_dir, commit):
    raw = subprocess.check_output(['git', '-C', str(source_dir), 'archive', '--format=tar', '--prefix=source/', commit])
    output = io.BytesIO()
    entries = []
    with tarfile.open(fileobj=io.BytesIO(raw)) as original, tarfile.open(fileobj=output, mode='w') as clean:
        for member in original:
            name = member.name.removeprefix('source/')
            parts = pathlib.PurePosixPath(name).parts
            if name.startswith('docs/qa/'):
                continue  # Screenshots of operational QA are not application source.
            if any(p == '..' or p.startswith('.env') or p.startswith('.dev.vars') or p in ['.git', 'node_modules', '.wrangler', '.sites-runtime'] for p in parts) or name.endswith(('.pem', '.key', '.p12')):
                raise ValueError('Arquivo sensível ou estado local foi incluído no Git: ' + name)
            if member.issym() or member.islnk():
                raise ValueError('Link inesperado no código-fonte: ' + name)
            if member.isdir():
                clean.addfile(member)
            elif member.isfile():
                data = original.extractfile(member).read()
                entries.append({'path': name, 'size': len(data), 'sha256': sha(data)})
                clean.addfile(member, io.BytesIO(data))
            else:
                raise ValueError('Tipo inesperado no código-fonte: ' + name)
    compressed = gzip.compress(output.getvalue(), mtime=0)
    # Check every reconstructed source file before handing bytes to Drive.
    with tarfile.open(fileobj=io.BytesIO(compressed), mode='r:gz') as restored:
        for entry in entries:
            data = restored.extractfile('source/' + entry['path']).read()
            if len(data) != entry['size'] or sha(data) != entry['sha256']:
                raise ValueError('Falha ao validar restauração do código-fonte.')
    return compressed, entries


RESTORE = '''RITCLEAN — CONFIGURAÇÃO PARA RECONSTRUÇÃO

1. Confira o manifesto e os hashes SHA-256 de todos os arquivos. Extraia codigo-fonte.tar.gz em uma pasta nova. Nenhum arquivo deve apontar para fora de source/.
2. O código em source/ contém interface, regras de negócio, APIs, catálogo, testes, dependências fixadas e estrutura do banco. Use Node.js 22.13+ (Node 24 para os testes), npm ci ou o instalador indicado pelo ambiente e npm run build. O build produz dist/server/index.js e os recursos de interface.
3. Preserve a hospedagem privada. Em Sites, reutilize o projeto existente se ele estiver disponível; para uma reconstrução em NOVO projeto, gere o novo ID e atualize .openai/hosting.json. Não publique com ID antigo em outro projeto. Configure D1 como DB e R2 como BUCKET.
4. Em um banco NOVO, aplique os SQLs de drizzle/ na ordem. As tabelas auxiliares de sessões e de fechamento mensal são criadas pelos próprios módulos quando usadas. Não rode restauração sobre o banco de produção sem um plano de recuperação aprovado.
5. configuracao-aplicativo.json guarda equipe, colaboradores arquivados, cores, capacidade, catálogo de serviços/tempos/prazos e responsáveis padrão. Em uma instalação vazia, crie o workspace com seedWorkspace() e aplique esses campos ao novo workspace, preservando os formatos de lib/model.ts. Isso restaura as configurações, não os projetos reais.
6. configuracao-hospedagem-e-rotinas.json registra acesso privado, nomes das variáveis e automações. Reconfigure valores das variáveis, PIN universal da liderança, PINs individuais dos colaboradores e conexões Sites/Drive na conta correta. Os PINs individuais devem ser recriados em Segurança e backup; a cópia preserva as regras de acesso, nunca as credenciais. Tokens, senhas, cookies, hash do PIN e credenciais temporárias nunca são exportados.
7. Recrie as rotinas usando os prompts e horários registrados. Confira IDs do novo Site e das pastas antes de ativar. Não duplique rotinas existentes. Verifique a cópia por cliente e o fechamento mensal em ambiente de teste antes de retomar.
8. Clientes e anexos ficam nas pastas Clientes Clean, Clientes Minimum e Clientes a classificar do backup principal. Use as fichas e arquivos originais para reconstruir os projetos. Este pacote de configuração não contém dados operacionais, métricas realizadas, histórico mensal fechado, cronômetros, logs nem cada movimento. Esses registros não podem ser reconstruídos por esta cópia.
9. Execute os testes de tests/ e a compilação. Verifique permissões, anexos, conclusão, troca de responsável, métricas e rotinas antes de publicar. Preserve as cópias datadas anteriores.

A data do manifesto é a data da captura da configuração. A data do commit é a alteração do código. A data de detecção não pretende reconstruir a hora exata de uma mudança antiga feita na interface.
'''


def build(inp):
    source = pathlib.Path(inp['sourceDir']).resolve()
    out = pathlib.Path(inp['outputDir']).resolve()
    publication = inp['publication']
    commit = publication['commit_sha']
    if len(commit) != 40 or any(c not in '0123456789abcdef' for c in commit):
        raise ValueError('Commit inválido.')
    if inp['site'].get('id') != SITE_ID:
        raise ValueError('Site inválido.')
    request = urllib.request.Request(SITE_URL + '/api/workspace', headers={'OAI-Sites-Authorization': 'Bearer ' + inp['siteToken']})
    with urllib.request.urlopen(request, timeout=60) as response:
        current = json.load(response)
    app = app_configuration(current['workspace'])
    request = urllib.request.Request(SITE_URL + '/api/reconstruction-settings', headers={'OAI-Sites-Authorization': 'Bearer ' + inp['siteToken']})
    with urllib.request.urlopen(request, timeout=60) as response:
        business = json.load(response)
    app['commercial'] = {key: business[key] for key in ['salesTeam', 'creditFees', 'monthlyGoals'] if key in business}
    platform = platform_configuration(inp['site'], inp['environment'], inp['schedules'])
    signature = sha(encoded({'formatVersion': 1, 'commit': commit, 'app': app, 'platform': platform}))
    existing = inp.get('existing') or {}
    if existing.get('signature') == signature and existing.get('complete') is True:
        return {'changed': False, 'signature': signature, 'existing': existing}
    captured = dt.datetime.now(dt.timezone.utc)
    local = captured.astimezone(ZoneInfo('America/Sao_Paulo'))
    archive, entries = source_archive(source, commit)
    source_date = subprocess.check_output(['git', '-C', str(source), 'show', '-s', '--format=%cI', commit], text=True).strip()
    out.mkdir(parents=True, exist_ok=True)
    outputs = {'codigo-fonte.tar.gz': archive, 'configuracao-aplicativo.json': encoded(app), 'configuracao-hospedagem-e-rotinas.json': encoded(platform), 'COMO RESTAURAR.txt': RESTORE.encode()}
    files = [{'name': name, 'path': str(out / name), 'sha256': sha(data), 'md5': hashlib.md5(data).hexdigest(), 'size': len(data)} for name, data in outputs.items()]
    manifest = {'format': 'ritclean-configuration', 'formatVersion': 1, 'signature': signature, 'capturedAt': captured.isoformat(), 'capturedAtBrasilia': local.isoformat(), 'sourceChangedAt': source_date, 'publication': publication, 'siteId': SITE_ID, 'workspaceVersionObserved': current['version'], 'sourceFileCount': len(entries), 'sourceFiles': entries, 'files': [{k: v for k, v in f.items() if k != 'path'} for f in files], 'archiveRoundTripVerified': True, 'credentialsIncluded': False, 'operationalDataIncluded': False}
    outputs['manifesto.json'] = encoded(manifest)
    data = outputs['manifesto.json']
    files.append({'name': 'manifesto.json', 'path': str(out / 'manifesto.json'), 'sha256': sha(data), 'md5': hashlib.md5(data).hexdigest(), 'size': len(data)})
    for name, data in outputs.items():
        (out / name).write_bytes(data)
    plan = {'changed': True, 'signature': signature, 'capturedAt': manifest['capturedAt'], 'capturedAtBrasilia': manifest['capturedAtBrasilia'], 'sourceChangedAt': source_date, 'publication': publication, 'folderId': CONFIG_FOLDER, 'suggestedFolderName': local.strftime('%Y-%m-%d %Hh%M') + ' - v' + str(publication['version_number']) + ' - ' + signature[:12], 'files': files, 'sourceFileCount': len(entries), 'complete': False}
    (out / 'plano.json').write_bytes(encoded(plan))
    return {'changed': True, 'planPath': str(out / 'plano.json'), 'signature': signature, 'sourceFileCount': len(entries), 'files': len(files)}


def read_input():
    if not sys.stdin.isatty():
        return json.load(sys.stdin)
    # Disable canonical line buffering too: site metadata + routine prompts can
    # exceed a PTY's 4096-byte line limit. No secret is echoed or saved.
    import termios
    fd = sys.stdin.fileno()
    previous = termios.tcgetattr(fd)
    hidden = termios.tcgetattr(fd)
    hidden[3] &= ~(termios.ECHO | termios.ICANON)
    try:
        termios.tcsetattr(fd, termios.TCSANOW, hidden)
        print('Configuration backup input (hidden): ', end='', flush=True)
        data = bytearray()
        while b'\n' not in data:
            chunk = os.read(fd, 65536)
            if not chunk:
                raise ValueError('Entrada incompleta.')
            data.extend(chunk)
        return json.loads(data.split(b'\n', 1)[0])
    finally:
        termios.tcsetattr(fd, termios.TCSANOW, previous)
        print()


if __name__ == '__main__':
    print(json.dumps(build(read_input()), ensure_ascii=False))
