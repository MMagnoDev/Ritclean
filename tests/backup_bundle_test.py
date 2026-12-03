import importlib.util,json,pathlib,tempfile,unittest,zipfile
spec=importlib.util.spec_from_file_location('backup',pathlib.Path(__file__).resolve().parents[1]/'scripts/backup_bundle.py');backup=importlib.util.module_from_spec(spec);spec.loader.exec_module(backup)
class BackupTest(unittest.TestCase):
 def test_complete_restore_and_tampering(self):
  with tempfile.TemporaryDirectory() as root:
   p=pathlib.Path(root);raw=p/'raw';raw.mkdir();(raw/'file-1').write_bytes(b'PDF BYTES')
   data={'format':'ritclean-backup','formatVersion':1,'runId':'run-1','createdAt':'2026-11-10T12:00:00Z','workspaceVersion':7,'workspace':{'projects':[{'id':'project-1','name':'=HYPERLINK(unsafe)','agency':'../Clean','importantNotes':'Preservar notas','specialConditions':'Condição especial'}],'people':[{'id':'rafael','name':'Rafael'}],'activities':[{'id':'activity-1','projectId':'project-1','stage':0,'ownerId':'rafael','status':'doing','estimate':60,'logs':[{'minutes':5}],'decisions':[]}]},'attachments':[{'id':'file-1','project_id':'project-1','activity_id':'activity-1','kind':'delivery','name':'../logo.pdf','size':9,'mime':'application/pdf','object_key':'original/logo.pdf','created_at':'2026-11-10T12:00:00Z'}]}
   snapshot=p/'snapshot.json';snapshot.write_text(json.dumps(data));result=backup.bundle(snapshot,raw,p/'out');self.assertTrue(result['restoreTestPassed']);self.assertEqual(result['fileCount'],1);self.assertTrue(backup.verify_archive(result['archive']));self.assertIn("'=HYPERLINK",pathlib.Path(result['csv']).read_text(encoding='utf-8-sig'))
   bad=p/'tampered.zip'
   with zipfile.ZipFile(result['archive']) as source,zipfile.ZipFile(bad,'w') as dest:
    for f in source.infolist():dest.writestr(f,b'CHANGED' if f.filename.startswith('Clientes/') else source.read(f.filename))
   with self.assertRaises(ValueError):backup.verify_archive(bad)
   (raw/'file-1').unlink()
   with self.assertRaises(ValueError):backup.bundle(snapshot,raw,p/'missing')
if __name__=='__main__':unittest.main()
