import pathlib,tempfile,unittest
from algoscope.advanced import project_model,similarity,blueprint,html_report
class AdvancedTests(unittest.TestCase):
 def test_map_and_blueprint(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);(root/'app.py').write_text('def hello():\n return 1\n')
   m=project_model(root)
   self.assertEqual(len(m['files']),1)
   self.assertTrue(blueprint(m)['suggested_steps'])
   self.assertIn('AlgoScope Hyper',html_report(m))
 def test_similarity(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);a=root/'a';b=root/'b';a.mkdir();b.mkdir();(a/'a.py').write_text('x=1');(b/'a.py').write_text('x=2')
   self.assertEqual(len(similarity(a,b)['changed']),1)
