"""Offline desktop GUI; no external libraries or network calls."""
import json, pathlib, threading, tkinter as tk
from tkinter import filedialog, messagebox, ttk
from .__main__ import analyze, compare, clone
from .advanced import project_model,blueprint
from .titan import audit

class Studio(tk.Tk):
 def __init__(self):
  super().__init__();self.title('AlgoScope Titan Studio 4.0');self.geometry('850x570');self.minsize(560,400)
  self.configure(bg='#101a2c');self.source=tk.StringVar();self.target=tk.StringVar();self.mode=tk.StringVar(value='تحليل شامل')
  panel=ttk.Frame(self,padding=18);panel.pack(fill='both',expand=True)
  ttk.Label(panel,text='AlgoScope TITAN STUDIO',font=('Arial',20,'bold')).pack(anchor='w',pady=8)
  ttk.Label(panel,text='المشروع الأصلي (مجلد أو ZIP)').pack(anchor='w')
  row=ttk.Frame(panel);row.pack(fill='x',pady=4);ttk.Entry(row,textvariable=self.source).pack(side='left',fill='x',expand=True);ttk.Button(row,text='اختيار مجلد',command=self.pick_source).pack(side='left');ttk.Button(row,text='ZIP',command=self.pick_zip).pack(side='left')
  ttk.Label(panel,text='الوجهة (للنسخ أو المقارنة)').pack(anchor='w')
  row2=ttk.Frame(panel);row2.pack(fill='x',pady=4);ttk.Entry(row2,textvariable=self.target).pack(side='left',fill='x',expand=True);ttk.Button(row2,text='اختيار',command=self.pick_target).pack(side='left')
  ttk.Combobox(panel,textvariable=self.mode,values=['تحليل شامل','خريطة العلاقات','تدقيق Titan','مخطط إعادة البناء','نسخ المشروع','مقارنة نسختين'],state='readonly').pack(fill='x',pady=12)
  self.runbtn=ttk.Button(panel,text='تشغيل التحليل',command=self.run);self.runbtn.pack(fill='x')
  self.output=tk.Text(panel,wrap='word',bg='#14223a',fg='#e9f5ff',insertbackground='white');self.output.pack(fill='both',expand=True,pady=12)
  self.output.insert('end','اختر مشروعًا، ثم العملية المطلوبة. جميع العمليات محلية.\n')
 def pick_source(self):
  value=filedialog.askdirectory();self.source.set(value or self.source.get())
 def pick_zip(self):
  value=filedialog.askopenfilename(filetypes=[('ZIP','*.zip')]);self.source.set(value or self.source.get())
 def pick_target(self):
  value=filedialog.askdirectory();self.target.set(value or self.target.get())
 def run(self):
  src=self.source.get().strip();dst=self.target.get().strip();mode=self.mode.get()
  if not src or not pathlib.Path(src).exists():messagebox.showerror('خطأ','اختر مصدرًا موجودًا');return
  if mode in ('نسخ المشروع','مقارنة نسختين') and not dst:messagebox.showerror('خطأ','أدخل وجهة أو مسار مقارنة');return
  self.runbtn.configure(state='disabled');self.output.insert('end','\nبدأت العملية...\n')
  def worker():
   try:
    if mode=='تحليل شامل':result=analyze(src)
    elif mode=='خريطة العلاقات':result=project_model(src)
    elif mode=='تدقيق Titan':result=audit(src)
    elif mode=='مخطط إعادة البناء':result=blueprint(project_model(src))
    elif mode=='نسخ المشروع':result=clone(src,dst)
    else:result=compare(src,dst)
    text=json.dumps(result,ensure_ascii=False,indent=2)
    if len(text)>70000:text=text[:70000]+'\n... تم اختصار العرض'
   except Exception as e:text='خطأ: '+str(e)
   self.after(0,lambda:self.finish(text))
  threading.Thread(target=worker,daemon=True).start()
 def finish(self,text):
  self.output.delete('1.0','end');self.output.insert('end',text);self.runbtn.configure(state='normal')
if __name__=='__main__':Studio().mainloop()
