# Zips the wallpaper folder into aero-bay.zip, the file people drop onto Lively
import os,zipfile
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));W=R+'/wallpaper/'
with zipfile.ZipFile(R+'/aero-bay.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for n in sorted(os.listdir(W)):
        i=zipfile.ZipInfo(n,(2026,1,1,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=0o644<<16
        z.writestr(i,open(W+n,'rb').read())
print(os.path.getsize(R+'/aero-bay.zip')//1024,'KB')
