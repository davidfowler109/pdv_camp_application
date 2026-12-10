"""Offline scholarship issuance. Never connects to the camp database."""
from pathlib import Path
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from collections import Counter, defaultdict
from contextlib import contextmanager
import argparse, hashlib, html, io, json, os, re, secrets, shutil, subprocess, sys, unicodedata, uuid, zipfile
import openpyxl
from PIL import Image, ImageDraw, ImageFont

HOME = Path(__file__).resolve().parent
ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'
MONTHS = {'ene':1,'feb':2,'mar':3,'abr':4,'may':5,'jun':6,'jul':7,'ago':8,'sep':9,'oct':10,'nov':11,'dic':12}
ES_MONTHS = ['', 'ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']

def read_json(p): return json.loads(Path(p).read_text(encoding='utf-8'))
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def fingerprint(rows): return hashlib.sha256(json.dumps(rows,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
def save_json(p, obj):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    temp=p.with_suffix('.tmp');temp.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8');os.replace(temp,p)

def parse_money(v):
    try:
        if isinstance(v,bool): raise ValueError()
        n=Decimal(str(v).replace('$','').replace(' ','').replace(',','.'))
        if not n.is_finite() or n<0 or n*100!=(n*100).to_integral_value(): raise ValueError()
        return int(n*100)
    except (InvalidOperation,ValueError): raise ValueError('Family payment must be a nonnegative dollar amount with at most two decimals.')

def parse_date(v):
    if isinstance(v,datetime): return v.date().isoformat()
    if isinstance(v,date): return v.isoformat()
    text=str(v).strip()
    try:return date.fromisoformat(text).isoformat()
    except ValueError:pass
    m=re.fullmatch(r'(\d{1,2})/([A-Za-zÁÉÍÓÚáéíóú]+|\d{1,2})/(\d{4})',text)
    if not m: raise ValueError('Expiration must be an Excel date, YYYY-MM-DD, or DD/Mon/YYYY.')
    month=int(m[2]) if m[2].isdigit() else MONTHS.get(m[2].lower()[:3])
    return date(int(m[3]),month,int(m[1])).isoformat()

def read_allocations(path, profile):
    wb=openpyxl.load_workbook(path,read_only=True,data_only=False)
    try:
        if profile['sheet'] not in wb.sheetnames:raise ValueError('Sheet not found: '+profile['sheet'])
        cols={k:openpyxl.utils.column_index_from_string(v)-1 for k,v in profile['columns'].items()}
        rows=[];organizations=set()
        for number,raw in enumerate(wb[profile['sheet']].iter_rows(values_only=True),1):
            raw=list(raw)+[None]*max(0,max(cols.values())+1-len(raw))
            if not any(v is not None for v in raw):continue
            org=str(raw[cols['organization']] or '').strip()
            if org.casefold() in ('total','totals'):continue
            if number<=2 and org.casefold().startswith(('iglesia/grupo','organization','church/group')):continue
            try:
                quantity=raw[cols['quantity']]
                if isinstance(quantity,bool) or not isinstance(quantity,(int,float)) or int(quantity)!=quantity or not 1<=quantity<=10000:raise ValueError('Quantity must be a whole number from 1 to 10000.')
                if not org:raise ValueError('Organization is required.')
                key=org.casefold()
                if key in organizations:raise ValueError('Duplicate organization row; combine its quantity first.')
                week_text=str(raw[cols['week']] or '').strip()
                week=profile['weeks'].get(week_text)
                if week is None:raise ValueError('Unknown camp week: '+repr(week_text)+'. Add an explicit week mapping to config.json.')
                start,end=week['start'],week['end']
                if date.fromisoformat(end)<date.fromisoformat(start):raise ValueError('Camp ends before it starts.')
                rows.append({'organization':org,'quantity':int(quantity),'familyPaysCents':parse_money(raw[cols['familyPays']]),'expiresOn':parse_date(raw[cols['expiration']]),'weekStartsOn':start,'weekEndsOn':end,'weekLabel':week['label'],'weekLabelEs':week['labelEs']})
                organizations.add(key)
            except (ValueError,TypeError) as exc:raise ValueError(f'Row {number}: {exc}') from exc
        if not rows:raise ValueError('No allocations found.')
        return rows
    finally:wb.close()

@contextmanager
def registry_lock(state):
    state.mkdir(parents=True,exist_ok=True);lock=state/'issuance.lock'
    try:fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY)
    except FileExistsError:raise ValueError('Another issuance run is active. If a run crashed, verify it stopped before removing state/issuance.lock.')
    try:os.write(fd,str(os.getpid()).encode());os.close(fd);yield
    finally:lock.unlink(missing_ok=True)

def validate_registry(registry):
    codes=[]
    for batch in registry['batches'].values():
        for a in batch['allocations']:
            if len(a['codes'])!=a['quantity']:raise ValueError('Damaged issuance record: quantity mismatch.')
            codes.extend(a['codes'])
    if len(codes)!=len(set(codes)) or any(not re.fullmatch(r'[0-9A-HJKMNP-TV-Z]{8}',c) for c in codes):raise ValueError('Damaged issuance record: duplicate or invalid codes.')
    return set(codes)

def issue(registry,batch_id,profile_name,rows,source_path,additional=False):
    seen=validate_registry(registry);fp=fingerprint(rows)
    if batch_id in registry['batches']:
        batch=registry['batches'][batch_id]
        if batch['inputFingerprint']!=fp or batch['profile']!=profile_name:raise ValueError('This batch already exists with different terms. Keep it unchanged; use a new batch name and a spreadsheet containing only the additional allocations.')
        return batch,False
    prior={(a['organization'].casefold(),a['weekStartsOn'],a['weekEndsOn']) for b in registry['batches'].values() for a in b['allocations']}
    if not additional and any((a['organization'].casefold(),a['weekStartsOn'],a['weekEndsOn']) in prior for a in rows):raise ValueError('Scholarships already exist for an organization/week in this input. To deliberately issue more, supply only additional quantities and use --additional with a new --batch name.')
    allocations=[]
    for row in rows:
        codes=[]
        for _ in range(row['quantity']):
            while True:
                code=''.join(secrets.choice(ALPHABET) for _ in range(8))
                if code not in seen:break
            seen.add(code);codes.append(code)
        allocations.append({**row,'allocationId':str(uuid.uuid4()),'codes':codes})
    batch={'profile':profile_name,'inputFingerprint':fp,'issuedAt':datetime.now().astimezone().isoformat(),'sourceFile':source_path.name,'sourceSha256':sha(source_path),'allocations':allocations}
    registry['batches'][batch_id]=batch
    return batch,True

def text_box(im,text,field,font_path):
    x0,y0,x1,y1=field['box'];draw=ImageDraw.Draw(im)
    for size in range(field['size'],11,-1):
        font=ImageFont.truetype(str(font_path),size);b=draw.textbbox((0,0),text,font=font)
        width,height=b[2]-b[0],b[3]-b[1]
        if width<=x1-x0 and height<=y1-y0:break
    else:raise ValueError('Text does not fit template: '+text)
    draw.text((x0+(x1-x0-width)/2-b[0],y0+(y1-y0-height)/2-b[1]),text,font=font,fill=field['color'])

def render_coupon(base,a,code,profile,font):
    im=base.copy();expiry=date.fromisoformat(a['expiresOn'])
    values={'week':a['weekLabelEs'],'code':code,'amount':f"{a['familyPaysCents']/100:.2f}",'expiration':f"{expiry.day:02d}/{list(MONTHS)[expiry.month-1].upper()}/{expiry.year}"}
    for k,v in values.items():text_box(im,v,profile['fields'][k],font)
    b=io.BytesIO();im.save(b,format='JPEG',quality=95,subsampling=0,optimize=True);return b.getvalue()

def find_runtime():
    candidates=[]
    if os.environ.get('SCHOLARSHIP_RUNTIME'):candidates.append(Path(os.environ['SCHOLARSHIP_RUNTIME']))
    candidates.append(Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies')
    candidates.extend(Path('C:/Program Files/WindowsApps').glob('OpenAI.CodexPrimaryRuntime.*/dependencies'))
    for root in candidates:
        node=root/'node/bin/node.exe';modules=root/'node/node_modules'
        if node.is_file() and (modules/'@oai/artifact-tool/package.json').is_file():return node,modules
    raise ValueError('Codex spreadsheet runtime not found. Set SCHOLARSHIP_RUNTIME to the bundled dependencies directory.')

def formatter_path():
    root=Path.home()/'.codex/plugins/cache/openai-primary-runtime/spreadsheets'
    files=sorted(root.glob('*/skills/spreadsheets/container_tools/set_default_font.py'))
    if not files:raise ValueError('Codex workbook formatter not found. Run with the Codex desktop spreadsheet tools installed.')
    return files[-1]

def format_workbook(workbook):
    # The bundled formatter uses POSIX fchmod; Windows does not expose that API.
    script="import os,runpy,sys; os.fchmod=getattr(os,'fchmod',lambda fd,mode:None); tool=sys.argv.pop(1); runpy.run_path(tool,run_name='__main__')"
    subprocess.run([sys.executable,'-c',script,str(formatter_path()),str(workbook),'--middle','--print-output','Scholarship codes','--print-output','Allocation summary'],check=True,capture_output=True,text=True)

def generate_outputs(batch_id,batch,profile,out,node,modules,font):
    out.mkdir(parents=True,exist_ok=True);zdir=out/'Organization ZIPs';zdir.mkdir(exist_ok=True)
    template=(HOME/profile['template']).resolve();base=Image.open(template).convert('RGB')
    if (out/'manifest.json').exists():
        old=read_json(out/'manifest.json')
        if old['templateSha256']!=sha(template) or old.get('layoutFingerprint')!=fingerprint(profile['fields']):raise ValueError('The artwork or layout changed. Choose a new --output-dir to preserve the previous coupons.')
    if list(base.size)!=profile['templateSize']:raise ValueError('Template dimensions changed. Update templateSize and field boxes before generating.')
    # Check every field before writing any archive.
    for a in batch['allocations']:render_coupon(base,a,a['codes'][0],profile,font)
    payload={'batchId':batch_id,**batch}
    save_json(out/'batch.json',payload)
    env={**os.environ,'SCHOLARSHIP_ARTIFACT_MODULES':str(modules)}
    subprocess.run([str(node),str(HOME/'workbook.mjs'),str(out/'batch.json'),str(out/'Scholarship codes.xlsx')],env=env,check=True,capture_output=True,text=True)
    format_workbook(out/'Scholarship codes.xlsx')
    files=[];all_codes=[]
    for i,a in enumerate(batch['allocations'],1):
        slug=re.sub(r'[^A-Z0-9]+','_',unicodedata.normalize('NFKD',a['organization']).encode('ascii','ignore').decode().upper()).strip('_')[:100]
        archive=zdir/f"{i:02d}_{slug}_{a['quantity']}_BECAS.zip"
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_STORED) as z:
            for code in a['codes']:
                image=render_coupon(base,a,code,profile,font);z.writestr(code+'.jpg',image);all_codes.append(code)
                if i==1 and code==a['codes'][0]:(out/'Coupon preview.jpg').write_bytes(image)
        with zipfile.ZipFile(archive) as z:
            if z.testzip() is not None or set(z.namelist())!={c+'.jpg' for c in a['codes']}:raise ValueError('Archive verification failed.')
            for name in z.namelist():
                with Image.open(io.BytesIO(z.read(name))) as im:im.verify()
        files.append({'organization':a['organization'],'quantity':a['quantity'],'file':archive.name,'bytes':archive.stat().st_size,'sha256':sha(archive)})
        print(f"{a['organization']}: {a['quantity']} coupons",flush=True)
    expected=[c for a in batch['allocations'] for c in a['codes']]
    if Counter(all_codes)!=Counter(expected):raise ValueError('Coupon/code mismatch.')
    manifest={'batchId':batch_id,'template':template.name,'templateSha256':sha(template),'layoutFingerprint':fingerprint(profile['fields']),'workbookSha256':sha(out/'Scholarship codes.xlsx'),'couponCount':len(all_codes),'organizations':files}
    save_json(out/'manifest.json',manifest)
    links=''.join(f'<tr><td>{html.escape(f["organization"])}</td><td>{f["quantity"]}</td><td><a download href="Organization%20ZIPs/{f["file"]}">Descargar ZIP</a></td></tr>' for f in files)
    (out/'Organization downloads.html').write_text('<!doctype html><html lang="es"><meta charset="utf-8"><title>Becas</title><style>body{font:16px Arial;margin:32px}td,th{padding:10px;text-align:left}</style><h1>Cupones de becas</h1><table><tr><th>Organización</th><th>Cupones</th><th>Archivo</th></tr>'+links+'</table></html>',encoding='utf-8')
    with zipfile.ZipFile(out/'All organization ZIPs.zip','w',compression=zipfile.ZIP_STORED) as z:
        for f in files:z.write(zdir/f['file'],'Organization ZIPs/'+f['file'])
        z.write(out/'Organization downloads.html','Organization downloads.html')
    verify_workbook(out/'Scholarship codes.xlsx',batch)
    return manifest

def verify_workbook(path,batch):
    wb=openpyxl.load_workbook(path,read_only=True,data_only=True)
    try:
        actual=[r for r in wb['Scholarship codes'].iter_rows(min_row=7,max_row=6+sum(a['quantity'] for a in batch['allocations']),min_col=2,max_col=7,values_only=True)]
        expected=[(a['organization'],code,a['familyPaysCents']/100,datetime.fromisoformat(a['expiresOn']),a['weekLabel'],a['allocationId']) for a in batch['allocations'] for code in a['codes']]
        if actual!=expected:raise ValueError('Saved workbook differs from issued records.')
        summary=wb['Allocation summary'];total=8+len(batch['allocations'])
        if summary.cell(total,3).value!=len(expected) or summary.cell(total,10).value!=len(expected):raise ValueError('Saved workbook totals do not reconcile.')
    finally:wb.close()

def main():
    parser=argparse.ArgumentParser(description='Generate or rebuild a scholarship workbook and organization coupon ZIPs.')
    parser.add_argument('--profile',required=True);parser.add_argument('--batch',required=True)
    parser.add_argument('--input',type=Path);parser.add_argument('--config',type=Path,default=HOME/'config.json')
    parser.add_argument('--state-dir',type=Path,default=HOME/'state');parser.add_argument('--output-dir',type=Path)
    parser.add_argument('--additional',action='store_true');parser.add_argument('--check',action='store_true',help='Validate input without issuing or exporting anything.')
    args=parser.parse_args()
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,79}',args.batch):raise ValueError('Use a batch name with letters, numbers, underscores or hyphens.')
    config=read_json(args.config);profile=config['profiles'][args.profile]
    source=(args.input or HOME/profile['input']).resolve();source_hash=sha(source);rows=read_allocations(source,profile)
    print(f"{len(rows)} allocations; {sum(r['quantity'] for r in rows)} scholarships")
    if args.check:return
    node,modules=find_runtime();formatter_path();font=Path(config.get('font','C:/Windows/Fonts/arialbd.ttf'))
    if not font.is_file():raise ValueError('Font not found: '+str(font))
    out=(args.output_dir or HOME/'generated'/args.batch).resolve()
    # A permanent receipt prevents a different batch from overwriting an existing output folder.
    if (out/'batch.json').exists() and read_json(out/'batch.json')['batchId']!=args.batch:raise ValueError('Output folder belongs to a different batch.')
    with registry_lock(args.state_dir):
        registry_path=args.state_dir/'issued-codes.json'
        if not registry_path.exists():raise ValueError('Issuance record missing. Restore state/issued-codes.json from backup before generating scholarships.')
        registry=read_json(registry_path)
        batch,created=issue(registry,args.batch,args.profile,rows,source,args.additional)
        if created:
            if registry_path.exists():shutil.copy2(registry_path,args.state_dir/'issued-codes.previous.json')
            save_json(registry_path,registry)
        print('New batch reserved.' if created else 'Reusing the existing batch codes.')
        # Save codes before exporting; a failed image/export retry must reuse them.
        manifest=generate_outputs(args.batch,batch,profile,out,node,modules,font)
        if sha(source)!=source_hash:raise ValueError('Source changed during generation; review before distributing.')
        print(f"VERIFIED: {manifest['couponCount']} coupons in {len(manifest['organizations'])} organization ZIPs.\nOutput: {out}")

if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError,subprocess.CalledProcessError) as exc:
        print('ERROR: '+str(exc),file=sys.stderr)
        if isinstance(exc,subprocess.CalledProcessError):print(exc.stderr,file=sys.stderr)
        sys.exit(1)
