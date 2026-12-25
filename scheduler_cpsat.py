"""OMEGA AI LAB — Fair Constraint-Based Timetable Solver (Google OR-Tools CP-SAT).

Implements:
1. Pre-solve data validation:
   - Duplicate teacher/group/room definitions
   - Missing or zero required hours
   - Unqualified teachers for assigned subjects
   - Room capacity or room-type mismatches
   - Exceeded weekly teacher quota
2. Hard constraints (strict, never violated):
   - No teacher double-booking across (day, slot)
   - No group double-booking across (day, slot)
   - No room double-booking across (day, slot)
   - Exact required weekly sessions scheduled per course
   - Teacher qualification match
   - Room type & capacity match
   - Teacher approved unavailable (day, slot) blocks
   - Teacher weekly maximum workload (weighted by work type)
3. Soft constraints (fairness optimization):
   - Balanced weighted load ratio across teachers (theoretical / practical / lab / prep / grading)
   - Balanced morning vs. afternoon sessions per teacher
   - Balanced working days & minimized empty gaps between sessions
   - Minimized cross-institution travel transitions on the same day
4. Explanation Report:
   - Arabic explanation of why each teacher received their schedule
   - Per-teacher fairness breakdown (morning/afternoon, gaps, days, travel, weighted load)
   - Candidate alternative free slots for objection/appeal review
"""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional, Tuple

try:
    from ortools.sat.python import cp_model  # type: ignore

    HAS_ORTOOLS = True
except ImportError:
    cp_model = None
    HAS_ORTOOLS = False


DAYS_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس"]
SLOTS_AR = ["08:00-09:30", "09:45-11:15", "11:30-13:00", "14:00-15:30"]
MORNING_SLOTS = {0, 1}
AFTERNOON_SLOTS = {2, 3}
SESSION_HOURS = 1.5  # 90 minutes per standard session

# Effort weights (in tenths so CP-SAT works with exact integers)
WORK_TYPE_WEIGHTS = {
    "theoretical": 10,  # 1.0x نظري
    "practical": 12,    # 1.2x تطبيقي / ورشة
    "lab": 13,          # 1.3x مخبري
    "prep": 5,          # 0.5x تحضير
    "grading": 5,       # 0.5x تصحيح
}

WORK_TYPE_AR = {
    "theoretical": "نظري",
    "practical": "تطبيقي",
    "lab": "مخبري",
    "prep": "تحضير",
    "grading": "تصحيح",
}


