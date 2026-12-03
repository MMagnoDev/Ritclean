import importlib.util,json,pathlib,tempfile,unittest,datetime
s=importlib.util.spec_from_file_location('backup',pathlib.Path(__file__).resolve().parents[1]/'scripts/client_backup.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b)
class IncrementalTest(unittest.TestCase):
 def test_changed_only_and_periodic_audit(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=pathlib.Path(tmp);text='Ficha do cliente\nPacote: Vip\n';digest=b.hashlib.sha256(text.encode()).hexdigest()
   e={'key':'summary:a','kind':'summary','name':'Ficha do cliente.txt','parentKey':'client:a','projectId':'a','sourceSignature':'signature','sha256':digest,'size':len(text.encode()),'content':text}
   data={'formatVersion':2,'format':'ritclean-clients','runId':'run','clients':[{}],'attachments':[],'entities':[e],'known':[]}
   plan=b.prepare(data,p,{'folderId':'root'},{});self.assertEqual(plan['pendingCount'],1);self.assertEqual(pathlib.Path(plan['items'][0]['localPath']).read_text(),text)
   data['known']=[{'entity_key':e['key'],'source_signature':'signature','verified_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sha256':digest}]
   self.assertEqual(b.prepare(data,p,{'folderId':'root'}, {})['pendingCount'],0)
   data['known'][0]['verified_at']='2026-01-01T00:00:00Z';self.assertEqual(b.prepare(data,p,{'folderId':'root'}, {})['items'][0]['action'],'verify')
   e['content']='changed without hash';e['sourceSignature']='changed'
   with self.assertRaises(ValueError):b.prepare(data,p,{'folderId':'root'}, {})
if __name__=='__main__':unittest.main()
