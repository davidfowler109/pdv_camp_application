import unittest, tempfile, json, copy
from pathlib import Path
from datetime import datetime
from generate import issue, parse_money, parse_date, read_json, validate_registry, fingerprint, HOME

class IssuanceTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.source=Path(self.temp.name)/'source.xlsx';self.source.write_bytes(b'fictional test input')
        self.rows=[{'organization':'Fictional Church','quantity':3,'familyPaysCents':1500,'expiresOn':'2026-12-26','weekStartsOn':'2027-01-12','weekEndsOn':'2027-01-16','weekLabel':'January 12–16, 2027','weekLabelEs':'12–16 DE ENERO DE 2027'}]
        self.registry={'version':1,'batches':{}}
    def tearDown(self):self.temp.cleanup()
    def test_same_batch_keeps_codes(self):
        first,created=issue(self.registry,'test-1','children',self.rows,self.source)
        self.assertTrue(created)
        again,created=issue(self.registry,'test-1','children',self.rows,self.source)
        self.assertFalse(created);self.assertEqual(first['allocations'],again['allocations'])
    def test_changed_terms_cannot_replace_batch(self):
        issue(self.registry,'test-1','children',self.rows,self.source)
        changed=copy.deepcopy(self.rows);changed[0]['quantity']=4
        with self.assertRaises(ValueError):issue(self.registry,'test-1','children',changed,self.source)
    def test_additional_quantity_requires_explicit_flag(self):
        first,_=issue(self.registry,'test-1','children',self.rows,self.source)
        with self.assertRaises(ValueError):issue(self.registry,'test-2','children',self.rows,self.source)
        second,_=issue(self.registry,'test-2','children',self.rows,self.source,True)
        self.assertTrue(set(first['allocations'][0]['codes']).isdisjoint(second['allocations'][0]['codes']))
        self.assertEqual(len(validate_registry(self.registry)),6)
    def test_duplicate_code_is_detected(self):
        first,_=issue(self.registry,'test-1','children',self.rows,self.source)
        first['allocations'][0]['codes'][1]=first['allocations'][0]['codes'][0]
        with self.assertRaises(ValueError):validate_registry(self.registry)
    def test_zero_is_a_valid_family_payment(self):
        self.assertEqual(parse_money('$0'),0);self.assertEqual(parse_money('$15.25'),1525)
        for v in ['$15.001','-1','NaN',None,True]:
            with self.assertRaises(ValueError):parse_money(v)
    def test_spanish_and_excel_dates(self):
        self.assertEqual(parse_date('26/Dic/2026'),'2026-12-26')
        self.assertEqual(parse_date(datetime(2026,12,26)),'2026-12-26')
        with self.assertRaises(ValueError):parse_date('31/Feb/2027')
    def test_original_issuance_is_present_and_unique(self):
        r=read_json(HOME/'state/issued-codes.json');self.assertGreaterEqual(len(validate_registry(r)),450)
        self.assertTrue({'children-2027-initial','youth-2027-initial'}.issubset(r['batches']))
        self.assertEqual(sum(a['quantity'] for k in ['children-2027-initial','youth-2027-initial'] for a in r['batches'][k]['allocations']),450)
        for b in r['batches'].values():
            rows=[{k:v for k,v in a.items() if k not in ('codes','allocationId')} for a in b['allocations']]
            self.assertEqual(fingerprint(rows),b['inputFingerprint'])

if __name__=='__main__':unittest.main()