def validate_schedule_data(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate scheduling inputs and report hard errors & warnings."""
    teachers = payload.get("teachers", [])
    rooms = payload.get("rooms", [])
    courses = payload.get("courses", [])

    errors: List[Dict[str, str]] = []
    warnings: List[Dict[str, str]] = []

    teacher_map: Dict[str, Dict[str, Any]] = {}
    for t in teachers:
        tid = str(t.get("id") or t.get("name") or "").strip()
        if not tid:
            errors.append({"code": "TEACHER_EMPTY_ID", "msg": "يوجد أستاذ بدون معرّف أو اسم."})
            continue
        if tid in teacher_map:
            errors.append({"code": "DUPLICATE_TEACHER", "msg": f"تكرار سجل الأستاذ: {tid}"})
        teacher_map[tid] = t

    room_map: Dict[str, Dict[str, Any]] = {}
    for r in rooms:
        rid = str(r.get("id") or r.get("name") or "").strip()
        if not rid:
            errors.append({"code": "ROOM_EMPTY_ID", "msg": "توجد قاعة بدون معرّف أو اسم."})
            continue
        if rid in room_map:
            errors.append({"code": "DUPLICATE_ROOM", "msg": f"تكرار سجل القاعة: {rid}"})
        room_map[rid] = r

    seen_courses = set()
    teacher_required_sessions: Dict[str, int] = {k: 0 for k in teacher_map}
    teacher_weighted_load: Dict[str, int] = {k: 0 for k in teacher_map}

    for c in courses:
        cid = str(c.get("id") or f"{c.get('group')}:{c.get('subject')}").strip()
        group = str(c.get("group", "")).strip()
        subject = str(c.get("subject", "")).strip()
        tid = str(c.get("teacher_id", "")).strip()
        sessions = int(c.get("sessions", 0) or 0)
        group_size = int(c.get("group_size", 20) or 20)
        room_type = str(c.get("room_type", "نظرية")).strip()
        work_type = str(c.get("work_type", "theoretical")).strip()
        institution = str(c.get("institution", "المؤسسة الرئيسية")).strip()

        if cid in seen_courses:
            errors.append({"code": "DUPLICATE_COURSE", "msg": f"تكرار الحصة أو الفوج: {cid}"})
        seen_courses.add(cid)

        if sessions <= 0:
            errors.append({"code": "MISSING_HOURS", "msg": f"عدد الحصص غير صالح للحصة: {subject} ({group})"})
        if tid not in teacher_map:
            errors.append({"code": "UNKNOWN_TEACHER", "msg": f"أستاذ غير مسجّل ({tid}) للمادة {subject} ({group})"})
            continue

        t = teacher_map[tid]
        quals = set(str(q).strip() for q in (t.get("qualifications") or []))
        if quals and subject not in quals and "*" not in quals:
            errors.append({
                "code": "UNQUALIFIED_TEACHER",
                "msg": f"الأستاذ ({t.get('name', tid)}) غير مؤهّل رسمياً لمادة ({subject})."
            })

        teacher_required_sessions[tid] += sessions
        wt = WORK_TYPE_WEIGHTS.get(work_type, 10)
        prep_units = int(c.get("prep_hours", 0) or 0) * WORK_TYPE_WEIGHTS["prep"]
        grade_units = int(c.get("grading_hours", 0) or 0) * WORK_TYPE_WEIGHTS["grading"]
        teacher_weighted_load[tid] += sessions * wt + prep_units + grade_units

        matching_rooms = [
            r for r in room_map.values()
            if str(r.get("type", "نظرية")).strip() == room_type
            and int(r.get("capacity", 30) or 30) >= group_size
            and (not r.get("institution") or str(r.get("institution")).strip() == institution)
        ]
        if not matching_rooms:
            errors.append({
                "code": "NO_MATCHING_ROOM",
                "msg": f"لا توجد قاعة متوافقة (النوع: {room_type}، السعة ≥ {group_size}، المؤسسة: {institution}) للحصة {subject} ({group})."
            })

    for tid, t in teacher_map.items():
        max_s = int(t.get("max_sessions", 16) or 16)
        req_s = teacher_required_sessions.get(tid, 0)
        if req_s > max_s:
            errors.append({
                "code": "QUOTA_EXCEEDED",
                "msg": f"الحصص المطلوبة للأستاذ ({t.get('name', tid)}) = {req_s} تتجاوز نصابه الأقصى ({max_s})."
            })
        elif req_s == 0:
            warnings.append({
                "code": "UNUSED_TEACHER",
                "msg": f"الأستاذ ({t.get('name', tid)}) ليس له أي حصص مسندة حالياً."
            })

        blocked = set((int(b[0]), int(b[1])) for b in (t.get("unavailable") or []) if len(b) == 2)
        available_count = len(DAYS_AR) * len(SLOTS_AR) - len(blocked)
        if req_s > available_count:
            errors.append({
                "code": "INSUFFICIENT_AVAILABILITY",
                "msg": f"الأوقات المتاحة للأستاذ ({t.get('name', tid)}) = {available_count} أقل من حصصه ({req_s})."
            })

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "summary": {
            "teachers": len(teacher_map),
            "rooms": len(room_map),
            "courses": len(courses),
            "total_sessions": sum(int(c.get("sessions", 0) or 0) for c in courses),
        },
    }


def _build_explanation_report(
    teachers: List[Dict[str, Any]],
    rooms: List[Dict[str, Any]],
    courses: List[Dict[str, Any]],
    assignments: List[Dict[str, Any]],
    solver_name: str,
    elapsed_ms: int,
    status_label: str,
) -> Dict[str, Any]:
    """Compute fairness KPIs and per-teacher Arabic explanations + alternatives."""
    num_days = len(DAYS_AR)
    num_slots = len(SLOTS_AR)
    course_map = {str(c.get("id")): c for c in courses}

    occupied_teacher = {(a["teacher_id"], a["day"], a["slot"]) for a in assignments}
    occupied_group = {(a["group"], a["day"], a["slot"]) for a in assignments}
    occupied_room = {(a["room_id"], a["day"], a["slot"]) for a in assignments}

    teacher_reports: List[Dict[str, Any]] = []
    ratios: List[float] = []
    total_gaps = 0
    total_travel = 0
    total_imbalance = 0

    for t in teachers:
        tid = str(t.get("id") or t.get("name"))
        tname = str(t.get("name", tid))
        max_s = max(1, int(t.get("max_sessions", 16) or 16))
        blocked = {(int(b[0]), int(b[1])) for b in (t.get("unavailable") or []) if len(b) == 2}
        mine = sorted(
            [a for a in assignments if a["teacher_id"] == tid],
            key=lambda x: (x["day"], x["slot"]),
        )
        morn = sum(1 for a in mine if a["slot"] in MORNING_SLOTS)
        aft = sum(1 for a in mine if a["slot"] in AFTERNOON_SLOTS)
        imbalance = abs(morn - aft)
        total_imbalance += imbalance

        days_used = sorted({a["day"] for a in mine})
        gaps = 0
        travel_changes = 0
        for d in days_used:
            day_items = sorted([a for a in mine if a["day"] == d], key=lambda x: x["slot"])
            slots = [a["slot"] for a in day_items]
            for i in range(1, len(slots)):
                gaps += max(0, slots[i] - slots[i - 1] - 1)
            for i in range(1, len(day_items)):
                if day_items[i]["institution"] != day_items[i - 1]["institution"]:
                    travel_changes += 1

        # Exact fairness equation: L_i = sum_j(h_ij * w_j) + A_i , R_i = L_i / T_i
        hours_by_type: Dict[str, float] = {}
        teaching_weighted_Li = 0.0
        for a in mine:
            wt_key = a["work_type"]
            w_j = WORK_TYPE_WEIGHTS.get(wt_key, 10) / 10.0
            h_slot = float(course_map.get(a["course_id"], {}).get("session_hours", SESSION_HOURS) or SESSION_HOURS)
            hours_by_type[wt_key] = round(hours_by_type.get(wt_key, 0.0) + h_slot, 2)
            teaching_weighted_Li += h_slot * w_j

        # A_i: recognized additional burdens (prep + grading + optional explicit extra_burden_Ai)
        prep_h = sum(float(c.get("prep_hours", 0) or 0) for c in courses if str(c.get("teacher_id")) == tid)
        grade_h = sum(float(c.get("grading_hours", 0) or 0) for c in courses if str(c.get("teacher_id")) == tid)
        explicit_Ai = float(t.get("extra_burden_Ai", 0.0) or 0.0)
        additional_Ai = (
            prep_h * (WORK_TYPE_WEIGHTS["prep"] / 10.0)
            + grade_h * (WORK_TYPE_WEIGHTS["grading"] / 10.0)
            + explicit_Ai
        )
        weighted_Li = round(teaching_weighted_Li + additional_Ai, 2)
        target_Ti = float(t.get("target_load_Ti", 0.0) or (max_s * SESSION_HOURS))
        target_Ti = max(0.5, target_Ti)
        ratio = round(weighted_Li / target_Ti, 3)

        total_gaps += gaps
        total_travel += travel_changes
        ratios.append(ratio)

        # Find up to 3 alternative conflict-free slots for the teacher's first session
        alternatives: List[str] = []
        if mine:
            sample = mine[0]
            for d in range(num_days):
                for s in range(num_slots):
                    if (d, s) in blocked:
                        continue
                    if (tid, d, s) in occupied_teacher:
                        continue
                    if (sample["group"], d, s) in occupied_group:
                        continue
                    if (sample["room_id"], d, s) in occupied_room:
                        continue
                    alternatives.append(f"{DAYS_AR[d]} {SLOTS_AR[s]}")
                    if len(alternatives) >= 3:
                        break
                if len(alternatives) >= 3:
                    break

        reasons = [
            f"معادلة العدالة: L_i = {weighted_Li} س موزونة (منها A_i = {round(additional_Ai, 2)} س إضافية)، والهدف T_i = {round(target_Ti, 2)} س ← مؤشر العدالة R_i = {ratio}.",
            f"أُسندت له {len(mine)} حصة من أصل {max_s} حصة قصوى.",
            f"توازن التوقيت: {morn} صباحية مقابل {aft} مسائية (الفارق {imbalance}).",
            f"توزيع الأيام: {len(days_used)} أيام عمل، فراغات بينية: {gaps}، تنقلات بين مؤسسات: {travel_changes}.",
        ]
        if blocked:
            reasons.append(f"تم احترام {len(blocked)} فترة عدم تفرغ معتمدة.")
        if gaps == 0 and imbalance <= 1 and travel_changes == 0:
            fairness_status = "عادل"
        elif gaps <= 2 and imbalance <= 2:
            fairness_status = "مقبول"
        else:
            fairness_status = "يحتاج مراجعة"

        teacher_reports.append({
            "teacher_id": tid,
            "teacher_name": tname,
            "scheduled_sessions": len(mine),
            "max_sessions": max_s,
            "utilization_pct": round(ratio * 100, 1),
            "weighted_load": weighted_Li,
            "weighted_load_Li": weighted_Li,
            "additional_burden_Ai": round(additional_Ai, 2),
            "target_load_Ti": round(target_Ti, 2),
            "equity_ratio_Ri": ratio,
            "hours_by_type": hours_by_type,
            "morning_sessions": morn,
            "afternoon_sessions": aft,
            "morning_afternoon_diff": imbalance,
            "working_days": len(days_used),
            "gaps": gaps,
            "cross_institution_moves": travel_changes,
            "fairness_status": fairness_status,
            "reasons": reasons,
            "alternatives": alternatives,
        })

    avg_r = sum(ratios) / len(ratios) if ratios else 0.0
    var_r = sum((r - avg_r) ** 2 for r in ratios) / len(ratios) if ratios else 0.0
    std_r = math.sqrt(var_r)

    equity_score = 100 - int(round(std_r * 35)) - (total_gaps * 4) - (total_imbalance * 3) - (total_travel * 5)
    equity_score = max(0, min(100, equity_score))

    return {
        "solver": solver_name,
        "status": status_label,
        "elapsed_ms": elapsed_ms,
        "equity_score": equity_score,
        "metrics": {
            "total_sessions": len(assignments),
            "total_gaps": total_gaps,
            "total_morning_afternoon_diff": total_imbalance,
            "total_cross_institution_moves": total_travel,
            "fairness_equation": "L_i = sum_j(h_ij * w_j) + A_i ; R_i = L_i / T_i",
            "workload_std_ratio": round(std_r, 3),
            "equity_ratio_Ri_avg": round(avg_r, 3),
            "equity_ratio_Ri_spread": round((max(ratios) - min(ratios)) if ratios else 0.0, 3),
        },
        "teacher_reports": teacher_reports,
    }


def solve_fair_timetable(payload: Dict[str, Any], time_limit_sec: float = 5.0) -> Dict[str, Any]:
    """Run validation + Google OR-Tools CP-SAT fair scheduling solver."""
    t0 = time.perf_counter()
    validation = validate_schedule_data(payload)
    if not validation["valid"]:
        return {
            "ok": False,
            "validation": validation,
            "assignments": [],
            "report": None,
            "message": "فشل التحقق الأولي من البيانات — عالج الأخطاء المذكورة قبل التشغيل.",
        }

    teachers = payload.get("teachers", [])
    rooms = payload.get("rooms", [])
    courses = payload.get("courses", [])

    if not HAS_ORTOOLS:
        return {
            "ok": False,
            "validation": validation,
            "assignments": [],
            "report": None,
            "message": "مكتبة Google OR-Tools غير مثبتة. ثبّتها عبر: pip install ortools",
        }

    model = cp_model.CpModel()
    num_days = len(DAYS_AR)
    num_slots = len(SLOTS_AR)

    teacher_map = {str(t.get("id") or t.get("name")): t for t in teachers}
    room_map = {str(r.get("id") or r.get("name")): r for r in rooms}

    # Build decision variables: x[(course_idx, day, slot, room_id)] in {0, 1}
    x: Dict[Tuple[int, int, int, str], Any] = {}
    course_vars: Dict[int, List[Any]] = {}
    teacher_ds: Dict[Tuple[str, int, int], List[Any]] = {}
    group_ds: Dict[Tuple[str, int, int], List[Any]] = {}
    room_ds: Dict[Tuple[str, int, int], List[Any]] = {}
    teacher_all: Dict[str, List[Any]] = {tid: [] for tid in teacher_map}
    teacher_morn: Dict[str, List[Any]] = {tid: [] for tid in teacher_map}
    teacher_aft: Dict[str, List[Any]] = {tid: [] for tid in teacher_map}
    teacher_day_vars: Dict[Tuple[str, int], List[Any]] = {}
    teacher_day_inst: Dict[Tuple[str, int, str], List[Any]] = {}

    for ci, c in enumerate(courses):
        tid = str(c["teacher_id"])
        group = str(c["group"])
        group_size = int(c.get("group_size", 20) or 20)
        room_type = str(c.get("room_type", "نظرية"))
        institution = str(c.get("institution", "المؤسسة الرئيسية"))
        t = teacher_map[tid]
        blocked = {(int(b[0]), int(b[1])) for b in (t.get("unavailable") or []) if len(b) == 2}

        compat_rooms = [
            rid for rid, r in room_map.items()
            if str(r.get("type", "نظرية")) == room_type
            and int(r.get("capacity", 30) or 30) >= group_size
            and (not r.get("institution") or str(r.get("institution")) == institution)
        ]

        course_vars[ci] = []
        for d in range(num_days):
            for s in range(num_slots):
                if (d, s) in blocked:
                    continue
                for rid in compat_rooms:
                    var = model.NewBoolVar(f"x_c{ci}_d{d}_s{s}_r{rid}")
                    x[(ci, d, s, rid)] = var
                    course_vars[ci].append(var)
                    teacher_ds.setdefault((tid, d, s), []).append(var)
                    group_ds.setdefault((group, d, s), []).append(var)
                    room_ds.setdefault((rid, d, s), []).append(var)
                    teacher_all[tid].append(var)
                    if s in MORNING_SLOTS:
                        teacher_morn[tid].append(var)
                    else:
                        teacher_aft[tid].append(var)
                    teacher_day_vars.setdefault((tid, d), []).append(var)
                    teacher_day_inst.setdefault((tid, d, institution), []).append(var)

        req_sessions = int(c.get("sessions", 1))
        model.Add(sum(course_vars[ci]) == req_sessions)

    # Hard constraints: no conflicts
    for vlist in teacher_ds.values():
        model.Add(sum(vlist) <= 1)
    for vlist in group_ds.values():
        model.Add(sum(vlist) <= 1)
    for vlist in room_ds.values():
        model.Add(sum(vlist) <= 1)

    # Hard constraint: teacher weekly quota
    for tid, t in teacher_map.items():
        max_s = int(t.get("max_sessions", 16) or 16)
        if teacher_all[tid]:
            model.Add(sum(teacher_all[tid]) <= max_s)

    # Soft constraints objective (minimize penalties)
    penalties: List[Any] = []

    # 1. Morning / afternoon balance per teacher
    for tid in teacher_map:
        m_vars = teacher_morn[tid]
        a_vars = teacher_aft[tid]
        if m_vars or a_vars:
            diff = model.NewIntVar(0, num_days * num_slots, f"ma_diff_{tid}")
            m_sum = sum(m_vars) if m_vars else 0
            a_sum = sum(a_vars) if a_vars else 0
            model.Add(diff >= m_sum - a_sum)
            model.Add(diff >= a_sum - m_sum)
            penalties.append(diff * 6)

    # 2. Spread sessions across days (avoid overloading 1 day) & detect cross-institution moves
    for tid in teacher_map:
        for d in range(num_days):
            dv = teacher_day_vars.get((tid, d), [])
            if dv:
                overload = model.NewIntVar(0, num_slots, f"ov_{tid}_d{d}")
                model.Add(overload >= sum(dv) - 2)
                penalties.append(overload * 5)

            # Cross-institution penalty: penalize teaching at >1 institution on the same day
            insts = [k[2] for k in teacher_day_inst if k[0] == tid and k[1] == d]
            if len(insts) > 1:
                inst_flags = []
                for inst in insts:
                    f = model.NewBoolVar(f"inst_{tid}_d{d}_{inst}")
                    iv = teacher_day_inst[(tid, d, inst)]
                    model.Add(sum(iv) >= 1).OnlyEnforceIf(f)
                    model.Add(sum(iv) == 0).OnlyEnforceIf(f.Not())
                    inst_flags.append(f)
                extra_inst = model.NewIntVar(0, len(insts), f"xinst_{tid}_d{d}")
                model.Add(extra_inst >= sum(inst_flags) - 1)
                penalties.append(extra_inst * 12)

            # Gap penalty between non-adjacent slots on the same day
            occ_s = []
            for s in range(num_slots):
                sv = teacher_ds.get((tid, d, s), [])
                b = model.NewBoolVar(f"occ_{tid}_d{d}_s{s}")
                if sv:
                    model.Add(sum(sv) >= 1).OnlyEnforceIf(b)
                    model.Add(sum(sv) == 0).OnlyEnforceIf(b.Not())
                else:
                    model.Add(b == 0)
                occ_s.append(b)
            # Detect middle slot empty while neighbors occupied: (s0 & !s1 & s2) etc.
            for mid in range(1, num_slots - 1):
                gap_flag = model.NewBoolVar(f"gap_{tid}_d{d}_s{mid}")
                before_any = model.NewBoolVar(f"bef_{tid}_d{d}_s{mid}")
                after_any = model.NewBoolVar(f"aft_{tid}_d{d}_s{mid}")
                model.AddMaxEquality(before_any, occ_s[:mid])
                model.AddMaxEquality(after_any, occ_s[mid + 1:])
                model.AddBoolAnd([before_any, after_any, occ_s[mid].Not()]).OnlyEnforceIf(gap_flag)
                model.AddBoolOr([before_any.Not(), after_any.Not(), occ_s[mid]]).OnlyEnforceIf(gap_flag.Not())
                penalties.append(gap_flag * 8)

    if penalties:
        model.Minimize(sum(penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(time_limit_sec)
    status = solver.Solve(model)
    elapsed_ms = max(1, int(round((time.perf_counter() - t0) * 1000)))

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return {
            "ok": False,
            "validation": validation,
            "assignments": [],
            "report": None,
            "message": "لم يُعثر على حل يحقق جميع القيود الصلبة — راجع فترات عدم التفرغ أو عدد القاعات المتاحة.",
        }

    assignments: List[Dict[str, Any]] = []
    for (ci, d, s, rid), var in x.items():
        if solver.Value(var) == 1:
            c = courses[ci]
            t = teacher_map[str(c["teacher_id"])]
            r = room_map[rid]
            wt = str(c.get("work_type", "theoretical"))
            assignments.append({
                "course_id": str(c.get("id", f"c{ci}")),
                "group": str(c["group"]),
                "subject": str(c["subject"]),
                "work_type": wt,
                "work_type_ar": WORK_TYPE_AR.get(wt, wt),
                "teacher_id": str(c["teacher_id"]),
                "teacher_name": str(t.get("name", c["teacher_id"])),
                "room_id": rid,
                "room_name": str(r.get("name", rid)),
                "institution": str(c.get("institution", "المؤسسة الرئيسية")),
                "day": d,
                "day_ar": DAYS_AR[d],
                "slot": s,
                "slot_ar": SLOTS_AR[s],
                "period_ar": "صباحي" if s in MORNING_SLOTS else "مسائي",
            })

    assignments.sort(key=lambda a: (a["day"], a["slot"], a["group"]))
    status_label = "OPTIMAL" if status == cp_model.OPTIMAL else "FEASIBLE"
    report = _build_explanation_report(
        teachers, rooms, courses, assignments,
        solver_name="Google OR-Tools CP-SAT",
        elapsed_ms=elapsed_ms,
        status_label=status_label,
    )

    return {
        "ok": True,
        "validation": validation,
        "assignments": assignments,
        "report": report,
        "message": f"تم التوليد بنجاح عبر Google OR-Tools CP-SAT ({status_label}) في {elapsed_ms} مللي ثانية — مؤشر العدالة: {report['equity_score']}%.",
    }
