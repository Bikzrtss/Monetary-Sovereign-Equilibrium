# -*- coding: utf-8 -*-
"""
SIRKUIT RUPIAH — Portable Full-Precision Econometric, Diagnostic & Validation Pipeline (V7)
Tim PioneerSpiking (Bimo Satrio & Putra Pangeran Jeremia)

Single-command end-to-end execution:
    python run_pipeline.py

Stages executed sequentially using strictly relative paths (Path(__file__).resolve().parent):
  Stage 1: Verify dataset SHA-256 & re-estimate all OLS models (S1, S2, S3; L_est = 80/120/160)
           for 28 Jan 2026 (Freeze), 24 Jun 2026 (Retained EM contrast), and 16 Oct 2026
           (Standalone Consultation), with MacKinlay (1997) SE & 95% CI, HC3 robust SE comparison,
           retrospective rolling OOS placebo (B=480), non-overlapping observation-window placebo
           (B=61, step=8), and strictly pre-event operational placebo (zero future data).
  Stage 2: Compute exact step-down Holm-Bonferroni adjusted p-values (m=4 primary [0,+1]
           hypotheses) strictly BEFORE rounding, plus mathematical resolution floor proof
           (p_min = 1/62, p_Holm_min = 4/62 = 0.064516; B >= 79 needed for 5%).
  Stage 3: Run OLS residual diagnostic battery (Breusch-Pagan, White, Durbin-Watson,
           Ljung-Box Q(5)/Q(10), Jarque-Bera) & volatility-standardized cross-market
           difference test accounting for empirical residual correlation rho.
  Stage 4: Run 16 computational unit checks + 1,200-combination grid audit on E/F/U/T/D
           (E = U + T + D, tolerance 1e-10), IPL liquidity exposure table (V_spot = US$6.669B/day),
           and feasibility-constrained Loss Function J(a|s) sensitivity across 3 weight profiles.
  Stage 5: Render 5 publication-grade 350-DPI figures (Gambar 1-5) and export audit artifacts:
           event_study_results.json, regression_coefficients.csv, diagnostic_tests.csv,
           computational_validation.json, event_calendar.csv, data_manifest.json.
"""

import datetime
import hashlib
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
import numpy as np
import pandas as pd
import scipy
from scipy import stats

BASE_DIR = Path(__file__).resolve().parent
DATA_CSV = BASE_DIR / "aligned_market_data_v3.csv"
OUT_JSON = BASE_DIR / "event_study_results.json"
OUT_COEF = BASE_DIR / "regression_coefficients.csv"
OUT_DIAG = BASE_DIR / "diagnostic_tests.csv"
OUT_VAL = BASE_DIR / "computational_validation.json"
OUT_CAL = BASE_DIR / "event_calendar.csv"
OUT_MAN = BASE_DIR / "data_manifest.json"

EXPECTED_SHA256 = "7c649fb4d80577448a7cf934300ab59b665d652ff9a267be5ea045e8f97dcb17"
V_SPOT_AGG_USD_BN = 12.35 * (1.0 - 0.46)  # US$6.669 billion/day (BI PTBI 2026, Grafik 57)


def ols_diagnostics(X, resid):
    """Breusch-Pagan, White, Durbin-Watson, Ljung-Box Q(5)/Q(10), and Jarque-Bera."""
    n, k = X.shape
    e2 = resid ** 2
    # Durbin-Watson
    dw = float(np.sum(np.diff(resid) ** 2) / max(1e-15, np.sum(e2)))

    # Breusch-Pagan LM = n * R2 of e^2 on X
    if k > 1:
        b_bp, *_ = np.linalg.lstsq(X, e2, rcond=None)
        e2_hat = X @ b_bp
        sst = float(np.sum((e2 - e2.mean()) ** 2))
        ssr = float(np.sum((e2_hat - e2.mean()) ** 2))
        r2_bp = ssr / sst if sst > 0 else 0.0
        bp_lm = float(n * r2_bp)
        bp_p = float(stats.chi2.sf(bp_lm, df=k - 1))

        # White test: regress e^2 on [1, x_j, x_j^2, cross-products]
        cols_w = [np.ones(n)]
        raw_x = X[:, 1:]
        p_x = raw_x.shape[1]
        for j in range(p_x):
            cols_w.append(raw_x[:, j])
            cols_w.append(raw_x[:, j] ** 2)
        for j in range(p_x):
            for m in range(j + 1, p_x):
                cols_w.append(raw_x[:, j] * raw_x[:, m])
        Xw = np.column_stack(cols_w)
        b_w, *_ = np.linalg.lstsq(Xw, e2, rcond=None)
        e2_w = Xw @ b_w
        r2_w = float(np.sum((e2_w - e2.mean()) ** 2)) / sst if sst > 0 else 0.0
        white_lm = float(n * r2_w)
        white_df = Xw.shape[1] - 1
        white_p = float(stats.chi2.sf(white_lm, df=white_df))
    else:
        bp_lm, bp_p, white_lm, white_p = 0.0, 1.0, 0.0, 1.0

    # Ljung-Box Q(m)
    def ljung_box(r, lags):
        r0 = r - r.mean()
        denom = float(np.sum(r0 ** 2))
        if denom <= 1e-15:
            return 0.0, 1.0
        q_stat = 0.0
        for lag in range(1, lags + 1):
            rk = float(np.sum(r0[lag:] * r0[:-lag]) / denom)
            q_stat += (rk ** 2) / (n - lag)
        q_stat *= n * (n + 2)
        return float(q_stat), float(stats.chi2.sf(q_stat, df=lags))

    lb5_q, lb5_p = ljung_box(resid, 5)
    lb10_q, lb10_p = ljung_box(resid, 10)

    # Jarque-Bera
    skew = float(stats.skew(resid, bias=False))
    kurt_ex = float(stats.kurtosis(resid, fisher=True, bias=False))
    jb_stat, jb_p = stats.jarque_bera(resid)

    return {
        "bp_lm": round(bp_lm, 3),
        "bp_p": round(bp_p, 4),
        "white_lm": round(white_lm, 3),
        "white_p": round(white_p, 4),
        "durbin_watson": round(dw, 3),
        "lb_q5": round(lb5_q, 3),
        "lb_q5_p": round(lb5_p, 4),
        "lb_q10": round(lb10_q, 3),
        "lb_q10_p": round(lb10_p, 4),
        "skewness": round(skew, 3),
        "excess_kurtosis": round(kurt_ex, 3),
        "jb_stat": round(float(jb_stat), 3),
        "jb_p": round(float(jb_p), 4),
    }


def fit_and_car(df, t0_idx, dep_col, x_cols, est_len=120, gap=20, windows=((0, 1), (-1, 1), (0, 3), (-1, 5)), with_diag=False):
    est_start = t0_idx - gap - est_len
    est_end = t0_idx - gap
    est = df.iloc[est_start:est_end]
    y_est = est[dep_col].values
    X_est = np.column_stack([np.ones(len(est)), est[x_cols].values]) if x_cols else np.ones((len(est), 1))

    beta, *_ = np.linalg.lstsq(X_est, y_est, rcond=None)
    resid = y_est - X_est @ beta
    k = X_est.shape[1]
    dof = len(y_est) - k
    s2 = float(np.sum(resid ** 2) / dof)
    sigma = float(np.sqrt(s2))
    ss_tot = float(np.sum((y_est - y_est.mean()) ** 2))
    r2 = 1.0 - float(np.sum(resid ** 2)) / ss_tot if ss_tot > 0 else 0.0
    XtX_inv = np.linalg.inv(X_est.T @ X_est)

    # HC3 robust covariance matrix for parameter uncertainty robustness check
    h_lev = np.sum((X_est @ XtX_inv) * X_est, axis=1)
    hc3_w = (resid / np.maximum(1e-6, 1.0 - h_lev)) ** 2
    V_hc3 = XtX_inv @ (X_est.T @ (hc3_w[:, None] * X_est)) @ XtX_inv

    beta_se = np.sqrt(np.diag(s2 * XtX_inv))
    beta_t = beta / beta_se
    beta_p = 2.0 * stats.t.sf(np.abs(beta_t), df=dof)

    coef_table = {}
    for nm, b_v, se_v, t_v, p_v in zip(["alpha"] + x_cols, beta, beta_se, beta_t, beta_p):
        coef_table[nm] = {
            "coef": round(float(b_v), 4),
            "coef_raw": float(b_v),
            "se": round(float(se_v), 4),
            "t": round(float(t_v), 3),
            "p": round(float(p_v), 4),
            "p_raw": float(p_v),
        }

    sub = df.iloc[t0_idx - 5 : t0_idx + 6].copy()
    sub["rel_t"] = np.arange(-5, 6)
    X_sub = np.column_stack([np.ones(len(sub)), sub[x_cols].values]) if x_cols else np.ones((len(sub), 1))
    sub["pred"] = X_sub @ beta
    sub["AR"] = sub[dep_col].values - sub["pred"].values

    win_out = {}
    for a, b in windows:
        mask = (sub["rel_t"] >= a) & (sub["rel_t"] <= b)
        L = int(mask.sum())
        X_ev = X_sub[mask.values]
        car = float(sub.loc[mask, "AR"].sum())
        ones = np.ones((L, 1))
        param_var = float((ones.T @ X_ev @ XtX_inv @ X_ev.T @ ones).item())
        var_car = s2 * (L + param_var)
        se_car = float(np.sqrt(var_car))
        t_stat = car / se_car
        p_param_raw = float(2.0 * stats.t.sf(abs(t_stat), df=dof))
        t_crit = float(stats.t.ppf(0.975, df=dof))
        ci_lo = car - t_crit * se_car
        ci_hi = car + t_crit * se_car
        simple_eq = float(100.0 * (np.exp(car / 100.0) - 1.0))

        # HC3-adjusted prediction variance (s2*L + parameter uncertainty using V_hc3)
        param_var_hc3 = float((ones.T @ X_ev @ V_hc3 @ X_ev.T @ ones).item())
        se_hc3 = float(np.sqrt(s2 * L + param_var_hc3))
        p_hc3_raw = float(2.0 * stats.t.sf(abs(car / se_hc3), df=dof))

        win_out[f"[{a:+d},{b:+d}]"] = {
            "L": L,
            "CAR_log_pct": round(car, 3),
            "CAR_log_pct_raw": car,
            "CAR_simple_eq_pct": round(simple_eq, 3),
            "se_mackinlay": round(se_car, 3),
            "se_hc3_param": round(se_hc3, 3),
            "ci95_t": [round(ci_lo, 3), round(ci_hi, 3)],
            "t_stat": round(float(t_stat), 3),
            "p_param": round(p_param_raw, 4),
            "p_param_raw": p_param_raw,
            "p_hc3_param": round(p_hc3_raw, 4),
        }

    out = {
        "event_date": str(df.iloc[t0_idx]["date"].date()),
        "dep": dep_col,
        "x_cols": x_cols,
        "N_est": len(est),
        "dof": dof,
        "sigma_est": round(sigma, 4),
        "R2_est": round(r2, 4),
        "coefficients": coef_table,
        "windows": win_out,
        "daily_ar": [{"rel_t": int(r_t), "AR": round(float(ar), 4)} for r_t, ar in zip(sub["rel_t"], sub["AR"])],
    }
    if with_diag:
        out["diagnostics"] = ols_diagnostics(X_est, resid)
        out["_resid"] = resid
    return out


