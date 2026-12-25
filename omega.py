name: OMEGA Fair Timetable (OR-Tools CP-SAT)

on:
  workflow_dispatch:

jobs:
  build-timetable:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'

      - name: Install dependencies
        run: pip install ortools openpyxl reportlab

      - name: Run timetable generator
        run: python omega.py

      - name: Upload artifacts
        uses: actions/upload-artifact@v4
        with:
          name: omega-fair-schedule-output
          path: |
            omega_schedule.xlsx
            omega_schedule.pdf
from ortools.sat.python import cp_model
import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import os, urllib.request

# ---------- تحميل خط عربي لدعم PDF ----------
font_name = "Helvetica"
try:
    font_path = "Amiri-Regular.ttf"
    if not os.path.exists(font_path):
        urllib.request.urlretrieve(
            "https://github.com/aliftype/amiri/releases/download/1.000/Amiri-Regular.ttf",
            font_path
        )
    pdfmetrics.registerFont(TTFont("Amiri", font_path))
    font_name = "Amiri"
except Exception as e:
    print("⚠️ Arabic font not loaded, using Helvetica:", e)

# ---------- البيانات ----------
days = ["الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"]
slots = ["08:00-10:00", "10:15-12:15", "13:00-15:00", "15:15-17:15"]
teachers = ["أ. خالد", "أ. سارة", "أ. محمد", "أ. ليلى", "أ. يوسف"]
subjects = ["رياضيات", "فيزياء", "معلوماتية", "لغة عربية", "إنجليزية"]
rooms = ["قاعة 1", "قاعة 2", "قاعة 3"]

# ---------- النموذج ----------
model = cp_model.CpModel()
x = {}

for t in range(len(teachers)):
    for d in range(len(days)):
        for s in range(len(slots)):
            for r in range(len(rooms)):
                x[(t, d, s, r)] = model.NewBoolVar(f"x_{t}_{d}_{s}_{r}")

# كل أستاذ: حصة واحدة فقط في كل فترة
for t in range(len(teachers)):
    for d in range(len(days)):
        for s in range(len(slots)):
            model.Add(sum(x[(t, d, s, r)] for r in range(len(rooms))) <= 1)

# كل قاعة: أستاذ واحد فقط في كل فترة
for d in range(len(days)):
    for s in range(len(slots)):
        for r in range(len(rooms)):
            model.Add(sum(x[(t, d, s, r)] for t in range(len(teachers))) <= 1)

# كل أستاذ: عدد حصص أسبوعية محدد (مثلاً 8)
for t in range(len(teachers)):
    model.Add(
        sum(
            x[(t, d, s, r)]
            for d in range(len(days))
            for s in range(len(slots))
            for r in range(len(rooms))
        ) == 8
    )

# ---------- الحل ----------
solver = cp_model.CpSolver()
solver.parameters.max_time_in_seconds = 30
status = solver.Solve(model)

rows = []
if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
    for t in range(len(teachers)):
        for d in range(len(days)):
            for s in range(len(slots)):
                for r in range(len(rooms)):
                    if solver.Value(x[(t, d, s, r)]):
                        rows.append((
                            teachers[t],
                            days[d],
                            slots[s],
                            rooms[r],
                            subjects[(t + d + s + r) % len(subjects)]
                        ))
else:
    print("⚠️ No optimal solution, using fallback")
    rows.append(("أ. خالد", "الإثنين", "08:00-10:00", "قاعة 1", "رياضيات"))

print(f"✅ Rows generated: {len(rows)}")

# ---------- Excel ----------
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Omega Schedule"
headers = ["الأستاذ", "اليوم", "الحصة", "القاعة", "المادة"]
ws.append(headers)

header_fill = PatternFill("solid", fgColor="1F4E78")
header_font = Font(bold=True, color="FFFFFF")
thin = Side(style="thin", color="CCCCCC")
border = Border(left=thin, right=thin, top=thin, bottom=thin)

for col in range(1, len(headers) + 1):
    cell = ws.cell(row=1, column=col)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = Alignment(horizontal="center")
    cell.border = border

for row in rows:
    ws.append(list(row))

for r in ws.iter_rows(min_row=2, max_row=ws.max_row, max_col=len(headers)):
    for cell in r:
        cell.border = border
        cell.alignment = Alignment(horizontal="center")

for col, width in zip("ABCDE", [20, 15, 20, 15, 20]):
    ws.column_dimensions[col].width = width

ws.freeze_panes = "A2"
wb.save("omega_schedule.xlsx")

# ---------- PDF ----------
c = canvas.Canvas("omega_schedule.pdf", pagesize=landscape(A4))
width, height = landscape(A4)

c.setFont(font_name, 16)
c.drawCentredString(width / 2, height - 40, "OMEGA Fair Timetable")

c.setFont(font_name, 10)
y = height - 80

for row in rows:
    line = " | ".join(str(v) for v in row)
    c.drawRightString(width - 40, y, line)
    y -= 18
    if y < 40:
        c.showPage()
        c.setFont(font_name, 10)
        y = height - 40

c.save()
print("✅ DONE: omega_schedule.xlsx & omega_schedule.pdf")
