import importlib.util
import io
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('config_backup',pathlib.Path(__file__).parents[1]/'scripts/configuration_backup.py')
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)

class ConfigurationBackupTests(unittest.TestCase):
    def test_projection_omits_operational_and_credentials(self):
        w={'people':[{'id':'rafael'}],'settings':{'estimates':[60]},'activities':[{'logs':['private']}],'projects':['private'],'events':['private'],'workDays':['private'],'pin':'sensitive'}
        self.assertEqual(b.app_configuration(w),{'people':w['people'],'settings':w['settings']})
        site={'id':b.SITE_ID,'siwc_bypass_bearer_token':'not-exported','source_repository_credential':{'token':'not-exported'},'access_policy':{'allowed_users':[{'role':'owner'}]}}
        platform=b.platform_configuration(site,{'entries':[{'key':'SECRET','value':'not-exported','is_secret':True}]},[])
        self.assertNotIn('not-exported',json.dumps(platform))
        self.assertEqual(platform['environment']['keys'][0]['key'],'SECRET')
        site['access_policy']['external_visitor_count']=1
        with self.assertRaises(ValueError):b.platform_configuration(site,{},[])
    def test_unchanged_config_ignores_workspace_counter_and_activity(self):
        site={'id':b.SITE_ID,'access_policy':{'allowed_users':[{'role':'owner'}]}}
        with tempfile.TemporaryDirectory() as tmp:
            inp={'sourceDir':tmp,'outputDir':tmp,'publication':{'commit_sha':'a'*40,'version_number':1},'site':site,'environment':{'entries':[]},'schedules':[],'siteToken':'hidden'}
            app={'people':[],'settings':{},'commercial':{'salesTeam':[],'creditFees':[]}}
            signature=b.sha(b.encoded({'formatVersion':1,'commit':'a'*40,'app':app,'platform':b.platform_configuration(site,inp['environment'],[])}))
            inp['existing']={'signature':signature,'complete':True,'files':[]}
            data={'workspace':{**app,'activities':[{'timer':'changed'}]},'version':999}
            with patch('urllib.request.urlopen',side_effect=[io.BytesIO(json.dumps(data).encode()),io.BytesIO(json.dumps({'salesTeam':[],'creditFees':[]}).encode())]):
                result=b.build(inp)
            self.assertFalse(result['changed'])
            self.assertFalse(list(pathlib.Path(tmp).iterdir()))
    def test_hidden_input_accepts_long_configuration(self):
        import os,pty,select,subprocess,sys
        master,slave=pty.openpty()
        script=pathlib.Path(__file__).parents[1]/'scripts/configuration_backup.py'
        code="import importlib.util; s=importlib.util.spec_from_file_location('b',"+repr(str(script))+"); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print('SIZE='+str(len(m.read_input()['data'])))"
        proc=subprocess.Popen([sys.executable,'-c',code],stdin=slave,stdout=slave,stderr=slave)
        os.close(slave)
        received=b''
        while b'(hidden): ' not in received:
            self.assertTrue(select.select([master],[],[],10)[0]);received+=os.read(master,4096)
        payload=json.dumps({'data':'q'*30000}).encode()+b'\n'
        while payload:payload=payload[os.write(master,payload):]
        while b'SIZE=30000' not in received:
            self.assertTrue(select.select([master],[],[],10)[0]);received+=os.read(master,4096)
        self.assertEqual(proc.wait(timeout=10),0)
        os.close(master)
        self.assertNotIn(b'q'*20,received)

    def test_source_archive_round_trip(self):
        import subprocess,tarfile
        source=pathlib.Path(__file__).parents[1]
        commit=subprocess.check_output(['git','-C',str(source),'rev-parse','HEAD'],text=True).strip()
        content,entries=b.source_archive(source,commit)
        self.assertGreater(len(entries),100)
        self.assertFalse(any(e['path'].startswith('docs/qa/') for e in entries))
        with tarfile.open(fileobj=io.BytesIO(content),mode='r:gz') as archive:
            for e in entries:
                self.assertEqual(b.sha(archive.extractfile('source/'+e['path']).read()),e['sha256'])
        self.assertIn('package-lock.json',{e['path'] for e in entries})

if __name__=='__main__':unittest.main()