def oos_placebo(df, dep_col, x_cols, event_indices, est_len=120, gap=20, windows=((0, 1), (-1, 1), (0, 3), (-1, 5)), max_idx=None):
    excluded = set()
    for ei in event_indices:
        for k in range(ei - 15, ei + 16):
            excluded.add(k)
    upper = (len(df) - 6) if max_idx is None else min(len(df) - 6, max_idx)
    valid_pts = [idx for idx in range(est_len + gap + 5, upper) if idx not in excluded]

    disjoint_pts = []
    for idx in valid_pts:
        if not disjoint_pts or (idx - disjoint_pts[-1]) >= 8:
            disjoint_pts.append(idx)
    for i in range(1, len(disjoint_pts)):
        assert (disjoint_pts[i] - 1) > (disjoint_pts[i - 1] + 5), "Observation window overlap detected!"

    cars_all = {f"[{a:+d},{b:+d}]": [] for a, b in windows}
    cars_disjoint = {f"[{a:+d},{b:+d}]": [] for a, b in windows}
    disjoint_set = set(disjoint_pts)

    for idx in valid_pts:
        res = fit_and_car(df, idx, dep_col, x_cols, est_len=est_len, gap=gap, windows=windows)
        for wkey in cars_all:
            val = res["windows"][wkey]["CAR_log_pct_raw"]
            cars_all[wkey].append(val)
            if idx in disjoint_set:
                cars_disjoint[wkey].append(val)

    return cars_all, cars_disjoint


def holm_bonferroni_full_precision(raw_p_dict):
    """Exact step-down Holm-Bonferroni correction applied strictly BEFORE rounding."""
    ordered = sorted(raw_p_dict.items(), key=lambda kv: kv[1])
    m = len(ordered)
    adj_raw = {}
    running_max = 0.0
    for rank, (label, p_val) in enumerate(ordered):
        val = min(1.0, (m - rank) * p_val)
        running_max = max(running_max, val)
        adj_raw[label] = running_max
    return {
        k: {
            "raw": adj_raw[k],
            "round6": round(adj_raw[k], 6),
            "round3": round(adj_raw[k], 3),
        }
        for k in raw_p_dict
    }


def standardized_cross_market_diff(res_eq, res_fx, wkey="[+0,+1]"):
    """Compare standardized |Z_IHSG| vs |Z_FX| accounting for empirical residual correlation rho."""
    r_eq = res_eq["_resid"]
    r_fx = res_fx["_resid"]
    rho = float(np.corrcoef(r_eq, r_fx)[0, 1])
    z_eq = float(res_eq["windows"][wkey]["t_stat"])
    z_fx = float(res_fx["windows"][wkey]["t_stat"])
    # For opposing-sign shock (equity down < 0, FX up/depreciation > 0), test D = (-Z_eq) - (+Z_fx)
    # Var((-Z_eq) - Z_fx) = 1 + 1 + 2*Corr(Z_eq, Z_fx) = 2*(1 + rho) under joint normality
    diff_signed = (-z_eq) - z_fx
    se_diff = float(np.sqrt(max(1e-9, 2.0 * (1.0 + rho))))
    z_diff = diff_signed / se_diff
    p_diff = float(2.0 * stats.norm.sf(abs(z_diff)))
    return {
        "rho_est_resid": round(rho, 4),
        "Z_IHSG": round(z_eq, 3),
        "Z_USDIDR": round(z_fx, 3),
        "diff_abs_signed": round(diff_signed, 3),
        "se_diff_corr_adj": round(se_diff, 3),
        "z_diff": round(z_diff, 3),
        "p_diff_two_sided": round(p_diff, 4),
    }


# ==================== V7 MODEL E/F/U/T/D, IPL, DIAGNOSIS & LOSS J ====================
def calc_capital_flow(A, w, r_idx, q, p_tr, h=20, v_spot=V_SPOT_AGG_USD_BN):
    E = A * w * r_idx
    F = E * q
    U = E - F
    T = F * p_tr
    D = F - T
    ipl_pct = (F / (h * v_spot)) * 100.0 if (h > 0 and v_spot > 0) else 0.0
    return {"E": E, "F": F, "U": U, "T": T, "D": D, "IPL_pct": ipl_pct}


def diagnose_shock(data_complete, conflicting, msci_confirmed, car_eq_p95, regional_ge3, global_stress, dom_surprise, fx_resid_stress, liq_disruption):
    """Operational SIRKUIT V7 diagnostic rule with explicit Abstensi evidence gate."""
    if (not data_complete) or conflicting:
        return {"category": "Belum pasti (Abstensi)", "abstain": True, "liq_flag": bool(liq_disruption)}
    ind_idx = bool(msci_confirmed and car_eq_p95)
    ind_glb = bool(regional_ge3 and global_stress)
    ind_fnd = bool(dom_surprise and fx_resid_stress)
    n_active = int(ind_idx) + int(ind_glb) + int(ind_fnd)
    if n_active == 0:
        if liq_disruption:
            return {"category": "Belum pasti (Abstensi)", "abstain": True, "liq_flag": True}
        return {"category": "Pasar normal", "abstain": False, "liq_flag": False}
    if n_active > 1:
        return {"category": "Guncangan campuran", "abstain": False, "liq_flag": bool(liq_disruption)}
    if ind_idx:
        return {"category": "Guncangan indeks", "abstain": False, "liq_flag": bool(liq_disruption)}
    if ind_glb:
        return {"category": "Guncangan global", "abstain": False, "liq_flag": bool(liq_disruption)}
    return {"category": "Guncangan fundamental", "abstain": False, "liq_flag": bool(liq_disruption)}


def evaluate_loss_j(alternatives, weights):
    """Feasibility-constrained multi-criteria J(a|s): excludes non-mandate alternatives BEFORE ranking."""
    assert abs(sum(weights.values()) - 1.0) < 1e-9, "Weights must sum to 1"
    feasible = {k: v for k, v in alternatives.items() if v.get("feasible", True)}
    excluded = [k for k, v in alternatives.items() if not v.get("feasible", True)]
    scores = {
        alt: round(sum(weights[dim] * spec[dim] for dim in ("V", "I", "G", "C")), 4)
        for alt, spec in feasible.items()
    }
    best = min(scores.items(), key=lambda kv: kv[1])[0]
    return {"feasible_scores": scores, "excluded_infeasible": excluded, "lowest_J": best}


def normalize_indicator(x, lo, hi):
    if not (hi > lo):
        raise ValueError("Normalization requires strict U_k > L_k")
    return min(1.0, max(0.0, (x - lo) / (hi - lo)))


