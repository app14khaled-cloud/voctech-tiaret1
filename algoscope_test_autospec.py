import pathlib,tempfile,unittest
from algoscope.autospec import infer
class AutoSpecTests(unittest.TestCase):
 def test_dataclass(self):
  with tempfile.TemporaryDirectory() as d:
   pathlib.Path(d,'models.py').write_text('from dataclasses import dataclass\n@dataclass\nclass Product:\n name: str\n price: float\n active: bool\n')
   s=infer(d)['spec'];self.assertEqual(s['collections'][0]['id'],'product');self.assertEqual(s['collections'][0]['fields'][1]['type'],'number')
