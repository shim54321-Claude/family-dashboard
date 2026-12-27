# usage: build.py <apk> <out.cmd> [url of the apk]
import sys,hashlib,pathlib
H=pathlib.Path(__file__).parent; head=(H/'head.txt').read_text('utf-8')
apk,out=sys.argv[1:3]; url=sys.argv[3] if len(sys.argv)>3 else 'https://g.cohen-family.online/kitchen-app/shalat.apk'
t=head.rstrip('\n')+'\n'+(H/'start.ps1').read_text('utf-8')
t=t.replace('@APPURL@',url).replace('@APPSUM@',hashlib.sha256(open(apk,'rb').read()).hexdigest().upper())
assert head.isascii() and t.count('#==PS==')==1 and '@APP' not in t
bad=[c for c in t if c in '\u201c\u201d\u2018\u2019\u201e\u201a\u200e\u200f\ufeff\u2013\u2014']; assert not bad,bad
pathlib.Path(out).write_bytes(t.replace('\r\n','\n').replace('\n','\r\n').encode('utf-8')); print(out,len(t.splitlines()),'lines')