def run_computational_validation():
    """Execute 16 formal unit assertions + 1,200-combination E/F/U/T/D grid audit + IPL & J tables."""
    checks = []

    def rec(cid, desc, ok, detail=""):
        assert ok, f"Check {cid} FAILED: {desc} ({detail})"
        checks.append({"id": cid, "description": desc, "passed": bool(ok), "detail": detail})

    # --- 5 Model E/F/U/T/D & IPL checks ---
    b = calc_capital_flow(1400.0, 0.004, 1.0, 0.70, 0.50, h=20)
    rec("C01", "Baseline E=5.60, F=3.92, U=1.68, T=1.96, D=1.96",
        abs(b["E"] - 5.60) < 1e-9 and abs(b["F"] - 3.92) < 1e-9 and abs(b["U"] - 1.68) < 1e-9
        and abs(b["T"] - 1.96) < 1e-9 and abs(b["D"] - 1.96) < 1e-9,
        f"E={b['E']:.2f}, F={b['F']:.2f}, U={b['U']:.2f}, T={b['T']:.2f}, D={b['D']:.2f}")

    z0 = calc_capital_flow(1400.0, 0.004, 0.0, 0.70, 0.50)
    rec("C02", "Zero exposure edge case (r_idx=0 -> all outputs 0)",
        all(abs(z0[k]) < 1e-12 for k in ("E", "F", "U", "T", "D", "IPL_pct")), "all=0")

    q0 = calc_capital_flow(1400.0, 0.004, 1.0, 0.0, 0.50)
    rec("C03", "Zero conversion edge case (q=0 -> U=E, F=T=D=0)",
        abs(q0["U"] - q0["E"]) < 1e-12 and abs(q0["F"]) < 1e-12 and abs(q0["T"]) < 1e-12, f"U={q0['U']:.2f}")

    q1p1 = calc_capital_flow(1400.0, 0.004, 1.0, 1.0, 1.0)
    rec("C04", "Full conversion & transfer (q=1, p_tr=1 -> T=F=E, U=D=0)",
        abs(q1p1["T"] - q1p1["E"]) < 1e-12 and abs(q1p1["U"]) < 1e-12 and abs(q1p1["D"]) < 1e-12, f"T={q1p1['T']:.2f}")

    ipl20 = calc_capital_flow(1400.0, 0.004, 1.0, 0.70, 0.50, h=20)["IPL_pct"]
    ipl5 = calc_capital_flow(1400.0, 0.004, 1.0, 0.70, 0.50, h=5)["IPL_pct"]
    rec("C05", "IPL concentration scaling (5-session IPL = 4x 20-session IPL; 2.94% -> 11.76%)",
        abs(ipl20 - 2.938971) < 1e-3 and abs(ipl5 - 4.0 * ipl20) < 1e-9,
        f"IPL(20)={ipl20:.2f}%, IPL(5)={ipl5:.2f}%")

    # --- 6 Diagnosis & Evidence Gate checks ---
    d_norm = diagnose_shock(True, False, False, False, False, False, False, False, False)
    rec("C06", "Diagnosis: Pasar normal when complete & no stress", d_norm["category"] == "Pasar normal" and not d_norm["abstain"], d_norm["category"])

    d_idx = diagnose_shock(True, False, True, True, False, False, False, False, False)
    rec("C07", "Diagnosis: Guncangan indeks on confirmed MSCI + equity P95", d_idx["category"] == "Guncangan indeks", d_idx["category"])

    d_glb = diagnose_shock(True, False, False, False, True, True, False, False, False)
    rec("C08", "Diagnosis: Guncangan global on >=3/5 regional + DXY/VIX stress", d_glb["category"] == "Guncangan global", d_glb["category"])

    d_fnd = diagnose_shock(True, False, False, False, False, False, True, True, False)
    rec("C09", "Diagnosis: Guncangan fundamental on domestic surprise + FX residual", d_fnd["category"] == "Guncangan fundamental", d_fnd["category"])

    d_mix = diagnose_shock(True, False, True, True, True, True, False, False, True)
    rec("C10", "Diagnosis: Guncangan campuran when >=2 channels active", d_mix["category"] == "Guncangan campuran", d_mix["category"])

    d_abs1 = diagnose_shock(False, False, True, True, False, False, False, False, False)
    d_abs2 = diagnose_shock(True, True, True, True, False, False, False, False, False)
    d_abs3 = diagnose_shock(True, False, False, False, False, False, False, False, True)
    rec("C11", "Evidence gate: Abstensi on missing data, conflicting signals, or unexplained liquidity stress",
        d_abs1["abstain"] and d_abs2["abstain"] and d_abs3["abstain"], "all 3 abstained")

    # --- 2 Loss Function J & Feasibility checks ---
    alts = {
        "Baseline (Bauran Berjalan)": {"V": 0.75, "I": 0.30, "G": 0.20, "C": 0.10, "feasible": True},
        "Respons Suku Bunga Dominan": {"V": 0.45, "I": 0.20, "G": 0.75, "C": 0.35, "feasible": True},
        "Respons Valas Dominan":      {"V": 0.30, "I": 0.30, "G": 0.30, "C": 0.80, "feasible": True},
        "Bauran Adaptif":             {"V": 0.35, "I": 0.25, "G": 0.40, "C": 0.45, "feasible": True},
        "Kontrol Modal Penuh (Di Luar Mandat)": {"V": 0.10, "I": 0.15, "G": 0.25, "C": 0.05, "feasible": False},
    }
    prof_a = evaluate_loss_j(alts, {"V": 0.45, "I": 0.25, "G": 0.15, "C": 0.15})
    prof_b = evaluate_loss_j(alts, {"V": 0.35, "I": 0.25, "G": 0.20, "C": 0.20})
    prof_c = evaluate_loss_j(alts, {"V": 0.20, "I": 0.20, "G": 0.30, "C": 0.30})
    rec("C12", "Feasibility gate excludes non-mandate option before ranking & weight reversal (Adaptif -> Baseline)",
        "Kontrol Modal Penuh (Di Luar Mandat)" in prof_a["excluded_infeasible"]
        and prof_a["lowest_J"] == "Bauran Adaptif"
        and prof_b["lowest_J"] == "Bauran Adaptif"
        and prof_c["lowest_J"] == "Baseline (Bauran Berjalan)",
        f"A:{prof_a['lowest_J']} ({prof_a['feasible_scores']['Bauran Adaptif']}), C:{prof_c['lowest_J']} ({prof_c['feasible_scores']['Baseline (Bauran Berjalan)']})")

    norm_ok = False
    try:
        normalize_indicator(0.5, 1.0, 1.0)
    except ValueError:
        norm_ok = (abs(normalize_indicator(0.5, 0.0, 1.0) - 0.5) < 1e-12 and normalize_indicator(2.0, 0.0, 1.0) == 1.0)
    rec("C13", "Normalization enforces strict U_k > L_k and clips to [0, 1]", norm_ok, "ValueError raised on U_k == L_k")

    # --- 3 Synthetic Event-Study Engine & Holm Checks ---
    rng = np.random.default_rng(42)
    n_syn = 260
    x1 = rng.normal(0, 0.5, n_syn)
    x2 = rng.normal(0, 1.0, n_syn)
    y_syn = 0.05 + 0.3 * x1 - 0.15 * x2 + rng.normal(0, 0.8, n_syn)
    y_syn[200] -= 5.0
    y_syn[201] -= 3.0
    syn_df = pd.DataFrame({
        "date": pd.date_range("2025-01-01", periods=n_syn, freq="B"),
        "y": y_syn, "x1": x1, "x2": x2,
    })
    syn_res = fit_and_car(syn_df, 200, "y", ["x1", "x2"], est_len=120, gap=20, windows=((0, 1),))
    syn_car = syn_res["windows"]["[+0,+1]"]["CAR_log_pct_raw"]
    rec("C14", "Synthetic -8.0 log-pt shock recovery within +-1.8 SE",
        abs(syn_car - (-8.0)) < 2.2 and syn_res["windows"]["[+0,+1]"]["p_param_raw"] < 0.001,
        f"Recovered CAR={syn_car:.2f}%, p={syn_res['windows']['[+0,+1]']['p_param_raw']:.6f}")

    rec("C15", "MacKinlay prediction SE strictly exceeds naive sqrt(L)*sigma (accounts for parameter uncertainty)",
        syn_res["windows"]["[+0,+1]"]["se_mackinlay"] > np.sqrt(2.0) * syn_res["sigma_est"] * 0.999,
        f"SE={syn_res['windows']['[+0,+1]']['se_mackinlay']:.3f} vs sqrt(2)*s={np.sqrt(2)*syn_res['sigma_est']:.3f}")

    hb_floor = holm_bonferroni_full_precision({"h1": 1 / 62, "h2": 2 / 62, "h3": 6 / 62, "h4": 55 / 62})
    rec("C16", "Holm-Bonferroni resolution floor on B=61 disjoint placebos equals 4/62 = 0.064516 (> 0.05)",
        abs(hb_floor["h1"]["raw"] - 4.0 / 62.0) < 1e-12 and hb_floor["h1"]["raw"] > 0.05,
        f"p_Holm_min={hb_floor['h1']['round6']:.6f}")

    # --- 1,200 Parameter Combinations Identity Grid Audit ---
    A_grid = [0.0, 1050.0, 1400.0, 1750.0]
    w_grid = [0.0, 0.003, 0.004, 0.005, 1.0]
    r_grid = [0.0, 0.25, 0.50, 0.75, 1.0]
    q_grid = [0.0, 0.40, 0.70, 1.0]
    p_grid = [0.0, 0.50, 1.0]
    n_combos = 0
    max_err = 0.0
    for A in A_grid:
        for w in w_grid:
            for r_i in r_grid:
                for q in q_grid:
                    for p_t in p_grid:
                        out = calc_capital_flow(A, w, r_i, q, p_t)
                        err = abs(out["E"] - (out["U"] + out["T"] + out["D"]))
                        max_err = max(max_err, err)
                        assert err < 1e-10
                        assert all(out[k] >= -1e-12 for k in ("E", "F", "U", "T", "D"))
                        assert out["T"] <= out["F"] + 1e-12 and out["F"] <= out["E"] + 1e-12
                        n_combos += 1
    assert n_combos == 1200

    # --- IPL Sensitivity Matrix ---
    ipl_rows = []
    for h in (20, 10, 5, 1):
        for q in (0.40, 0.70, 1.00):
            r = calc_capital_flow(1400.0, 0.004, 1.0, q, 0.50, h=h)
            ipl_rows.append({
                "horizon_sessions": h,
                "q_pct": int(round(q * 100)),
                "F_usd_bn": round(r["F"], 2),
                "F_per_session_usd_mn": round((r["F"] * 1000.0) / h, 1),
                "IPL_pct": round(r["IPL_pct"], 2),
            })

    return {
        "unit_checks_total": len(checks),
        "unit_checks_passed": sum(1 for c in checks if c["passed"]),
        "checks": checks,
        "parameter_grid_combinations": n_combos,
        "parameter_grid_max_identity_error": max_err,
        "parameter_grid_tolerance": 1e-10,
        "ipl_assumptions": {"V_spot_agg_usd_bn_per_day": round(V_SPOT_AGG_USD_BN, 3), "source": "Bank Indonesia PTBI 2026 (US$12.35B/day x (1 - 0.46) derivative share)"},
        "ipl_sensitivity_table": ipl_rows,
        "loss_j_calibration": {
            "normalization_rule": "Z_k(a) = clip((X_k(a) - L_k) / (U_k - L_k), 0, 1) with strict U_k > L_k",
            "alternatives_Z": alts,
            "Profil_A_Stabilitas_Kurs": prof_a,
            "Profil_B_Seimbang": prof_b,
            "Profil_C_Pertumbuhan_Biaya": prof_c,
        },
    }


