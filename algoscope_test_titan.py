import pathlib,tempfile,unittest
from algoscope.titan import audit,to_dot,to_markdown
class TitanTests(unittest.TestCase):
 def test_audit(self):
  with tempfile.TemporaryDirectory() as d:
   pathlib.Path(d,'app.py').write_text('import math\nclass A:\n def f(self,x):\n  if x: return 1\n  return 0\n')
   result=audit(d)
   self.assertEqual(result['summary']['functions'],1)
   self.assertEqual(result['dependencies']['math'],1)
   self.assertIn('digraph',to_dot(result))
   self.assertIn('API Contract',to_markdown(result))
