import pathlib, tempfile, unittest
from algoscope.__main__ import analyze,clone,compare,inspect_python
class TestCore(unittest.TestCase):
    def test_analysis(self):
        r=inspect_python('x.py',b'def f(n):\n for x in range(n):\n  print(x)\n')
        self.assertEqual(r['metrics']['loops'],1)
        self.assertEqual(r['functions'][0]['name'],'f')
    def test_clone(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=pathlib.Path(tmp); src=root/'src'; dst=root/'dst'; src.mkdir(); (src/'a.py').write_text('x=1')
            self.assertTrue(clone(src,dst)['identical'])
            (dst/'a.py').write_text('x=2')
            self.assertEqual(compare(src,dst)['modified'],['a.py'])
if __name__=='__main__': unittest.main()
