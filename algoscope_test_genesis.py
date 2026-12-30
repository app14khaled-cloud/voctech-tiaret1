import pathlib,tempfile,unittest
from algoscope.genesis import generate,validate
class GenesisTests(unittest.TestCase):
 def test_generate(self):
  spec={'title':'Test','collections':[{'id':'items','label':'Items','fields':[{'id':'name','label':'Name','type':'text'}]}]}
  with tempfile.TemporaryDirectory() as d:
   out=generate(spec,pathlib.Path(d)/'app')
   self.assertIn('localStorage', (out/'index.html').read_text())
   self.assertTrue((out/'spec.json').exists())
 def test_bad_spec(self):
  with self.assertRaises(ValueError):validate({'title':'X','collections':[{'id':'../bad','label':'x','fields':[]}]})
