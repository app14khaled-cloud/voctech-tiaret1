"""OMEGA AI LAB V2.1 — Real Excel (.xlsx) & PDF (.pdf) Exporters.

Produces:
- Excel workbook (.xlsx) via openpyxl with 3 RTL sheets:
  1) الجدول الأسبوعي
  2) تقرير العدالة والتفسير
  3) نتائج التحقق والمقاييس
- PDF A4 report via reportlab (Latin/numeric-safe summary & schedule table so glyphs
  never garble when Arabic reshaping libraries are absent).
"""

from __future__ import annotations

import io
from typing import Any, Dict

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


HEADER_FILL = PatternFill(start_color="1F2937", end_color="1F2937", fill_type="solid")
HEADER_FONT = Font(color="D4AF37", bold=True, size=11)
GOOD_FILL = PatternFill(start_color="D1FAE5", end_color="D1FAE5", fill_type="solid")
WARN_FILL = PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid")
BAD_FILL = PatternFill(start_color="FFE4E6", end_color="FFE4E6", fill_type="solid")


def build_excel_bytes(result: Dict[str, Any]) -> bytes:
    """Generate a real 3-sheet RTL Excel workbook (.xlsx) from solver output."""
    wb = Workbook()

    # Sheet 1: Weekly Schedule
    ws1 = wb.active
    ws1.title = "الجدول الأسبوعي"
    ws1.views.sheetView[0].rightToLeft = True
    headers1 = ["اليوم", "الفترة", "صباحي/مسائي", "الفوج", "المادة", "طبيعة العمل", "الأستاذ", "القاعة", "المؤسسة"]
    ws1.append(headers1)
    for col_idx in range(1, len(headers1) + 1):
        c = ws1.cell(row=1, column=col_idx)
        c.fill = HEADER_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center")

    for a in result.get("assignments", []):
        ws1.append([
            a["day_ar"], a["slot_ar"], a["period_ar"], a["group"],
            a["subject"], a["work_type_ar"], a["teacher_name"], a["room_name"], a["institution"]
        ])

    for col in ws1.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        ws1.column_dimensions[col[0].column_letter].width = min(38, max(12, max_len + 4))

    # Sheet 2: Fairness & Explanation Report
    ws2 = wb.create_sheet("تقرير العدالة والتفسير")
    ws2.views.sheetView[0].rightToLeft = True
    headers2 = [
        "الأستاذ", "الحصص المبرمجة", "النصاب الأقصى", "نسبة الاستغلال %",
        "العبء الموزون", "صباحي", "مسائي", "أيام العمل", "الفراغات",
        "تنقلات بين مؤسسات", "الحالة", "التفسير", "البدائل المقترحة"
    ]
    ws2.append(headers2)
    for col_idx in range(1, len(headers2) + 1):
        c = ws2.cell(row=1, column=col_idx)
        c.fill = HEADER_FILL
        c.font = HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center")

    rep = result.get("report") or {}
    for tr in rep.get("teacher_reports", []):
        row_idx = ws2.max_row + 1
        ws2.append([
            tr["teacher_name"], tr["scheduled_sessions"], tr["max_sessions"], tr["utilization_pct"],
            tr["weighted_load"], tr["morning_sessions"], tr["afternoon_sessions"], tr["working_days"],
            tr["gaps"], tr["cross_institution_moves"], tr["fairness_status"],
            " | ".join(tr.get("reasons", [])),
            " | ".join(tr.get("alternatives", [])) or "—",
        ])
        st_cell = ws2.cell(row=row_idx, column=11)
        if tr["fairness_status"] == "عادل":
            st_cell.fill = GOOD_FILL
        elif tr["fairness_status"] == "مقبول":
            st_cell.fill = WARN_FILL
        else:
            st_cell.fill = BAD_FILL

    for col in ws2.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        ws2.column_dimensions[col[0].column_letter].width = min(50, max(12, max_len + 3))

    # Sheet 3: Metrics & Validation Summary
    ws3 = wb.create_sheet("نتائج التحقق والمقاييس")
    ws3.views.sheetView[0].rightToLeft = True
    ws3.append(["المؤشر", "القيمة"])
    ws3.cell(row=1, column=1).fill = HEADER_FILL
    ws3.cell(row=1, column=1).font = HEADER_FONT
    ws3.cell(row=1, column=2).fill = HEADER_FILL
    ws3.cell(row=1, column=2).font = HEADER_FONT

    metrics = rep.get("metrics") or {}
    rows3 = [
        ("المحرّك", rep.get("solver", "—")),
        ("الحالة", rep.get("status", "—")),
        ("الزمن (مللي ثانية)", rep.get("elapsed_ms", 0)),
        ("مؤشر العدالة %", rep.get("equity_score", 0)),
        ("إجمالي الحصص", metrics.get("total_sessions", 0)),
        ("إجمالي الفراغات", metrics.get("total_gaps", 0)),
        ("فارق الصباحي/المسائي الإجمالي", metrics.get("total_morning_afternoon_diff", 0)),
        ("التنقلات بين المؤسسات", metrics.get("total_cross_institution_moves", 0)),
        ("انحراف عبء العمل", metrics.get("workload_std_ratio", 0)),
    ]
    for k, v in rows3:
        ws3.append([k, v])
    ws3.column_dimensions["A"].width = 34
    ws3.column_dimensions["B"].width = 28

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_pdf_bytes(result: Dict[str, Any]) -> bytes:
    """Generate a real landscape A4 PDF summary report via ReportLab.

    Uses ASCII-safe identifiers for maximum compatibility when Arabic shaping
    libraries (arabic-reshaper / python-bidi) are not installed on the server.
    """
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), rightMargin=28, leftMargin=28, topMargin=28, bottomMargin=28)
    styles = getSampleStyleSheet()
    rep = result.get("report") or {}
    metrics = rep.get("metrics") or {}

    story = [
        Paragraph("OMEGA AI LAB V2.1 - Fair Timetable &amp; Equity Report", styles["Title"]),
        Spacer(1, 8),
        Paragraph(
            f"Solver: {rep.get('solver', 'N/A')} | Status: {rep.get('status', 'N/A')} | "
            f"Time: {rep.get('elapsed_ms', 0)} ms | Equity Score: {rep.get('equity_score', 0)}% | "
            f"Total Sessions: {metrics.get('total_sessions', 0)} | Total Gaps: {metrics.get('total_gaps', 0)} | "
            f"Cross-Institution Moves: {metrics.get('total_cross_institution_moves', 0)}",
            styles["Normal"],
        ),
        Spacer(1, 14),
        Paragraph("1. Teacher Fairness Breakdown (IDs &amp; Metrics)", styles["Heading2"]),
    ]

    t_data = [["Teacher ID", "Sessions/Max", "Util %", "Weighted", "AM/PM", "Days", "Gaps", "Moves", "Diff"]]
    for tr in rep.get("teacher_reports", []):
        t_data.append([
            str(tr["teacher_id"]),
            f"{tr['scheduled_sessions']}/{tr['max_sessions']}",
            str(tr["utilization_pct"]),
            str(tr["weighted_load"]),
            f"{tr['morning_sessions']}/{tr['afternoon_sessions']}",
            str(tr["working_days"]),
            str(tr["gaps"]),
            str(tr["cross_institution_moves"]),
            str(tr["morning_afternoon_diff"]),
        ])
    t_tbl = Table(t_data, repeatRows=1)
    t_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F2937")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#D4AF37")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
    ]))
    story.append(t_tbl)
    story.append(Spacer(1, 14))
    story.append(Paragraph("2. Scheduled Sessions (Day Index 0=Sun..4=Thu)", styles["Heading2"]))

    s_data = [["Day", "Slot", "Period", "Group", "Course ID", "Type", "Teacher ID", "Room ID"]]
    for a in result.get("assignments", []):
        s_data.append([
            f"D{a['day']}",
            str(a["slot_ar"]),
            "AM" if a["slot"] in (0, 1) else "PM",
            str(a["group"]),
            str(a["course_id"]),
            str(a["work_type"]),
            str(a["teacher_id"]),
            str(a["room_id"]),
        ])
    s_tbl = Table(s_data, repeatRows=1)
    s_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F2937")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#D4AF37")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
    ]))
    story.append(s_tbl)
    story.append(Spacer(1, 10))
    story.append(Paragraph(
        "Note: Full Arabic text explanations and reasons are exported inside the companion RTL Excel (.xlsx) workbook.",
        styles["Italic"],
    ))

    doc.build(story)
    return buf.getvalue()