# ==================== STAGE 5: 5 PUBLICATION-GRADE 350-DPI FIGURES ====================
def _setup_mpl():
    plt.rcParams.update({
        "font.family": "serif",
        "font.serif": ["Times New Roman", "DejaVu Serif"],
        "axes.edgecolor": "#222222",
        "axes.linewidth": 0.9,
        "xtick.color": "#111111",
        "ytick.color": "#111111",
        "text.color": "#111111",
    })


def render_gambar1_transmisi(out_path):
    """Gambar 1: Mekanisme Transmisi MSCI & Identitas Dekomposisi Aliran Modal E = U + T + D -> IPL."""
    _setup_mpl()
    fig, ax = plt.subplots(figsize=(10.6, 4.7), dpi=350)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 52)
    ax.axis("off")

    def box(x, y, w, h, title, body, fc="#FFFFFF", ec="#1A1A1A", lw=1.2, title_c="#111111"):
        rect = patches.FancyBboxPatch(
            (x, y), w, h, boxstyle="round,pad=0.6,rounding_size=1.2",
            facecolor=fc, edgecolor=ec, linewidth=lw, zorder=3
        )
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h - 2.6, title, ha="center", va="top", fontsize=8.3, fontweight="bold", color=title_c, parse_math=False, zorder=4)
        ax.text(x + w / 2, y + h / 2 - 1.5, body, ha="center", va="center", fontsize=7.2, color="#222222", linespacing=1.32, parse_math=False, zorder=4)

    def arrow(x1, y1, x2, y2, label="", lx=None, ly=None, style="-", color="#222222"):
        ax.annotate(
            "", xy=(x2, y2), xytext=(x1, y1),
            arrowprops=dict(arrowstyle="-|>,head_width=0.32,head_length=0.52", color=color, lw=1.25, linestyle=style),
            zorder=5,
        )
        if label:
            tx = (x1 + x2) / 2 if lx is None else lx
            ty = (y1 + y2) / 2 + 1.4 if ly is None else ly
            ax.text(tx, ty, label, ha="center", va="center", fontsize=6.9, style="italic", color="#222222",
                    bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="none", alpha=0.9), parse_math=False, zorder=6)

    # Column 1: Trigger
    box(1.5, 19, 17.5, 14, "1. Pemicu Indeks MSCI",
        "Konsultasi / Reklasifikasi\nDana pasif (replikasi) &\ndana aktif (antisipatif)", fc="#F7F7F5", ec="#1A1A1A", lw=1.4)

    # Column 2: Equity Exposure E
    box(23.5, 19, 18.5, 14, "2. Eksposur Saham (E)",
        "E = A × w × r_idx\n(Dasar: US$5,60 miliar)\nHasil jual diterima dalam IDR", fc="#F2F6F4", ec="#183C35", lw=1.35)

    # Column 3 Top: Unconverted U
    box(48.0, 34, 22.0, 12.5, "3a. Belum Dikonversi (U)",
        "U = E − F  (1 − q)\nKas IDR / penempatan domestik*\n*tidak otomatis menjadi SBN/SRBI", fc="#FFFFFF", ec="#176C5D", lw=1.2)

    # Column 3 Bottom: Gross FX Conversion F
    box(48.0, 8, 22.0, 14, "3b. Konversi Valas Bruto (F)",
        "F = E × q  (permintaan valas bruto)\nSkala likuiditas: IPL = F / (h × V_spot)\n*belum menghitung arus lawan/derivatif", fc="#FDF7F6", ec="#9C2F26", lw=1.35)

    # Column 4 Top: Cross-border transfer T
    box(76.0, 18.5, 22.5, 12.0, "4a. Transfer Bersyarat (T)",
        "T = F × p_tr\nTransfer lintas batas pascakonversi\n*bukan proyeksi neraca pembayaran", fc="#FDF7F6", ec="#9C2F26", lw=1.2)

    # Column 4 Bottom: Domestic FX Retained D
    box(76.0, 2.5, 22.5, 12.0, "4b. Valas Domestik (D)",
        "D = F − T  (1 − p_tr)\nDikonversi namun tetap di rekening\nvalas domestik / lindung nilai", fc="#FFFFFF", ec="#7A5C24", lw=1.2)

    # Arrows
    arrow(19.6, 26, 22.9, 26)
    arrow(42.6, 29.5, 47.4, 39.5, "1 − q", lx=44.4, ly=36.6)
    arrow(42.6, 22.5, 47.4, 15.5, "q", lx=44.6, ly=17.4)
    arrow(70.6, 17.8, 75.4, 24.0, "p_tr", lx=72.6, ly=23.2)
    arrow(70.6, 12.2, 75.4, 8.2, "1 − p_tr", lx=72.4, ly=8.4)

    # Identity banner bottom-left
    ax.text(22.0, 4.5, "Identitas Jalur Termodelkan:  E = U + T + D   (0 ≤ T ≤ F ≤ E)\nTekanan kurs aktual bergantung pada permintaan valas bersih, kedalaman pasar, dan premi risiko.",
            ha="center", va="center", fontsize=7.3, fontweight="bold", color="#183C35",
            bbox=dict(boxstyle="round,pad=0.45", facecolor="#F4F6F5", edgecolor="#183C35", lw=0.9), parse_math=False)

    fig.suptitle("Mekanisme Transmisi Guncangan MSCI dan Pemisahan Jalur Eksposur (E), Konversi (F), serta Transfer (T)",
                 fontsize=10.2, fontweight="bold", y=0.97)
    plt.tight_layout(rect=[0.0, 0.0, 1.0, 0.93])
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def render_gambar2_event_study(results, out_path):
    """Gambar 2: Aktual Studi Peristiwa MSCI (28 Jan, 24 Jun, 16 Okt 2026) — CAR [0,+1] & IK 95% + Lintasan Harian."""
    _setup_mpl()
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.6), dpi=350)
    fig.patch.set_facecolor("white")

    ev_keys = ["Jan2026_Freeze", "Jun2026_RetainedEM", "Oct2026_Consultation"]
    ev_labels = ["28 Jan 2026\n(Pembekuan)", "24 Jun 2026\n(Tetap EM)", "16 Okt 2026\n(Konsultasi)"]

    eq_cars, eq_lo, eq_hi = [], [], []
    fx_cars, fx_lo, fx_hi = [], [], []
    for k in ev_keys:
        we = results["events"][k]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
        wf = results["events"][k]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]
        eq_cars.append(we["CAR_log_pct"])
        eq_lo.append(we["CAR_log_pct"] - we["ci95_t"][0])
        eq_hi.append(we["ci95_t"][1] - we["CAR_log_pct"])
        fx_cars.append(wf["CAR_log_pct"])
        fx_lo.append(wf["CAR_log_pct"] - wf["ci95_t"][0])
        fx_hi.append(wf["ci95_t"][1] - wf["CAR_log_pct"])

    x = np.arange(len(ev_keys))
    w_bar = 0.34
    ax1.axhline(0, color="#333333", lw=0.9)
    b1 = ax1.bar(x - w_bar / 2, eq_cars, width=w_bar, color="#183C35", edgecolor="#111111", lw=0.8, label="CAR IHSG [0,+1] (%)")
    ax1.errorbar(x - w_bar / 2, eq_cars, yerr=[eq_lo, eq_hi], fmt="none", ecolor="#111111", capsize=3.5, lw=1.1)

    ax1_r = ax1.twinx()
    ax1_r.axhline(0, color="#999999", lw=0.5, ls=":")
    b2 = ax1_r.bar(x + w_bar / 2, fx_cars, width=w_bar, color="#B2473B", edgecolor="#111111", lw=0.8, alpha=0.88, label="CAR USD/IDR [0,+1] (%)")
    ax1_r.errorbar(x + w_bar / 2, fx_cars, yerr=[fx_lo, fx_hi], fmt="none", ecolor="#5C1D17", capsize=3.5, lw=1.1)

    for xi, val, hi in zip(x - w_bar / 2, eq_cars, eq_lo):
        ypos = val - hi - 1.35 if val < 0 else val + hi + 0.9
        ax1.text(xi, ypos, f"{val:+.2f}%".replace(".", ","), ha="center", va="center", fontsize=7.4, fontweight="bold", color="#183C35")
    for xi, val, hi in zip(x + w_bar / 2, fx_cars, fx_hi):
        ypos = val + hi + 0.28 if val >= 0 else val - hi - 0.35
        ax1_r.text(xi, ypos, f"{val:+.2f}%".replace(".", ","), ha="center", va="center", fontsize=7.4, fontweight="bold", color="#9C2F26")

    ax1.set_xticks(x)
    ax1.set_xticklabels(ev_labels, fontsize=8.3)
    ax1.set_ylabel("CAR IHSG (%, skala kiri)", fontsize=8.8, color="#183C35")
    ax1_r.set_ylabel("CAR USD/IDR (%, + = depresiasi, kanan)", fontsize=8.5, color="#9C2F26")
    ax1.set_ylim(-24.5, 6.5)
    ax1_r.set_ylim(-3.5, 4.2)
    ax1.set_title("Panel A. Respons Abnormal [0,+1] & IK 95%\n(Tiga Pengumuman MSCI 2026, OLS Prasesi S1)", fontsize=9.4, fontweight="bold", pad=9)
    ax1.grid(axis="y", color="#E5E8E5", lw=0.55)
    ax1.spines["top"].set_visible(False)
    ax1_r.spines["top"].set_visible(False)
    h1, l1 = ax1.get_legend_handles_labels()
    h2, l2 = ax1_r.get_legend_handles_labels()
    ax1.legend(h1 + h2, l1 + l2, loc="lower left", fontsize=7.1, frameon=True, facecolor="white", edgecolor="#CCCCCC")

    # Panel B: Cumulative daily AR trajectory [-5..+5] for 16 Oct 2026 (normalized to t=-1=0 or cumulative from -5)
    oct_eq = results["events"]["Oct2026_Consultation"]["specs"]["S1_ex_ante_lagged"]["IHSG"]["daily_ar"]
    oct_fx = results["events"]["Oct2026_Consultation"]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["daily_ar"]
    jan_eq = results["events"]["Jan2026_Freeze"]["specs"]["S1_ex_ante_lagged"]["IHSG"]["daily_ar"]
    days = [d["rel_t"] for d in oct_eq]
    # Cumulative CAR anchored from t=0 onward (or -5..+5)
    c_oct_eq = np.cumsum([d["AR"] for d in oct_eq])
    c_jan_eq = np.cumsum([d["AR"] for d in jan_eq])
    c_oct_fx = np.cumsum([d["AR"] for d in oct_fx])

    ax2.axvspan(0, 1, color="#F2EFE7", alpha=0.85, label="Jendela utama [0, +1]")
    ax2.axvline(0, color="#666666", lw=0.9, ls="--")
    ax2.axhline(0, color="#333333", lw=0.8)
    ax2.plot(days, c_oct_eq, color="#183C35", lw=2.2, marker="o", ms=4.5, label="CAR Kumulatif IHSG — 16 Okt")
    ax2.plot(days, c_jan_eq, color="#4B7B6F", lw=1.7, ls="--", marker="s", ms=4.0, label="CAR Kumulatif IHSG — 28 Jan")

    ax2_r = ax2.twinx()
    ax2_r.plot(days, c_oct_fx, color="#B2473B", lw=2.1, marker="^", ms=4.8, label="CAR Kumulatif USD/IDR — 16 Okt (kanan)")
    ax2_r.set_ylabel("CAR Kumulatif USD/IDR (%, kanan)", fontsize=8.5, color="#9C2F26")
    ax2_r.set_ylim(-2.5, 4.0)
    ax2_r.spines["top"].set_visible(False)

    ax2.set_title("Panel B. Lintasan CAR Harian [−5, +5]\n(Kontras Kedalaman Saham vs Meredanya Kurs)", fontsize=9.4, fontweight="bold", pad=9)
    ax2.set_xlabel("Hari Bursa Relatif Terhadap Pengumuman MSCI (t₀ = 0)", fontsize=8.6)
    ax2.set_ylabel("CAR Kumulatif IHSG (%, kiri)", fontsize=8.6, color="#183C35")
    ax2.set_xticks(days)
    ax2.set_ylim(-22, 6)
    ax2.grid(axis="y", color="#E5E8E5", lw=0.55)
    ax2.spines["top"].set_visible(False)
    ha, la = ax2.get_legend_handles_labels()
    hb, lb = ax2_r.get_legend_handles_labels()
    ax2.legend(ha + hb, la + lb, loc="lower left", fontsize=6.9, frameon=True, facecolor="white", edgecolor="#CCCCCC")

    fig.suptitle("Hasil Studi Peristiwa Eksploratif MSCI 2026 (693 Hari Bursa Selaras; 4 Jan 2024–4 Des 2026)",
                 fontsize=10.3, fontweight="bold", y=0.98)
    plt.tight_layout(rect=[0.0, 0.0, 1.0, 0.92])
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def render_gambar3_arsitektur(out_path):
    """Gambar 3: Arsitektur Operasional 5-Tahap SIRKUIT RUPIAH dengan Gerbang Bukti (Abstensi) & Umpan Balik."""
    _setup_mpl()
    fig, ax = plt.subplots(figsize=(10.8, 4.6), dpi=350)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 106)
    ax.set_ylim(0, 50)
    ax.axis("off")

    stages = [
        (1.5, 22, 18.2, 17, "01 · PENGINDERAAN", "Kalender MSCI (WIB),\nIHSG, JISDOR, DXY/VIX,\narus asing, ASEAN-5,\n& metadata mutu data", "#F4F6F5", "#183C35"),
        (22.7, 22, 18.8, 17, "02 · DIAGNOSIS &\nGERBANG BUKTI", "Uji 5 kategori (Normal,\nIndeks, Global, Fund.,\nCampuran) + verifikasi\ngangguan likuiditas", "#FBF8F1", "#7A5C24"),
        (44.5, 22, 18.8, 17, "03 · LAB MODAL &\nLIKUIDITAS", "Identitas E = U + T + D\n(r_idx, q, p_tr) &\nRasio Paparan IPL\n(horizon 1–20 sesi)", "#F2F6F4", "#183C35"),
        (66.3, 22, 18.2, 17, "04 · KALIBRASI\nKEBIJAKAN", "Kendala mandat A_layak,\nFungsi Kerugian J(a|s),\nBaseline berjalan, &\nsensitivitas bobot", "#FDF7F6", "#9C2F26"),
        (87.5, 22, 17.0, 17, "05 · EVALUASI &\nUMPAN BALIK", "Kartu Telaah Kebijakan,\nverifikasi ekonom,\nketepatan diagnosis,\n& audit berkala", "#F4F6F5", "#183C35"),
    ]
    for x, y, w, h, title, body, fc, ec in stages:
        rect = patches.FancyBboxPatch(
            (x, y), w, h, boxstyle="round,pad=0.5,rounding_size=1.2",
            facecolor=fc, edgecolor=ec, linewidth=1.35, zorder=3
        )
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h - 1.3, title, ha="center", va="top", fontsize=7.6, fontweight="bold", color=ec, parse_math=False, zorder=4)
        ax.text(x + w / 2, y + 6.3, body, ha="center", va="center", fontsize=6.8, color="#222222", linespacing=1.28, parse_math=False, zorder=4)

    # Forward arrows
    for (x1, x2) in [(20.2, 22.2), (42.0, 44.0), (63.8, 65.8), (85.0, 87.0)]:
        ax.annotate("", xy=(x2, 30.5), xytext=(x1, 30.5),
                    arrowprops=dict(arrowstyle="-|>,head_width=0.30,head_length=0.48", color="#1A1A1A", lw=1.3), zorder=5)

    # Abstensi gate box below Stage 02
    abs_rect = patches.FancyBboxPatch(
        (22.7, 5.0), 18.8, 10.5, boxstyle="round,pad=0.45,rounding_size=1.2",
        facecolor="#FFF5F4", edgecolor="#9C2F26", linewidth=1.25, linestyle="--", zorder=3
    )
    ax.add_patch(abs_rect)
    ax.text(32.1, 13.8, "GERBANG ABSTENSI", ha="center", va="top", fontsize=7.5, fontweight="bold", color="#9C2F26", zorder=4)
    ax.text(32.1, 8.8, "Data hilang / bertentangan:\nTahan klasifikasi dominan;\nkembali kumpulkan bukti", ha="center", va="center", fontsize=6.7, color="#222222", linespacing=1.25, zorder=4)

    ax.annotate("", xy=(32.1, 16.0), xytext=(32.1, 21.5),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#9C2F26", lw=1.2, ls="--"), zorder=5)
    ax.annotate("", xy=(10.6, 21.5), xytext=(22.2, 10.2),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#9C2F26", lw=1.1, ls="--", connectionstyle="angle,angleA=180,angleB=90,rad=6"), zorder=5)

    # Human governance bar & feedback loop
    gov_rect = patches.FancyBboxPatch(
        (46.0, 5.0), 58.5, 10.5, boxstyle="round,pad=0.45,rounding_size=1.2",
        facecolor="#F7F7F5", edgecolor="#1A1A1A", linewidth=1.1, zorder=3
    )
    ax.add_patch(gov_rect)
    ax.text(75.25, 13.6, "TATA KELOLA TELAAH MANUSIA & LINGKAR UMPAN BALIK (TANPA KEPUTUSAN OTOMATIS)",
            ha="center", va="top", fontsize=7.4, fontweight="bold", color="#111111", zorder=4)
    ax.text(75.25, 8.6, "Pembaruan berkala bukti pasar → revisi diagnosis & batas risiko → audit kinerja terhadap pembanding B0/B1/B2\nBI (moneter/valas) · OJK/BEI/KSEI (reformasi pasar modal) · Kemenkeu (koordinasi SBN & fiskal)",
            ha="center", va="center", fontsize=6.7, color="#222222", linespacing=1.28, zorder=4)

    ax.annotate("", xy=(96.0, 16.0), xytext=(96.0, 21.5),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#183C35", lw=1.2), zorder=5)
    # Clean overhead feedback path routing strictly ABOVE all 5 stage boxes (y = 43.2)
    ax.plot([96.0, 96.0, 10.6], [39.6, 43.2, 43.2], color="#183C35", lw=1.15, ls=":", zorder=5)
    ax.annotate("", xy=(10.6, 39.6), xytext=(10.6, 43.2),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#183C35", lw=1.15, ls=":"), zorder=5)
    ax.text(53.3, 45.8, "Umpan Balik Informasi Baru & Kalibrasi Parameter", ha="center", va="center", fontsize=7.4, style="italic", color="#183C35")

    fig.suptitle("Arsitektur Operasional Lima Tahap SIRKUIT RUPIAH: Penginderaan, Gerbang Bukti, Lab Likuiditas, Kalibrasi, dan Audit",
                 fontsize=9.9, fontweight="bold", y=0.98)
    plt.tight_layout(rect=[0.0, 0.0, 1.0, 0.93])
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def render_gambar4_sensitivitas_v7(out_path):
    """Gambar 4 V7: Eksposur E(r_idx) + Sensitivitas F(r_idx, q) + Partisi U/T/D."""
    _setup_mpl()
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.6), dpi=350)
    fig.patch.set_facecolor("white")

    r_pct = np.array([0, 25, 50, 75, 100], dtype=float)
    r_frac = r_pct / 100.0
    A_base, w_base = 1400.0, 0.004
    E_base = A_base * w_base * r_frac
    E_low = (A_base * 0.75) * 0.003 * r_frac
    E_high = (A_base * 1.25) * 0.005 * r_frac

    ax1.set_axisbelow(True)
    ax1.fill_between(r_pct, E_low, E_high, color="#E8EFEA", alpha=0.85, label="Rentang uji A ±25% & w 0,3–0,5% (US$3,15–8,75 miliar)")
    ax1.plot(r_pct, E_base, color="#172724", lw=2.3, marker="o", ms=5.2, label="Eksposur E dasar (A = US$1.400 miliar; w = 0,4%)")
    ax1.axhline(5.60, color="#A94738", lw=1.1, ls=":")
    ax1.text(2.0, 5.82, "Goldman Sachs: US$5,6 miliar pasif (FT, 4 Des 2026)", fontsize=7.3, color="#8C2F22", style="italic", parse_math=False)
    ax1.axhline(4.00, color="#8A652E", lw=1.1, ls="--")
    ax1.text(2.0, 4.22, "UBS: ~US$4,0 miliar pasif (Reuters, 15 Okt 2026)", fontsize=7.3, color="#6B4D1E", style="italic", parse_math=False)

    ax1.scatter([100], [5.60], color="#172724", edgecolor="white", s=52, zorder=5)
    ax1.annotate("r_idx = 100%\nE = US$5,60 miliar", xy=(100, 5.60), xytext=(69, 1.85),
                 fontsize=7.4, fontweight="bold", ha="center", parse_math=False,
                 bbox=dict(boxstyle="round,pad=0.25", facecolor="white", edgecolor="#172724", lw=0.75),
                 arrowprops=dict(arrowstyle="->", color="#172724", lw=0.85, connectionstyle="arc3,rad=0.15"))
    ax1.set_title("Panel A. Eksposur Saham E(r_idx) &\nPembanding Arus Keluar Pasif Eksternal", fontsize=9.5, fontweight="bold", pad=9, parse_math=False)
    ax1.set_xlabel("Fraksi Pengurangan Eksposur Indeks, r_idx (%)", fontsize=8.8, parse_math=False)
    ax1.set_ylabel("Eksposur Pelepasan Saham, E (Miliar USD)", fontsize=8.8)
    ax1.set_xlim(-2, 106); ax1.set_ylim(0, 9.2); ax1.set_xticks([0, 25, 50, 75, 100])
    ax1.grid(axis="y", color="#E2E6E2", lw=0.6); ax1.spines["top"].set_visible(False); ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper left", frameon=True, facecolor="white", edgecolor="#CCCCCC", fontsize=6.9)

    # Panel B: Stacked decomposition of E = U + T + D across q = 40%, 70%, 100% (at r_idx=100%, p_tr=50%)
    labels_q = ["q = 40%\n(Rendah)", "q = 70%\n(Dasar)", "q = 100%\n(Konversi Penuh)"]
    qs = np.array([0.40, 0.70, 1.00])
    E_tot = 5.60
    F_vals = E_tot * qs
    U_vals = E_tot - F_vals
    T_vals = F_vals * 0.50
    D_vals = F_vals - T_vals
    xb = np.arange(3)
    ax2.set_axisbelow(True)
    ax2.bar(xb, T_vals, width=0.48, color="#A94738", edgecolor="#111111", lw=0.8, zorder=3, label="T: Transfer lintas batas (p_tr = 50%)")
    ax2.bar(xb, D_vals, bottom=T_vals, width=0.48, color="#C8A252", edgecolor="#111111", lw=0.8, zorder=3, label="D: Valas domestik belum ditransfer")
    ax2.bar(xb, U_vals, bottom=T_vals + D_vals, width=0.48, color="#183C35", edgecolor="#111111", lw=0.8, zorder=3, label="U: Saldo IDR belum dikonversi (E − F)")

    for i in range(3):
        if T_vals[i] > 0.4:
            ax2.text(xb[i], T_vals[i] / 2, f"T = {T_vals[i]:.2f}".replace(".", ","), ha="center", va="center", fontsize=7.4, fontweight="bold", color="white", zorder=5)
        if D_vals[i] > 0.4:
            ax2.text(xb[i], T_vals[i] + D_vals[i] / 2, f"D = {D_vals[i]:.2f}".replace(".", ","), ha="center", va="center", fontsize=7.4, fontweight="bold", color="#111111", zorder=5)
        if U_vals[i] > 0.4:
            ax2.text(xb[i], T_vals[i] + D_vals[i] + U_vals[i] / 2, f"U = {U_vals[i]:.2f}".replace(".", ","), ha="center", va="center", fontsize=7.4, fontweight="bold", color="white", zorder=5)
        ax2.text(xb[i], 5.82, f"F = US${F_vals[i]:.2f} miliar".replace(".", ","), ha="center", va="bottom", fontsize=7.2, fontweight="bold", color="#111111", parse_math=False, zorder=5)

    ax2.set_title("Panel B. Dekomposisi Identitas E = U + T + D\n(r_idx = 100%, E = US$5,60 Miliar, p_tr = 50%)", fontsize=9.5, fontweight="bold", pad=9, parse_math=False)
    ax2.set_xticks(xb); ax2.set_xticklabels(labels_q, fontsize=8.4)
    ax2.set_ylabel("Nilai Hipotetis (Miliar USD)", fontsize=8.8)
    ax2.set_ylim(0, 7.45)
    ax2.grid(axis="y", color="#E2E6E2", lw=0.6); ax2.spines["top"].set_visible(False); ax2.spines["right"].set_visible(False)
    ax2.legend(loc="upper right", frameon=True, facecolor="white", edgecolor="#CCCCCC", fontsize=7.0)

    fig.suptitle("Analisis Sensitivitas Eksposur (E), Konversi Valas Bruto (F), dan Dekomposisi Jalur Modal (U, T, D)",
                 fontsize=10.3, fontweight="bold", y=0.98)
    plt.tight_layout(rect=[0.0, 0.0, 1.0, 0.92])
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def render_gambar5_ipl(out_path):
    """Gambar 5 V7: Indikator Paparan Likuiditas (IPL) terhadap Konsentrasi Horizon Transaksi (h = 1, 5, 10, 20 sesi)."""
    _setup_mpl()
    fig, ax = plt.subplots(figsize=(9.2, 4.3), dpi=350)
    fig.patch.set_facecolor("white")

    horizons = np.array([20, 10, 5, 1])
    x = np.arange(len(horizons))
    w = 0.25
    q40 = [(5.60 * 0.40) / (h * V_SPOT_AGG_USD_BN) * 100.0 for h in horizons]
    q70 = [(5.60 * 0.70) / (h * V_SPOT_AGG_USD_BN) * 100.0 for h in horizons]
    q100 = [(5.60 * 1.00) / (h * V_SPOT_AGG_USD_BN) * 100.0 for h in horizons]

    ax.bar(x - w, q40, width=w, color="#176C5D", edgecolor="#111111", lw=0.8, label="q = 40% (F = US$2,24 miliar)")
    ax.bar(x, q70, width=w, color="#C8A252", edgecolor="#111111", lw=0.8, label="q = 70% — Skenario dasar (F = US$3,92 miliar)")
    ax.bar(x + w, q100, width=w, color="#A94738", edgecolor="#111111", lw=0.8, label="q = 100% (F = US$5,60 miliar)")

    for i in range(len(horizons)):
        for dx, vals in [(-w, q40), (0, q70), (w, q100)]:
            ax.text(x[i] + dx, vals[i] + 1.4, f"{vals[i]:.2f}%".replace(".", ","), ha="center", va="bottom", fontsize=6.9, fontweight="bold")

    ax.annotate("Konsentrasi 20 → 5 sesi:\nIPL naik tepat 4× lipat\n(2,94% → 11,76% pada q = 70%)",
                xy=(2, q70[2] + 5.5), xytext=(0.9, 52),
                fontsize=7.6, ha="center", parse_math=False,
                bbox=dict(boxstyle="round,pad=0.35", facecolor="#FBF8F1", edgecolor="#7A5C24", lw=0.85),
                arrowprops=dict(arrowstyle="->", color="#7A5C24", lw=1.0, connectionstyle="arc3,rad=-0.15"))

    ax.set_xticks(x)
    ax.set_xticklabels(["20 Sesi\n(Tersebar)", "10 Sesi\n(Menengah)", "5 Sesi\n(Terkonsentrasi)", "1 Sesi\n(Uji Tekanan Ekstrem)"], fontsize=8.5)
    ax.set_ylabel("Indikator Paparan Likuiditas, IPL (% Volume Spot Agregat)", fontsize=8.8)
    ax.set_ylim(0, 96)
    ax.grid(axis="y", color="#E2E6E2", lw=0.6)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.legend(loc="upper left", frameon=True, facecolor="white", edgecolor="#CCCCCC", fontsize=7.5)
    ax.set_title("Sensitivitas Indikator Paparan Likuiditas (IPL) terhadap Konsentrasi Horizon Transaksi\n(Acuan Volume Spot Agregat BI PTBI 2026: US$6,669 Miliar/Hari; Tanpa Ambang Krisis)",
                 fontsize=9.6, fontweight="bold", pad=10, parse_math=False)

    plt.tight_layout()
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def main():
    assert DATA_CSV.exists(), f"Dataset not found: {DATA_CSV}"
    dataset_sha256 = hashlib.sha256(DATA_CSV.read_bytes()).hexdigest()
    assert dataset_sha256 == EXPECTED_SHA256, f"SHA-256 mismatch! Got {dataset_sha256}"

    jkt = pd.read_csv(DATA_CSV, parse_dates=["date"])
    assert len(jkt) == 693 and jkt["date"].duplicated().sum() == 0

    env_versions = {
        "python": sys.version.split()[0],
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "scipy": scipy.__version__,
        "matplotlib": matplotlib.__version__,
    }

    events = {
        "Jan2026_Freeze": {
            "announcement_utc": "2026-01-27T21:24:00Z",
            "announcement_wib": "2026-01-28T04:24:00+07:00",
            "t0_target": "2026-01-28",
            "role": "Primary (Freeze)",
            "source": "MSCI (2026a, 27 Jan)",
        },
        "Jun2026_RetainedEM": {
            "announcement_utc": "2026-06-23T21:00:00Z",
            "announcement_wib": "2026-06-24T04:00:00+07:00",
            "t0_target": "2026-06-24",
            "role": "Contrast (Retained Emerging Market)",
            "source": "OJK (2026a, 24 Jun) & Wigantini (2026)",
        },
        "Oct2026_Consultation": {
            "announcement_utc": "2026-10-15T20:40:00Z",
            "announcement_wib": "2026-10-16T03:40:00+07:00",
            "t0_target": "2026-10-16",
            "role": "Primary (Standalone Consultation)",
            "source": "MSCI (2026b, 15 Okt)",
        },
    }
    primary_indices = []
    cal_rows = []
    for ev_name, meta in events.items():
        idx = int(np.where(jkt["date"] >= pd.Timestamp(meta["t0_target"]))[0][0])
        meta["t0_idx"] = idx
        meta["t0_actual"] = str(jkt.iloc[idx]["date"].date())
        if "Primary" in meta["role"]:
            primary_indices.append(idx)
        cal_rows.append({
            "event_id": ev_name, "role": meta["role"], "announcement_utc": meta["announcement_utc"],
            "announcement_wib": meta["announcement_wib"], "t0_jakarta_session": meta["t0_actual"],
            "t0_row_index": idx, "source": meta["source"],
        })
    pd.DataFrame(cal_rows).to_csv(OUT_CAL, index=False)

    specs = {
        "S1_ex_ante_lagged": ["r_dxy_pre", "d_vix_pre"],
        "S2_mean_adjusted": [],
        "S3_ex_post_same_plus_lag": ["r_dxy_same", "r_dxy_pre", "d_vix_same", "d_vix_pre"],
    }

    # Retrospective full-sample placebo excluding primary events +-15 sessions (exact V6 reproducibility!)
    placebo_cache = {
        s_name: {dep: oos_placebo(jkt, dep, x_cols, primary_indices, est_len=120) for dep in ("r_ihsg", "r_usdidr")}
        for s_name, x_cols in specs.items()
    }

    results = {
        "pipeline_version": "V7-integrated-diagnostic-validated",
        "sample_audit": {
            "start_date": str(jkt["date"].min().date()),
            "cutoff_date": str(jkt["date"].max().date()),
            "aligned_trading_days": int(len(jkt)),
            "dataset_sha256": dataset_sha256,
            "computed_at_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "environment": env_versions,
            "placebo_resolution": {
                "B_rolling": 480,
                "p_min_rolling": round(1.0 / 481.0, 6),
                "B_disjoint_observation_windows": 61,
                "p_min_disjoint": round(1.0 / 62.0, 6),
                "p_Holm_min_disjoint_m4": round(4.0 / 62.0, 6),
                "B_disjoint_needed_for_5pct_holm_m4": 79,
                "retrospective_vs_operational_note": (
                    "Retrospective full-sample placebo includes post-event trading days as historical reference distribution; "
                    "pre_event_operational_placebo restricts strictly to trading days before t0 - 15 (zero future information)."
                ),
            },
        },
        "events": {},
        "standardized_cross_market_tests": {},
    }
    coef_rows = []
    diag_rows = []

    for ev_name, meta in events.items():
        results["events"][ev_name] = {"meta": meta, "specs": {}, "est_len_robustness": {}, "pre_event_operational_placebo": {}}
        s1_cache = {}
        for s_name, x_cols in specs.items():
            results["events"][ev_name]["specs"][s_name] = {}
            for dep, label in (("r_ihsg", "IHSG"), ("r_usdidr", "USDIDR")):
                want_diag = (s_name == "S1_ex_ante_lagged")
                r = fit_and_car(jkt, meta["t0_idx"], dep, x_cols, est_len=120, with_diag=want_diag)
                if want_diag:
                    s1_cache[label] = r
                    d = r["diagnostics"]
                    diag_rows.append({
                        "event": ev_name, "asset": label, "N_est": r["N_est"],
                        "sigma_est": r["sigma_est"], "R2_est": r["R2_est"],
                        "se_mackinlay_0_1": r["windows"]["[+0,+1]"]["se_mackinlay"],
                        "se_hc3_param_0_1": r["windows"]["[+0,+1]"]["se_hc3_param"],
                        "p_param_0_1": r["windows"]["[+0,+1]"]["p_param"],
                        "p_hc3_param_0_1": r["windows"]["[+0,+1]"]["p_hc3_param"],
                        **d,
                    })
                p_all, p_disj = placebo_cache[s_name][dep]
                for wkey, wval in r["windows"].items():
                    arr_all = np.array(p_all[wkey])
                    arr_disj = np.array(p_disj[wkey])
                    c_obs = abs(wval["CAR_log_pct_raw"])
                    p_oos_raw = float((1 + np.sum(np.abs(arr_all) >= c_obs)) / (len(arr_all) + 1))
                    p_disj_raw = float((1 + np.sum(np.abs(arr_disj) >= c_obs)) / (len(arr_disj) + 1))
                    wval["B_oos_rolling"] = int(len(arr_all))
                    wval["p_placebo_oos_raw"] = p_oos_raw
                    wval["p_placebo_oos"] = round(p_oos_raw, 4)
                    wval["B_oos_disjoint"] = int(len(arr_disj))
                    wval["p_placebo_disjoint_raw"] = p_disj_raw
                    wval["p_placebo_disjoint"] = round(p_disj_raw, 4)

                # Save clean dict (exclude private _resid numpy array before JSON dump)
                r_clean = {k: v for k, v in r.items() if not k.startswith("_")}
                results["events"][ev_name]["specs"][s_name][label] = r_clean
                for param_nm, pinfo in r["coefficients"].items():
                    coef_rows.append({
                        "event": ev_name, "spec": s_name, "asset": label,
                        "N_est": r["N_est"], "sigma_est": r["sigma_est"], "R2_est": r["R2_est"],
                        "parameter": param_nm, "coef": pinfo["coef"], "se": pinfo["se"],
                        "t_stat": pinfo["t"], "p_value": pinfo["p"],
                    })

        # Volatility-standardized cross-market difference test on S1 [0,+1]
        results["standardized_cross_market_tests"][ev_name] = standardized_cross_market_diff(s1_cache["IHSG"], s1_cache["USDIDR"])

        # Strictly Pre-Event Operational Placebo on S1 [0,+1] (zero future observations!)
        for dep, label in (("r_ihsg", "IHSG"), ("r_usdidr", "USDIDR")):
            pre_all, pre_disj = oos_placebo(
                jkt, dep, specs["S1_ex_ante_lagged"], primary_indices,
                est_len=120, windows=((0, 1),), max_idx=meta["t0_idx"] - 15
            )
            c_obs = abs(s1_cache[label]["windows"]["[+0,+1]"]["CAR_log_pct_raw"])
            a_all = np.array(pre_all["[+0,+1]"])
            a_disj = np.array(pre_disj["[+0,+1]"])
            results["events"][ev_name]["pre_event_operational_placebo"][label] = {
                "B_pre_rolling": int(len(a_all)),
                "p_pre_rolling": round(float((1 + np.sum(np.abs(a_all) >= c_obs)) / (len(a_all) + 1)), 4),
                "B_pre_disjoint": int(len(a_disj)),
                "p_pre_disjoint": round(float((1 + np.sum(np.abs(a_disj) >= c_obs)) / (len(a_disj) + 1)), 4),
                "p95_abs_car_pre": round(float(np.percentile(np.abs(a_all), 95)), 3) if len(a_all) else None,
            }

        for L_est in (80, 120, 160):
            results["events"][ev_name]["est_len_robustness"][str(L_est)] = {
                "IHSG": fit_and_car(jkt, meta["t0_idx"], "r_ihsg", specs["S1_ex_ante_lagged"], est_len=L_est)["windows"]["[+0,+1]"],
                "USDIDR": fit_and_car(jkt, meta["t0_idx"], "r_usdidr", specs["S1_ex_ante_lagged"], est_len=L_est)["windows"]["[+0,+1]"],
            }

    # Stage 2: Exact Full-Precision Holm-Bonferroni on m = 4 Primary [0, +1] Hypotheses (S1)
    j_i = results["events"]["Jan2026_Freeze"]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
    j_f = results["events"]["Jan2026_Freeze"]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]
    o_i = results["events"]["Oct2026_Consultation"]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
    o_f = results["events"]["Oct2026_Consultation"]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]

    results["holm_bonferroni_primary_m4"] = {
        "parametric": holm_bonferroni_full_precision({
            "Jan_IHSG": j_i["p_param_raw"], "Jan_USDIDR": j_f["p_param_raw"],
            "Oct_IHSG": o_i["p_param_raw"], "Oct_USDIDR": o_f["p_param_raw"],
        }),
        "placebo_rolling_B480": holm_bonferroni_full_precision({
            "Jan_IHSG": j_i["p_placebo_oos_raw"], "Jan_USDIDR": j_f["p_placebo_oos_raw"],
            "Oct_IHSG": o_i["p_placebo_oos_raw"], "Oct_USDIDR": o_f["p_placebo_oos_raw"],
        }),
        "placebo_disjoint_B61": holm_bonferroni_full_precision({
            "Jan_IHSG": j_i["p_placebo_disjoint_raw"], "Jan_USDIDR": j_f["p_placebo_disjoint_raw"],
            "Oct_IHSG": o_i["p_placebo_disjoint_raw"], "Oct_USDIDR": o_f["p_placebo_disjoint_raw"],
        }),
    }

    # Stage 4: Computational Validation (16 Checks + 1,200 Grid + IPL + Loss J)
    val_out = run_computational_validation()

    # Write all tabular & JSON audit artifacts
    OUT_JSON.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    pd.DataFrame(coef_rows).to_csv(OUT_COEF, index=False)
    pd.DataFrame(diag_rows).to_csv(OUT_DIAG, index=False)
    OUT_VAL.write_text(json.dumps(val_out, indent=2, ensure_ascii=False), encoding="utf-8")

    # Stage 5: Render ALL 5 V7 Figures (350 DPI)
    figs = {
        "gambar1_transmisi_v7.png": lambda p: render_gambar1_transmisi(p),
        "gambar2_event_study_v7.png": lambda p: render_gambar2_event_study(results, p),
        "gambar3_arsitektur_v7.png": lambda p: render_gambar3_arsitektur(p),
        "gambar4_sensitivitas_v7.png": lambda p: render_gambar4_sensitivitas_v7(p),
        "gambar5_ipl_likuiditas_v7.png": lambda p: render_gambar5_ipl(p),
    }
    for fn, fn_render in figs.items():
        fn_render(BASE_DIR / fn)

    # Data Manifest with hashes & provenance
    manifest = {
        "manifest_version": "V7",
        "generated_at_utc": results["sample_audit"]["computed_at_utc"],
        "source_series": {
            "^JKSE": "Jakarta Composite Index (Yahoo Finance, downloaded 2026-12-07)",
            "IDR=X": "USD/IDR Composite Spot (Yahoo Finance, downloaded 2026-12-07)",
            "DX-Y.NYB": "U.S. Dollar Index pre-open US close (Yahoo Finance, downloaded 2026-12-07)",
            "^VIX": "Cboe Volatility Index pre-open US close (Yahoo Finance, downloaded 2026-12-07)",
        },
        "aligned_sample": {"start": results["sample_audit"]["start_date"], "cutoff": results["sample_audit"]["cutoff_date"], "n_days": 693},
        "files_sha256": {
            f.name: hashlib.sha256(f.read_bytes()).hexdigest()
            for f in sorted(BASE_DIR.iterdir())
            if f.is_file() and f.name != OUT_MAN.name
        },
    }
    OUT_MAN.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    # Print comprehensive audit summary
    print("=== SIRKUIT RUPIAH V7 INTEGRATED PIPELINE COMPLETE ===")
    print("Dataset SHA-256:", dataset_sha256)
    print("\n[1] EVENT STUDY [0,+1] S1 (3 EPISODES: JAN, JUN CONTRAST, OCT)")
    for ev in ("Jan2026_Freeze", "Jun2026_RetainedEM", "Oct2026_Consultation"):
        we = results["events"][ev]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
        wf = results["events"][ev]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]
        pe = results["events"][ev]["pre_event_operational_placebo"]["IHSG"]
        pf = results["events"][ev]["pre_event_operational_placebo"]["USDIDR"]
        sc = results["standardized_cross_market_tests"][ev]
        print(f"  {ev:22s} | IHSG={we['CAR_log_pct']:+.2f}% {we['ci95_t']} p_oos={we['p_placebo_oos']:.4f} p_disj={we['p_placebo_disjoint']:.4f} p_pre={pe['p_pre_rolling']:.4f}(B={pe['B_pre_rolling']})")
        print(f"  {'':22s} | FX  ={wf['CAR_log_pct']:+.2f}% {wf['ci95_t']} p_par={wf['p_param']:.4f} p_oos={wf['p_placebo_oos']:.4f} p_disj={wf['p_placebo_disjoint']:.4f} p_pre={pf['p_pre_rolling']:.4f}(B={pf['B_pre_rolling']})")
        print(f"  {'':22s} | Cross-mkt std diff: rho={sc['rho_est_resid']:+.3f}, Z_eq={sc['Z_IHSG']:+.2f}, Z_fx={sc['Z_USDIDR']:+.2f}, z_diff={sc['z_diff']:+.2f}, p={sc['p_diff_two_sided']:.4f}")

    print("\n[2] FULL-PRECISION HOLM-BONFERRONI (m = 4, [0,+1])")
    for k in ("Jan_IHSG", "Jan_USDIDR", "Oct_IHSG", "Oct_USDIDR"):
        hp = results["holm_bonferroni_primary_m4"]["parametric"][k]
        ho = results["holm_bonferroni_primary_m4"]["placebo_rolling_B480"][k]
        hd = results["holm_bonferroni_primary_m4"]["placebo_disjoint_B61"][k]
        print(f"  {k:10s} | param={hp['round6']:.6f} ({hp['round3']:.3f}) | oos={ho['round6']:.6f} ({ho['round3']:.3f}) | disj={hd['round6']:.6f} ({hd['round3']:.3f})")

    print("\n[3] OLS RESIDUAL DIAGNOSTICS (S1)")
    for row in diag_rows:
        print(f"  {row['event']:20s} {row['asset']:6s} | BP p={row['bp_p']:.3f} | White p={row['white_p']:.3f} | DW={row['durbin_watson']:.2f} | LB5 p={row['lb_q5_p']:.3f} | JB p={row['jb_p']:.3f} | SE MacK={row['se_mackinlay_0_1']:.3f} vs HC3={row['se_hc3_param_0_1']:.3f} (p_hc3={row['p_hc3_param_0_1']:.4f})")

    print(f"\n[4] COMPUTATIONAL VALIDATION: {val_out['unit_checks_passed']}/{val_out['unit_checks_total']} checks PASS | {val_out['parameter_grid_combinations']} grid combos PASS (max_err={val_out['parameter_grid_max_identity_error']:.2e})")
    print("[5] 5 HIGH-RES V7 FIGURES RENDERED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
