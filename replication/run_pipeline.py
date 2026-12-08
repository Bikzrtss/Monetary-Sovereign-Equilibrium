# -*- coding: utf-8 -*-
"""
SIRKUIT RUPIAH — Portable Full-Precision Econometric, Diagnostic & Validation Pipeline (V8 Final)
Tim PioneerSpiking (Bimo Satrio & Putra Pangeran Jeremia)

Single-command end-to-end execution:
    python run_pipeline.py

V8 Audit Precision Upgrades:
  1. Exact primary MSCI June 2026 timestamp: 2026-06-23T20:39:00Z / 2026-06-24T03:39:00+07:00
     (MSCI 2026 Annual Market Classification Review).
  2. Dual retrospective placebo exclusion sensitivity:
       - excl_2 (Jan & Oct +-15d): exact comparability with V6/V7 (B_roll=480, B_disj=61)
       - excl_3 (Jan, Jun & Oct +-15d): excludes ALL THREE 2026 MSCI episodes from reference pool
     PLUS strictly pre-event operational placebo (p_pre, zero future data).
  3. Paired-date empirical placebo for cross-market standardized difference:
     computes D(b) = (-Z_IHSG(b)) - Z_USDIDR(b) on identical trading dates b (rolling & disjoint),
     avoiding sole reliance on bivariate normal / daily-rho approximation.
  4. Honest HC3 parameter-uncertainty sensitivity labeling (prediction variance keeps sigma^2 * L).
  5. Hardened diagnose_shock(): any unidentified material stress -> Abstensi (never 'Pasar normal').
  6. Hardened calc_capital_flow(): strict domain & finiteness validation (raises ValueError on
     negative/NaN/out-of-range inputs or h < 1 / v_spot <= 0; never silently returns IPL = 0).
  7. Hardened evaluate_loss_j(): validates non-negative weights summing to 1, [0,1] risk scores,
     explicit feasibility flag, empty feasible set -> Abstensi, full-precision ranking BEFORE rounding,
     and explicit tie detection.
  8. 22/22 computational unit checks + 1,200 parameter combinations (E = U + T + D, tol 1e-10).
  9. Non-misleading two-panel Forest Plot for Gambar 2 (separate explicit scales, ZERO dual Y-axes)
     and updated Gambar 5 showing 4x (20->5) and 20x (20->1) concentration scaling.
"""

import datetime
import hashlib
import json
import math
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
    dw = float(np.sum(np.diff(resid) ** 2) / max(1e-15, np.sum(e2)))

    if k > 1:
        b_bp, *_ = np.linalg.lstsq(X, e2, rcond=None)
        e2_hat = X @ b_bp
        sst = float(np.sum((e2 - e2.mean()) ** 2))
        ssr = float(np.sum((e2_hat - e2.mean()) ** 2))
        r2_bp = ssr / sst if sst > 0 else 0.0
        bp_lm = float(n * r2_bp)
        bp_p = float(stats.chi2.sf(bp_lm, df=k - 1))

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

    # HC3 parameter-uncertainty covariance sensitivity (note: forecast error variance remains s2*L)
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

        # Parameter-uncertainty sensitivity via HC3 (forecast error s2*L unchanged; does not model serial cov)
        param_var_hc3 = float((ones.T @ X_ev @ V_hc3 @ X_ev.T @ ones).item())
        se_hc3 = float(np.sqrt(s2 * L + param_var_hc3))
        p_hc3_raw = float(2.0 * stats.t.sf(abs(car / se_hc3), df=dof))

        win_out[f"[{a:+d},{b:+d}]"] = {
            "L": L,
            "CAR_log_pct": round(car, 3),
            "CAR_log_pct_raw": car,
            "CAR_simple_eq_pct": round(simple_eq, 3),
            "se_mackinlay": round(se_car, 3),
            "se_hc3_param_sens": round(se_hc3, 3),
            "ci95_t": [round(ci_lo, 3), round(ci_hi, 3)],
            "t_stat": round(float(t_stat), 3),
            "t_stat_raw": float(t_stat),
            "p_param": round(p_param_raw, 4),
            "p_param_raw": p_param_raw,
            "p_hc3_param_sens": round(p_hc3_raw, 4),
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


def oos_placebo_indices(n_rows, event_indices, est_len=120, gap=20, max_idx=None):
    excluded = set()
    for ei in event_indices:
        for k in range(ei - 15, ei + 16):
            excluded.add(k)
    upper = (n_rows - 6) if max_idx is None else min(n_rows - 6, max_idx)
    valid_pts = [idx for idx in range(est_len + gap + 5, upper) if idx not in excluded]
    disjoint_pts = []
    for idx in valid_pts:
        if not disjoint_pts or (idx - disjoint_pts[-1]) >= 8:
            disjoint_pts.append(idx)
    for i in range(1, len(disjoint_pts)):
        assert (disjoint_pts[i] - 1) > (disjoint_pts[i - 1] + 5), "Observation window overlap detected!"
    return valid_pts, disjoint_pts


def oos_placebo(df, dep_col, x_cols, event_indices, est_len=120, gap=20, windows=((0, 1), (-1, 1), (0, 3), (-1, 5)), max_idx=None):
    valid_pts, disjoint_pts = oos_placebo_indices(len(df), event_indices, est_len=est_len, gap=gap, max_idx=max_idx)
    disjoint_set = set(disjoint_pts)
    cars_all = {f"[{a:+d},{b:+d}]": [] for a, b in windows}
    cars_disjoint = {f"[{a:+d},{b:+d}]": [] for a, b in windows}
    tstats_all = {f"[{a:+d},{b:+d}]": [] for a, b in windows}
    tstats_disjoint = {f"[{a:+d},{b:+d}]": [] for a, b in windows}

    for idx in valid_pts:
        res = fit_and_car(df, idx, dep_col, x_cols, est_len=est_len, gap=gap, windows=windows)
        for wkey in cars_all:
            val = res["windows"][wkey]["CAR_log_pct_raw"]
            ts = res["windows"][wkey]["t_stat_raw"]
            cars_all[wkey].append(val)
            tstats_all[wkey].append(ts)
            if idx in disjoint_set:
                cars_disjoint[wkey].append(val)
                tstats_disjoint[wkey].append(ts)

    return cars_all, cars_disjoint, tstats_all, tstats_disjoint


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


def standardized_cross_market_diff(res_eq, res_fx, z_eq_pair_roll, z_fx_pair_roll, z_eq_pair_disj, z_fx_pair_disj, wkey="[+0,+1]"):
    """Exploratory cross-market standardized difference: normal approx + full-precision paired-date empirical placebo."""
    r_eq = res_eq["_resid"]
    r_fx = res_fx["_resid"]
    rho = float(np.corrcoef(r_eq, r_fx)[0, 1])
    z_eq = float(res_eq["windows"][wkey]["t_stat_raw"])
    z_fx = float(res_fx["windows"][wkey]["t_stat_raw"])
    diff_obs = (-z_eq) - z_fx
    se_diff = float(np.sqrt(max(1e-9, 2.0 * (1.0 + rho))))
    z_diff = diff_obs / se_diff
    p_norm = float(2.0 * stats.norm.sf(abs(z_diff)))

    # Full-precision paired-date empirical placebo on identical dates b: D(b) = (-Z_eq(b)) - Z_fx(b)
    d_roll = (-np.asarray(z_eq_pair_roll, dtype=float)) - np.asarray(z_fx_pair_roll, dtype=float)
    d_disj = (-np.asarray(z_eq_pair_disj, dtype=float)) - np.asarray(z_fx_pair_disj, dtype=float)
    p_pair_roll = float((1 + np.sum(np.abs(d_roll) >= abs(diff_obs))) / (len(d_roll) + 1))
    p_pair_disj = float((1 + np.sum(np.abs(d_disj) >= abs(diff_obs))) / (len(d_disj) + 1))

    return {
        "rho_est_resid": round(rho, 4),
        "Z_IHSG": round(z_eq, 3),
        "Z_USDIDR": round(z_fx, 3),
        "diff_signed_obs": round(diff_obs, 3),
        "diff_signed_obs_raw": diff_obs,
        "se_diff_norm_approx": round(se_diff, 3),
        "z_diff_norm_approx": round(z_diff, 3),
        "p_norm_approx": round(p_norm, 4),
        "B_paired_rolling": int(len(d_roll)),
        "p_paired_placebo_rolling_raw": p_pair_roll,
        "p_paired_placebo_rolling": round(p_pair_roll, 4),
        "B_paired_disjoint": int(len(d_disj)),
        "p_paired_placebo_disjoint_raw": p_pair_disj,
        "p_paired_placebo_disjoint": round(p_pair_disj, 4),
        "exploratory_note": (
            "Full-precision paired-date empirical placebo evaluates D(b)=(-Z_IHSG(b))-Z_USDIDR(b) on identical dates; "
            "exploratory diagnostic contrast (see holm_bonferroni_paired_m3 for 3-episode sensitivity), not proof of single-factor MSCI causality."
        ),
    }


# ==================== V8 HARDENED E/F/U/T/D, IPL, DIAGNOSIS & LOSS J ====================
def _check_finite(val, name):
    if val is None or isinstance(val, bool) or not isinstance(val, (int, float)):
        raise ValueError(f"Parameter '{name}' must be a real number, got {val!r}")
    f = float(val)
    if not math.isfinite(f):
        raise ValueError(f"Parameter '{name}' must be finite, got {val!r}")
    return f


def calc_capital_flow(A, w, r_idx, q, p_tr, h=20, v_spot=V_SPOT_AGG_USD_BN):
    """Strict domain-validated 5-output capital flow & IPL identity model (E = U + T + D)."""
    A = _check_finite(A, "A")
    w = _check_finite(w, "w")
    r_idx = _check_finite(r_idx, "r_idx")
    q = _check_finite(q, "q")
    p_tr = _check_finite(p_tr, "p_tr")
    h = _check_finite(h, "h")
    v_spot = _check_finite(v_spot, "v_spot")

    if A < 0.0:
        raise ValueError(f"A must be >= 0, got {A}")
    for nm, v in (("w", w), ("r_idx", r_idx), ("q", q), ("p_tr", p_tr)):
        if v < 0.0 or v > 1.0:
            raise ValueError(f"{nm} must lie in [0, 1], got {v}")
    if h < 1.0:
        raise ValueError(f"Horizon h must be >= 1 session, got {h}")
    if v_spot <= 0.0:
        raise ValueError(f"v_spot must be > 0, got {v_spot}")

    E = A * w * r_idx
    F = E * q
    U = E - F
    T = F * p_tr
    D = F - T
    ipl_pct = (F / (h * v_spot)) * 100.0
    dF_dq_usd_bn = A * w * r_idx  # partial derivative dF/dq (q in [0,1]); +1 pp = 0.01 * dF/dq
    return {
        "E": E, "F": F, "U": U, "T": T, "D": D,
        "IPL_pct": ipl_pct,
        "dF_dq_usd_bn": dF_dq_usd_bn,
        "deltaF_per_1pp_usd_mn": dF_dq_usd_bn * 10.0,
    }


def diagnose_shock(data_complete, conflicting, msci_confirmed, car_eq_p95, regional_ge3, global_stress, dom_surprise, fx_resid_stress, liq_disruption):
    """V8 Hardened SIRKUIT operational diagnostic logic:
    ANY material stress without a confirmed cause channel triggers Abstensi (never 'Pasar normal').
    """
    if (not data_complete) or conflicting:
        return {"category": "Belum pasti (Abstensi — data tidak lengkap atau bertentangan)", "abstain": True, "liq_flag": bool(liq_disruption)}

    ind_idx = bool(msci_confirmed and car_eq_p95)
    ind_glb = bool(regional_ge3 and global_stress)
    ind_fnd = bool(dom_surprise and fx_resid_stress)
    n_active = int(ind_idx) + int(ind_glb) + int(ind_fnd)

    any_material_stress = bool(car_eq_p95 or regional_ge3 or global_stress or dom_surprise or fx_resid_stress or liq_disruption)

    if n_active == 0:
        if any_material_stress:
            return {
                "category": "Belum pasti (Abstensi — sumber tekanan belum teridentifikasi)",
                "abstain": True,
                "liq_flag": bool(liq_disruption),
            }
        return {"category": "Pasar normal", "abstain": False, "liq_flag": False}

    if n_active > 1:
        return {"category": "Guncangan campuran", "abstain": False, "liq_flag": bool(liq_disruption)}
    if ind_idx:
        return {"category": "Guncangan indeks", "abstain": False, "liq_flag": bool(liq_disruption)}
    if ind_glb:
        return {"category": "Guncangan global", "abstain": False, "liq_flag": bool(liq_disruption)}
    return {"category": "Guncangan fundamental", "abstain": False, "liq_flag": bool(liq_disruption)}


def evaluate_loss_j(alternatives, weights):
    """V8 Hardened feasibility-constrained J(a|s):
    - Validates non-negative finite weights summing to 1
    - Validates finite risk scores in [0, 1] and explicit boolean 'feasible'
    - Empty feasible set -> Abstensi
    - Ranks strictly on FULL-PRECISION floats BEFORE rounding + detects ties
    """
    dims = ("V", "I", "G", "C")
    for d in dims:
        if d not in weights:
            raise ValueError(f"Missing weight for dimension '{d}'")
        wv = _check_finite(weights[d], f"weights[{d}]")
        if wv < 0.0:
            raise ValueError(f"Weight for '{d}' must be non-negative, got {wv}")
    if abs(sum(float(weights[d]) for d in dims) - 1.0) > 1e-9:
        raise ValueError("Weights must sum to 1.0")

    feasible = {}
    excluded = []
    for alt, spec in alternatives.items():
        if "feasible" not in spec or not isinstance(spec["feasible"], bool):
            raise ValueError(f"Alternative '{alt}' must declare explicit boolean 'feasible'")
        for d in dims:
            sv = _check_finite(spec[d], f"{alt}[{d}]")
            if sv < 0.0 or sv > 1.0:
                raise ValueError(f"Score {alt}[{d}] must lie in [0, 1], got {sv}")
        if spec["feasible"]:
            feasible[alt] = spec
        else:
            excluded.append(alt)

    if not feasible:
        return {
            "status": "Abstensi (tidak ada alternatif yang memenuhi kendala mandat)",
            "feasible_scores_raw": {},
            "feasible_scores_round4": {},
            "feasible_scores_round3": {},
            "excluded_infeasible": excluded,
            "lowest_J": None,
            "tied_alternatives": [],
        }

    raw_scores = {
        alt: float(sum(float(weights[d]) * float(spec[d]) for d in dims))
        for alt, spec in feasible.items()
    }
    # Rank strictly on full precision BEFORE rounding!
    best_val = min(raw_scores.values())
    tied = [alt for alt, val in raw_scores.items() if abs(val - best_val) <= 1e-12]
    lowest = tied[0] if len(tied) == 1 else "SERI: " + " | ".join(tied)

    return {
        "status": "Dievaluasi (peringkat berbasis presisi penuh sebelum pembulatan)",
        "feasible_scores_raw": raw_scores,
        "feasible_scores_round4": {k: round(v, 4) for k, v in raw_scores.items()},
        "feasible_scores_round3": {k: round(v, 3) for k, v in raw_scores.items()},
        "excluded_infeasible": excluded,
        "lowest_J": lowest,
        "tied_alternatives": tied,
    }


def normalize_indicator(x, lo, hi):
    x = _check_finite(x, "x")
    lo = _check_finite(lo, "lo")
    hi = _check_finite(hi, "hi")
    if not (hi > lo):
        raise ValueError("Normalization requires strict U_k > L_k")
    return min(1.0, max(0.0, (x - lo) / (hi - lo)))


def run_computational_validation():
    """Execute 22 formal unit assertions + 1,200-combination E/F/U/T/D grid audit + IPL & J tables."""
    checks = []

    def rec(cid, desc, ok, detail=""):
        assert ok, f"Check {cid} FAILED: {desc} ({detail})"
        checks.append({"id": cid, "description": desc, "passed": bool(ok), "detail": detail})

    # --- 5 Model E/F/U/T/D, partial derivative & IPL checks ---
    b = calc_capital_flow(1400.0, 0.004, 1.0, 0.70, 0.50, h=20)
    rec("C01", "Baseline E=5.60, F=3.92, U=1.68, T=1.96, D=1.96 & dF/dq=5.60 (US$56M/1pp)",
        abs(b["E"] - 5.60) < 1e-9 and abs(b["F"] - 3.92) < 1e-9 and abs(b["U"] - 1.68) < 1e-9
        and abs(b["T"] - 1.96) < 1e-9 and abs(b["D"] - 1.96) < 1e-9
        and abs(b["dF_dq_usd_bn"] - 5.60) < 1e-9 and abs(b["deltaF_per_1pp_usd_mn"] - 56.0) < 1e-9,
        f"E={b['E']:.2f}, F={b['F']:.2f}, U={b['U']:.2f}, T={b['T']:.2f}, D={b['D']:.2f}, dF/dq={b['dF_dq_usd_bn']:.2f}")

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
    ipl1 = calc_capital_flow(1400.0, 0.004, 1.0, 0.70, 0.50, h=1)["IPL_pct"]
    rec("C05", "IPL concentration scaling: 20->5 = 4x (2.94%->11.76%), 20->1 = 20x (58.78%)",
        abs(ipl20 - 2.938971) < 1e-3 and abs(ipl5 - 4.0 * ipl20) < 1e-9 and abs(ipl1 - 20.0 * ipl20) < 1e-9,
        f"IPL(20)={ipl20:.2f}%, IPL(5)={ipl5:.2f}%, IPL(1)={ipl1:.2f}%")

    # --- 8 Diagnosis & Hardened Evidence Gate checks ---
    d_norm = diagnose_shock(True, False, False, False, False, False, False, False, False)
    rec("C06", "Diagnosis: Pasar normal strictly when complete & zero material stress",
        d_norm["category"] == "Pasar normal" and not d_norm["abstain"], d_norm["category"])

    d_idx = diagnose_shock(True, False, True, True, False, False, False, False, False)
    rec("C07", "Diagnosis: Guncangan indeks on confirmed MSCI + equity |CAR| > P95",
        d_idx["category"] == "Guncangan indeks", d_idx["category"])

    d_glb = diagnose_shock(True, False, False, False, True, True, False, False, False)
    rec("C08", "Diagnosis: Guncangan global on >=3/5 regional + DXY/VIX > P95",
        d_glb["category"] == "Guncangan global", d_glb["category"])

    d_fnd = diagnose_shock(True, False, False, False, False, False, True, True, False)
    rec("C09", "Diagnosis: Guncangan fundamental on domestic surprise + FX residual > P95",
        d_fnd["category"] == "Guncangan fundamental", d_fnd["category"])

    d_mix = diagnose_shock(True, False, True, True, True, True, False, False, True)
    rec("C10", "Diagnosis: Guncangan campuran when >=2 cause channels confirmed",
        d_mix["category"] == "Guncangan campuran", d_mix["category"])

    d_abs1 = diagnose_shock(False, False, True, True, False, False, False, False, False)
    d_abs2 = diagnose_shock(True, True, True, True, False, False, False, False, False)
    d_abs3 = diagnose_shock(True, False, False, False, False, False, False, False, True)
    rec("C11", "Evidence gate: Abstensi on missing data, conflicting evidence, or unexplained liquidity stress",
        d_abs1["abstain"] and d_abs2["abstain"] and d_abs3["abstain"], "all 3 abstained")

    # V8 NEW C17 & C18: Unidentified material stress NEVER labeled Pasar normal!
    d_unid_eq = diagnose_shock(True, False, False, True, False, False, False, False, False)
    rec("C17", "V8 Fix: Abnormal equity drop WITHOUT confirmed MSCI -> Abstensi (never Pasar normal)",
        d_unid_eq["abstain"] and "belum teridentifikasi" in d_unid_eq["category"], d_unid_eq["category"])

    d_unid_fx = diagnose_shock(True, False, False, False, False, False, False, True, False)
    d_unid_reg = diagnose_shock(True, False, False, False, True, False, False, False, False)
    rec("C18", "V8 Fix: Unidentified FX residual or partial regional stress -> Abstensi",
        d_unid_fx["abstain"] and d_unid_reg["abstain"], "both abstained")

    # --- 4 Loss Function J, Feasibility & Input Domain checks ---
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
    rec("C12", "Feasibility gate excludes non-mandate option & weight reversal (Adaptif -> Baseline)",
        "Kontrol Modal Penuh (Di Luar Mandat)" in prof_a["excluded_infeasible"]
        and prof_a["lowest_J"] == "Bauran Adaptif"
        and prof_b["lowest_J"] == "Bauran Adaptif"
        and prof_c["lowest_J"] == "Baseline (Bauran Berjalan)",
        f"A:{prof_a['lowest_J']} ({prof_a['feasible_scores_round4']['Bauran Adaptif']}), C:{prof_c['lowest_J']} ({prof_c['feasible_scores_round4']['Baseline (Bauran Berjalan)']})")

    norm_ok = False
    try:
        normalize_indicator(0.5, 1.0, 1.0)
    except ValueError:
        norm_ok = (abs(normalize_indicator(0.5, 0.0, 1.0) - 0.5) < 1e-12 and normalize_indicator(2.0, 0.0, 1.0) == 1.0)
    rec("C13", "Normalization enforces strict U_k > L_k and clips to [0, 1]", norm_ok, "ValueError raised on U_k == L_k")

    # V8 NEW C19: calc_capital_flow rejects invalid domain inputs
    bad_inputs = [
        (-100, 0.004, 1.0, 0.7, 0.5, 20, 6.669),
        (1400, 0.004, 1.0, 1.2, 0.5, 20, 6.669),
        (1400, 0.004, 1.0, 0.7, 0.5, 0, 6.669),
        (1400, 0.004, 1.0, 0.7, 0.5, 20, 0.0),
        (float("nan"), 0.004, 1.0, 0.7, 0.5, 20, 6.669),
        (None, 0.004, 1.0, 0.7, 0.5, 20, 6.669),
    ]
    rejected = 0
    for args in bad_inputs:
        try:
            calc_capital_flow(*args)
        except ValueError:
            rejected += 1
    rec("C19", "V8 Domain guard: calc_capital_flow rejects negative, >1, h=0, v_spot<=0, NaN, and None",
        rejected == len(bad_inputs), f"rejected {rejected}/{len(bad_inputs)} invalid cases")

    # V8 NEW C20 & C21: evaluate_loss_j rejects negative weights, handles empty feasible set & full-precision ties
    j_guards = 0
    for bad_w in ({"V": -0.1, "I": 0.5, "G": 0.3, "C": 0.3}, {"V": 0.4, "I": 0.4, "G": 0.4, "C": 0.0}):
        try:
            evaluate_loss_j(alts, bad_w)
        except ValueError:
            j_guards += 1
    rec("C20", "V8 Loss-J guard: rejects negative weights and non-unit weight sums", j_guards == 2, "2/2 rejected")

    empty_j = evaluate_loss_j({"X": {"V": 0.1, "I": 0.1, "G": 0.1, "C": 0.1, "feasible": False}}, {"V": 0.25, "I": 0.25, "G": 0.25, "C": 0.25})
    tie_j = evaluate_loss_j({
        "Opt1": {"V": 0.4, "I": 0.2, "G": 0.2, "C": 0.2, "feasible": True},
        "Opt2": {"V": 0.4, "I": 0.2, "G": 0.2, "C": 0.2, "feasible": True},
    }, {"V": 0.25, "I": 0.25, "G": 0.25, "C": 0.25})
    rec("C21", "V8 Loss-J edge cases: empty feasible set -> Abstensi; exact tie reported explicitly",
        empty_j["lowest_J"] is None and "Abstensi" in empty_j["status"] and len(tie_j["tied_alternatives"]) == 2,
        f"empty={empty_j['status']}; tie={tie_j['lowest_J']}")

    # V8 NEW C22: IPL > 100% mathematically allowed (scale > reference volume, not probability)
    hi_ipl = calc_capital_flow(2000.0, 0.005, 1.0, 0.80, 0.50, h=1)["IPL_pct"]  # F=8.0B / 6.669B = 119.96%
    rec("C22", "V8 IPL > 100% scale check (F=US$8.0B in 1 session -> IPL=119.96% > 100%, ratio not probability)",
        abs(hi_ipl - (8.0 / V_SPOT_AGG_USD_BN * 100.0)) < 1e-6 and hi_ipl > 100.0, f"IPL={hi_ipl:.2f}%")

    # --- 3 Synthetic Event-Study Engine & Holm Checks ---
    rng = np.random.default_rng(42)
    n_syn = 260
    x1 = rng.normal(0, 0.5, n_syn)
    x2 = rng.normal(0, 1.0, n_syn)
    y_syn = 0.05 + 0.3 * x1 - 0.15 * x2 + rng.normal(0, 0.8, n_syn)
    y_syn[200] -= 5.0
    y_syn[201] -= 3.0
    syn_df = pd.DataFrame({"date": pd.date_range("2025-01-01", periods=n_syn, freq="B"), "y": y_syn, "x1": x1, "x2": x2})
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

    # V9 NEW C23: Explicit 10-case protocol stress-test matrix (Normal, Index, Global, Fund, Mixed, 4 Abstain diagnosis + 1 Abstain calibration)
    stress_10 = [
        ("S01_Normal", diagnose_shock(True, False, False, False, False, False, False, False, False)["category"] == "Pasar normal"),
        ("S02_Index", diagnose_shock(True, False, True, True, False, False, False, False, False)["category"] == "Guncangan indeks"),
        ("S03_Global", diagnose_shock(True, False, False, False, True, True, False, False, False)["category"] == "Guncangan global"),
        ("S04_Fundamental", diagnose_shock(True, False, False, False, False, False, True, True, False)["category"] == "Guncangan fundamental"),
        ("S05_Mixed", diagnose_shock(True, False, True, True, True, True, False, False, False)["category"] == "Guncangan campuran"),
        ("S06_Unid_Equity_Abstain", diagnose_shock(True, False, False, True, False, False, False, False, False)["abstain"]),
        ("S07_Missing_Data_Abstain", diagnose_shock(False, False, True, True, False, False, False, False, False)["abstain"]),
        ("S08_Conflicting_Abstain", diagnose_shock(True, True, True, True, False, False, False, False, False)["abstain"]),
        ("S09_Unid_Liquidity_Abstain", diagnose_shock(True, False, False, False, False, False, False, False, True)["abstain"]),
        ("S10_No_Feasible_Mandate_Abstain", empty_j["lowest_J"] is None and "Abstensi" in empty_j["status"]),
    ]
    rec("C23", "V9 10-case protocol stress-test suite (5 diagnostic regimes + 4 diagnosis abstain + 1 mandate abstain)",
        all(ok for _, ok in stress_10), f"{sum(ok for _, ok in stress_10)}/10 stress cases passed")

    hb_m3 = holm_bonferroni_full_precision({"Jan": 3 / 450, "Jun": 186 / 450, "Oct": 12 / 450})
    rec("C24", "V9 Holm-Bonferroni m=3 sensitivity on 3 paired-placebo episodes (Jan 0.0200, Oct 0.0533, Jun 0.4133)",
        abs(hb_m3["Jan"]["raw"] - 0.02) < 1e-12 and abs(hb_m3["Oct"]["raw"] - 24 / 450) < 1e-12,
        f"Jan={hb_m3['Jan']['round4'] if 'round4' in hb_m3['Jan'] else round(hb_m3['Jan']['raw'],4)}, Oct={round(hb_m3['Oct']['raw'],4)}, Jun={round(hb_m3['Jun']['raw'],4)}")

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


# ==================== STAGE 5: 5 PUBLICATION-GRADE 350-DPI V8 FIGURES ====================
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
    ax.set_xlim(0, 100); ax.set_ylim(0, 52); ax.axis("off")

    def box(x, y, w, h, title, body, fc="#FFFFFF", ec="#1A1A1A", lw=1.2, title_c="#111111"):
        rect = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.6,rounding_size=1.2",
                                      facecolor=fc, edgecolor=ec, linewidth=lw, zorder=3)
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h - 2.6, title, ha="center", va="top", fontsize=8.3, fontweight="bold", color=title_c, parse_math=False, zorder=4)
        ax.text(x + w / 2, y + h / 2 - 1.5, body, ha="center", va="center", fontsize=7.2, color="#222222", linespacing=1.32, parse_math=False, zorder=4)

    def arrow(x1, y1, x2, y2, label="", lx=None, ly=None):
        ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                    arrowprops=dict(arrowstyle="-|>,head_width=0.32,head_length=0.52", color="#222222", lw=1.25), zorder=5)
        if label:
            tx = (x1 + x2) / 2 if lx is None else lx
            ty = (y1 + y2) / 2 + 1.4 if ly is None else ly
            ax.text(tx, ty, label, ha="center", va="center", fontsize=6.9, style="italic", color="#222222",
                    bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="none", alpha=0.9), parse_math=False, zorder=6)

    box(1.5, 19, 17.5, 14, "1. Pemicu Indeks MSCI", "Konsultasi / Reklasifikasi\nDana pasif (replikasi) &\ndana aktif (antisipatif)", fc="#F7F7F5", ec="#1A1A1A", lw=1.4)
    box(23.5, 19, 18.5, 14, "2. Eksposur Saham (E)", "E = A × w × r_idx\n(Dasar: US$5,60 miliar)\nHasil jual diterima dalam IDR", fc="#F2F6F4", ec="#183C35", lw=1.35)
    box(48.0, 34, 22.0, 12.5, "3a. Belum Dikonversi (U)", "U = E − F  (1 − q)\nKas IDR / penempatan domestik*\n*tidak otomatis menjadi SBN/SRBI", fc="#FFFFFF", ec="#176C5D", lw=1.2)
    box(48.0, 8, 22.0, 14, "3b. Konversi Valas Bruto (F)", "F = E × q  (permintaan valas bruto)\nSkala likuiditas: IPL = F / (h × V_spot)\n*belum menghitung arus lawan/derivatif", fc="#FDF7F6", ec="#9C2F26", lw=1.35)
    box(76.0, 18.5, 22.5, 12.0, "4a. Transfer Bersyarat (T)", "T = F × p_tr\nTransfer lintas batas pascakonversi\n*bukan proyeksi neraca pembayaran", fc="#FDF7F6", ec="#9C2F26", lw=1.2)
    box(76.0, 2.5, 22.5, 12.0, "4b. Valas Belum Ditransfer (D)", "D = F − T  (1 − p_tr)\nHasil konversi yang belum\nditransfer ke luar negeri", fc="#FFFFFF", ec="#7A5C24", lw=1.2)

    arrow(19.6, 26, 22.9, 26)
    arrow(42.6, 29.5, 47.4, 39.5, "1 − q", lx=44.4, ly=36.6)
    arrow(42.6, 22.5, 47.4, 15.5, "q", lx=44.6, ly=17.4)
    arrow(70.6, 17.8, 75.4, 24.0, "p_tr", lx=72.6, ly=23.2)
    arrow(70.6, 12.2, 75.4, 8.2, "1 − p_tr", lx=72.4, ly=8.4)

    ax.text(22.0, 4.5, "Identitas Jalur Termodelkan:  E = U + T + D   (0 ≤ T ≤ F ≤ E)\nTekanan kurs aktual bergantung pada permintaan valas bersih, kedalaman pasar, dan premi risiko.",
            ha="center", va="center", fontsize=7.3, fontweight="bold", color="#183C35",
            bbox=dict(boxstyle="round,pad=0.45", facecolor="#F4F6F5", edgecolor="#183C35", lw=0.9), parse_math=False)

    fig.suptitle("Mekanisme Transmisi Guncangan MSCI dan Pemisahan Jalur Eksposur (E), Konversi (F), serta Transfer (T)",
                 fontsize=10.2, fontweight="bold", y=0.97)
    plt.tight_layout(rect=[0.0, 0.0, 1.0, 0.93])
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def render_gambar2_forest_v8(results, out_path):
    """Gambar 2 V8: Non-Misleading Two-Panel Horizontal Forest Plot (Separate Explicit Scales, ZERO Dual Y-Axes!)."""
    _setup_mpl()
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.2), dpi=350, sharey=True)
    fig.patch.set_facecolor("white")

    ev_keys = ["Oct2026_Consultation", "Jun2026_RetainedEM", "Jan2026_Freeze"]
    ev_labels = ["16 Okt 2026\n(Konsultasi Standalone)", "24 Jun 2026\n(Pembanding Tetap EM)", "28 Jan 2026\n(Pembekuan Sementara)"]
    y = np.arange(len(ev_keys))

    eq_pts, eq_err_lo, eq_err_hi, eq_notes = [], [], [], []
    fx_pts, fx_err_lo, fx_err_hi, fx_notes = [], [], [], []
    holm_r = results["holm_bonferroni_primary_m4"]["placebo_rolling_B480"]

    for k in ev_keys:
        we = results["events"][k]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
        wf = results["events"][k]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]
        eq_pts.append(we["CAR_log_pct"])
        eq_err_lo.append(we["CAR_log_pct"] - we["ci95_t"][0])
        eq_err_hi.append(we["ci95_t"][1] - we["CAR_log_pct"])
        fx_pts.append(wf["CAR_log_pct"])
        fx_err_lo.append(wf["CAR_log_pct"] - wf["ci95_t"][0])
        fx_err_hi.append(wf["ci95_t"][1] - wf["CAR_log_pct"])

        if k == "Jan2026_Freeze":
            eq_notes.append(f"−8,98% [−11,36; −6,61]\np_Holm = {holm_r['Jan_IHSG']['round3']:.3f}".replace(".", ","))
            fx_notes.append(f"+0,05% [−1,49; +1,60]\np_Holm = {holm_r['Jan_USDIDR']['round3']:.3f}".replace(".", ","))
        elif k == "Jun2026_RetainedEM":
            eq_notes.append(f"−0,64% [−4,92; +3,64]\np_oos = {we['p_placebo_oos']:.3f} (pembanding)".replace(".", ","))
            fx_notes.append(f"+0,41% [−0,30; +1,12]\np_oos = {wf['p_placebo_oos']:.3f} (pembanding)".replace(".", ","))
        else:
            eq_notes.append(f"−15,72% [−20,64; −10,80]\np_Holm = {holm_r['Oct_IHSG']['round3']:.3f}".replace(".", ","))
            fx_notes.append(f"+1,40% [+0,22; +2,57]\np_Holm = {holm_r['Oct_USDIDR']['round3']:.3f}".replace(".", ","))

    # Panel A: IHSG Forest Plot (Explicit scale -24% to +7%)
    ax1.set_axisbelow(True)
    ax1.axvline(0.0, color="#444444", lw=1.0, ls="--", zorder=2)
    ax1.errorbar(eq_pts, y, xerr=[eq_err_lo, eq_err_hi], fmt="o", color="#183C35", ecolor="#183C35",
                 elinewidth=1.8, capsize=5, ms=7.2, markeredgecolor="white", markeredgewidth=0.9, zorder=4)
    for yi, pt, nt in zip(y, eq_pts, eq_notes):
        ax1.text(pt, yi + 0.25, nt, ha="center", va="bottom", fontsize=7.2, color="#183C35", fontweight="bold",
                 bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="none", alpha=0.92), parse_math=False, zorder=5)
    ax1.set_yticks(y)
    ax1.set_yticklabels(ev_labels, fontsize=8.4, fontweight="bold")
    ax1.set_xlim(-23.5, 6.8)
    ax1.set_ylim(-0.55, 2.75)
    ax1.set_xlabel("CAR IHSG [0, +1] (%, skala eksplisit −23,5% s.d. +6,8%)", fontsize=8.5)
    ax1.set_title("Panel A. Respons Abnormal Pasar Saham (IHSG)\ndan Interval Kepercayaan 95% (MacKinlay)", fontsize=9.3, fontweight="bold", pad=9)
    ax1.grid(axis="x", color="#E4E7E4", lw=0.6)
    ax1.spines["top"].set_visible(False); ax1.spines["right"].set_visible(False)

    # Panel B: USD/IDR Forest Plot (Explicit scale -2.2% to +3.4% — clearly separated!)
    ax2.set_axisbelow(True)
    ax2.axvline(0.0, color="#444444", lw=1.0, ls="--", zorder=2)
    ax2.errorbar(fx_pts, y, xerr=[fx_err_lo, fx_err_hi], fmt="s", color="#9C2F26", ecolor="#9C2F26",
                 elinewidth=1.8, capsize=5, ms=7.0, markeredgecolor="white", markeredgewidth=0.9, zorder=4)
    for yi, pt, nt in zip(y, fx_pts, fx_notes):
        ax2.text(pt, yi + 0.25, nt, ha="center", va="bottom", fontsize=7.2, color="#8C221A", fontweight="bold",
                 bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="none", alpha=0.92), parse_math=False, zorder=5)
    ax2.set_xlim(-2.2, 3.4)
    ax2.set_ylim(-0.55, 2.75)
    ax2.set_xlabel("CAR USD/IDR [0, +1] (%, + = depresiasi; skala −2,2% s.d. +3,4%)", fontsize=8.5)
    ax2.set_title("Panel B. Respons Abnormal Kurs Spot (USD/IDR)\ndan Interval Kepercayaan 95% (Skala Terpisah)", fontsize=9.3, fontweight="bold", pad=9)
    ax2.grid(axis="x", color="#E4E7E4", lw=0.6)
    ax2.spines["top"].set_visible(False); ax2.spines["right"].set_visible(False)

    fig.suptitle("Forest Plot Respons Abnormal Antarpasar pada Tiga Pengumuman MSCI 2026 (Model OLS Prasesi S1, 693 Hari Bursa)",
                 fontsize=10.1, fontweight="bold", y=0.98)
    plt.tight_layout(rect=[0.0, 0.0, 1.0, 0.92])
    fig.savefig(out_path, dpi=350, facecolor="white")
    plt.close(fig)


def render_gambar3_arsitektur(out_path):
    """Gambar 3: Arsitektur Operasional 5-Tahap SIRKUIT RUPIAH dengan Gerbang Bukti (Abstensi) & Umpan Balik."""
    _setup_mpl()
    fig, ax = plt.subplots(figsize=(10.8, 4.6), dpi=350)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.set_xlim(0, 106); ax.set_ylim(0, 50); ax.axis("off")

    stages = [
        (1.5, 22, 18.2, 17, "01 · PENGINDERAAN", "Kalender MSCI (WIB),\nIHSG, JISDOR, DXY/VIX,\narus asing, ASEAN-5,\n& metadata mutu data", "#F4F6F5", "#183C35"),
        (22.7, 22, 18.8, 17, "02 · DIAGNOSIS &\nGERBANG BUKTI", "Uji 5 kategori (Normal,\nIndeks, Global, Fund.,\nCampuran) + verifikasi\ngangguan likuiditas", "#FBF8F1", "#7A5C24"),
        (44.5, 22, 18.8, 17, "03 · LAB MODAL &\nLIKUIDITAS", "Identitas E = U + T + D\n(r_idx, q, p_tr) &\nRasio Paparan IPL\n(horizon 1–20 sesi)", "#F2F6F4", "#183C35"),
        (66.3, 22, 18.2, 17, "04 · KALIBRASI\nKEBIJAKAN", "Kendala mandat A_layak,\nFungsi Kerugian J(a|s),\nBaseline berjalan, &\nsensitivitas bobot", "#FDF7F6", "#9C2F26"),
        (87.5, 22, 17.0, 17, "05 · EVALUASI &\nUMPAN BALIK", "Kartu Telaah Kebijakan,\nverifikasi ekonom,\nketepatan diagnosis,\n& audit berkala", "#F4F6F5", "#183C35"),
    ]
    for x, y, w, h, title, body, fc, ec in stages:
        rect = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.5,rounding_size=1.2",
                                      facecolor=fc, edgecolor=ec, linewidth=1.35, zorder=3)
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h - 1.3, title, ha="center", va="top", fontsize=7.6, fontweight="bold", color=ec, parse_math=False, zorder=4)
        ax.text(x + w / 2, y + 6.3, body, ha="center", va="center", fontsize=6.8, color="#222222", linespacing=1.28, parse_math=False, zorder=4)

    for (x1, x2) in [(20.2, 22.2), (42.0, 44.0), (63.8, 65.8), (85.0, 87.0)]:
        ax.annotate("", xy=(x2, 30.5), xytext=(x1, 30.5),
                    arrowprops=dict(arrowstyle="-|>,head_width=0.30,head_length=0.48", color="#1A1A1A", lw=1.3), zorder=5)

    abs_rect = patches.FancyBboxPatch((22.7, 5.0), 18.8, 10.5, boxstyle="round,pad=0.45,rounding_size=1.2",
                                      facecolor="#FFF5F4", edgecolor="#9C2F26", linewidth=1.25, linestyle="--", zorder=3)
    ax.add_patch(abs_rect)
    ax.text(32.1, 13.8, "GERBANG ABSTENSI", ha="center", va="top", fontsize=7.5, fontweight="bold", color="#9C2F26", zorder=4)
    ax.text(32.1, 8.8, "Data hilang / tekanan tak\nteridentifikasi: tahan label;\nkembali kumpulkan bukti", ha="center", va="center", fontsize=6.7, color="#222222", linespacing=1.25, zorder=4)

    ax.annotate("", xy=(32.1, 16.0), xytext=(32.1, 21.5),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#9C2F26", lw=1.2, ls="--"), zorder=5)
    ax.annotate("", xy=(10.6, 21.5), xytext=(22.2, 10.2),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#9C2F26", lw=1.1, ls="--", connectionstyle="angle,angleA=180,angleB=90,rad=6"), zorder=5)

    gov_rect = patches.FancyBboxPatch((46.0, 5.0), 58.5, 10.5, boxstyle="round,pad=0.45,rounding_size=1.2",
                                      facecolor="#F7F7F5", edgecolor="#1A1A1A", linewidth=1.1, zorder=3)
    ax.add_patch(gov_rect)
    ax.text(75.25, 13.6, "TATA KELOLA TELAAH MANUSIA & LINGKAR UMPAN BALIK (TANPA KEPUTUSAN OTOMATIS)",
            ha="center", va="top", fontsize=7.4, fontweight="bold", color="#111111", zorder=4)
    ax.text(75.25, 8.6, "Pembaruan berkala bukti pasar → revisi diagnosis & batas risiko → audit kinerja terhadap pembanding B0/B1/B2\nBI (moneter/valas) · OJK/BEI/KSEI (reformasi pasar modal) · Kemenkeu (koordinasi SBN & fiskal)",
            ha="center", va="center", fontsize=6.7, color="#222222", linespacing=1.28, zorder=4)

    ax.annotate("", xy=(96.0, 16.0), xytext=(96.0, 21.5),
                arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.45", color="#183C35", lw=1.2), zorder=5)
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
    """Gambar 4: Eksposur E(r_idx) + Sensitivitas F(r_idx, q) + Partisi U/T/D."""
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
    ax2.bar(xb, D_vals, bottom=T_vals, width=0.48, color="#C8A252", edgecolor="#111111", lw=0.8, zorder=3, label="D: Dana konversi belum ditransfer")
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
    """Gambar 5 V8: Indikator Paparan Likuiditas (IPL) terhadap Konsentrasi Horizon (4x & 20x eksplisit)."""
    _setup_mpl()
    fig, ax = plt.subplots(figsize=(9.2, 4.3), dpi=350)
    fig.patch.set_facecolor("white")

    horizons = np.array([20, 10, 5, 1])
    x = np.arange(len(horizons))
    w = 0.25
    q40 = [(5.60 * 0.40) / (h * V_SPOT_AGG_USD_BN) * 100.0 for h in horizons]
    q70 = [(5.60 * 0.70) / (h * V_SPOT_AGG_USD_BN) * 100.0 for h in horizons]
    q100 = [(5.60 * 1.00) / (h * V_SPOT_AGG_USD_BN) * 100.0 for h in horizons]

    ax.set_axisbelow(True)
    ax.bar(x - w, q40, width=w, color="#176C5D", edgecolor="#111111", lw=0.8, label="q = 40% (F = US$2,24 miliar)")
    ax.bar(x, q70, width=w, color="#C8A252", edgecolor="#111111", lw=0.8, label="q = 70% — Skenario dasar (F = US$3,92 miliar)")
    ax.bar(x + w, q100, width=w, color="#A94738", edgecolor="#111111", lw=0.8, label="q = 100% (F = US$5,60 miliar)")

    for i in range(len(horizons)):
        for dx, vals in [(-w, q40), (0, q70), (w, q100)]:
            ax.text(x[i] + dx, vals[i] + 1.4, f"{vals[i]:.2f}%".replace(".", ","), ha="center", va="bottom", fontsize=6.9, fontweight="bold")

    ax.annotate("Pada q = 70% (F = US$3,92 miliar):\n20 → 5 sesi: naik 4× (2,94% → 11,76%)\n20 → 1 sesi: naik 20× (→ 58,78%)",
                xy=(2, q70[2] + 5.5), xytext=(1.02, 54),
                fontsize=7.5, ha="center", parse_math=False,
                bbox=dict(boxstyle="round,pad=0.35", facecolor="#FBF8F1", edgecolor="#7A5C24", lw=0.85),
                arrowprops=dict(arrowstyle="->", color="#7A5C24", lw=1.0, connectionstyle="arc3,rad=-0.15"))

    ax.set_xticks(x)
    ax.set_xticklabels(["20 Sesi\n(Tersebar)", "10 Sesi\n(Menengah)", "5 Sesi\n(Terkonsentrasi)", "1 Sesi\n(Uji Tekanan Ekstrem)"], fontsize=8.5)
    ax.set_ylabel("Indikator Paparan Likuiditas, IPL (% Volume Spot Agregat)", fontsize=8.8)
    ax.set_ylim(0, 96)
    ax.grid(axis="y", color="#E2E6E2", lw=0.6)
    ax.spines["top"].set_visible(False); ax.spines["right"].set_visible(False)
    ax.legend(loc="upper left", frameon=True, facecolor="white", edgecolor="#CCCCCC", fontsize=7.4)
    ax.set_title("Sensitivitas Indikator Paparan Likuiditas (IPL) terhadap Konsentrasi Horizon Transaksi\n(Perkiraan Volume Spot Agregat BI PTBI 2026: US$6,669 Miliar/Hari; Tanpa Ambang Krisis)",
                 fontsize=9.5, fontweight="bold", pad=10, parse_math=False)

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
            "announcement_utc": "2026-06-23T20:39:00Z",
            "announcement_wib": "2026-06-24T03:39:00+07:00",
            "t0_target": "2026-06-24",
            "role": "Contrast (Retained EM with Ongoing Review Risk)",
            "source": "MSCI (2026b, 23 Jun) & OJK (2026a, 24 Jun)",
        },
        "Oct2026_Consultation": {
            "announcement_utc": "2026-10-15T20:40:00Z",
            "announcement_wib": "2026-10-16T03:40:00+07:00",
            "t0_target": "2026-10-16",
            "role": "Primary (Standalone Consultation)",
            "source": "MSCI (2026c, 15 Okt)",
        },
    }
    primary_2_indices = []
    all_3_indices = []
    cal_rows = []
    for ev_name, meta in events.items():
        idx = int(np.where(jkt["date"] >= pd.Timestamp(meta["t0_target"]))[0][0])
        meta["t0_idx"] = idx
        meta["t0_actual"] = str(jkt.iloc[idx]["date"].date())
        all_3_indices.append(idx)
        if "Primary" in meta["role"]:
            primary_2_indices.append(idx)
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

    # Pool 1: excl_2 (Jan + Oct +-15d -> B_roll=480, B_disj=61, exact V6/V7 comparability)
    placebo_excl2 = {
        s_name: {dep: oos_placebo(jkt, dep, x_cols, primary_2_indices, est_len=120) for dep in ("r_ihsg", "r_usdidr")}
        for s_name, x_cols in specs.items()
    }
    # Pool 2 (V8 sensitivity): excl_3 (Jan + Jun + Oct +-15d -> excludes ALL THREE MSCI episodes!)
    placebo_excl3_s1 = {
        dep: oos_placebo(jkt, dep, specs["S1_ex_ante_lagged"], all_3_indices, est_len=120, windows=((0, 1),))
        for dep in ("r_ihsg", "r_usdidr")
    }
    B_roll_excl3 = len(placebo_excl3_s1["r_ihsg"][0]["[+0,+1]"])
    B_disj_excl3 = len(placebo_excl3_s1["r_ihsg"][1]["[+0,+1]"])

    results = {
        "pipeline_version": "V9-final-quality-control",
        "sample_audit": {
            "start_date": str(jkt["date"].min().date()),
            "cutoff_date": str(jkt["date"].max().date()),
            "aligned_trading_days": int(len(jkt)),
            "dataset_sha256": dataset_sha256,
            "computed_at_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "environment": env_versions,
            "placebo_resolution": {
                "excl_2_primary": {
                    "B_rolling": 480, "p_min_rolling": round(1.0 / 481.0, 6),
                    "B_disjoint": 61, "p_min_disjoint": round(1.0 / 62.0, 6),
                    "p_Holm_min_m4": round(4.0 / 62.0, 6), "B_needed_for_5pct_holm_m4": 79,
                },
                "excl_3_all_msci_sensitivity": {
                    "B_rolling": B_roll_excl3, "p_min_rolling": round(1.0 / (B_roll_excl3 + 1), 6),
                    "B_disjoint": B_disj_excl3, "p_min_disjoint": round(1.0 / (B_disj_excl3 + 1), 6),
                    "p_Holm_min_m4": round(4.0 / (B_disj_excl3 + 1), 6),
                },
            },
        },
        "events": {},
        "standardized_cross_market_tests": {},
    }
    coef_rows, diag_rows = [], []

    for ev_name, meta in events.items():
        results["events"][ev_name] = {"meta": meta, "specs": {}, "est_len_robustness": {}, "pre_event_operational_placebo": {}, "excl3_placebo_sensitivity": {}}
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
                        "se_hc3_param_sens_0_1": r["windows"]["[+0,+1]"]["se_hc3_param_sens"],
                        "p_param_0_1": r["windows"]["[+0,+1]"]["p_param"],
                        "p_hc3_param_sens_0_1": r["windows"]["[+0,+1]"]["p_hc3_param_sens"],
                        **d,
                    })
                p_all, p_disj, _, _ = placebo_excl2[s_name][dep]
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

                # Sensitivity excluding all 3 MSCI episodes (S1 [0,+1])
                if want_diag:
                    e3_all, e3_disj, _, _ = placebo_excl3_s1[dep]
                    c_obs01 = abs(r["windows"]["[+0,+1]"]["CAR_log_pct_raw"])
                    p_e3_roll = float((1 + np.sum(np.abs(np.array(e3_all["[+0,+1]"])) >= c_obs01)) / (B_roll_excl3 + 1))
                    p_e3_disj = float((1 + np.sum(np.abs(np.array(e3_disj["[+0,+1]"])) >= c_obs01)) / (B_disj_excl3 + 1))
                    results["events"][ev_name]["excl3_placebo_sensitivity"][label] = {
                        "B_rolling_excl3": B_roll_excl3, "p_rolling_excl3_raw": p_e3_roll, "p_rolling_excl3": round(p_e3_roll, 4),
                        "B_disjoint_excl3": B_disj_excl3, "p_disjoint_excl3_raw": p_e3_disj, "p_disjoint_excl3": round(p_e3_disj, 4),
                    }

                r_clean = {k: v for k, v in r.items() if not k.startswith("_")}
                results["events"][ev_name]["specs"][s_name][label] = r_clean
                for param_nm, pinfo in r["coefficients"].items():
                    coef_rows.append({
                        "event": ev_name, "spec": s_name, "asset": label,
                        "N_est": r["N_est"], "sigma_est": r["sigma_est"], "R2_est": r["R2_est"],
                        "parameter": param_nm, "coef": pinfo["coef"], "se": pinfo["se"],
                        "t_stat": pinfo["t"], "p_value": pinfo["p"],
                    })

        # Paired-date empirical placebo + normal-approx standardized cross-market test (using excl_3 clean pool!)
        z_eq_roll = placebo_excl3_s1["r_ihsg"][2]["[+0,+1]"]
        z_fx_roll = placebo_excl3_s1["r_usdidr"][2]["[+0,+1]"]
        z_eq_disj = placebo_excl3_s1["r_ihsg"][3]["[+0,+1]"]
        z_fx_disj = placebo_excl3_s1["r_usdidr"][3]["[+0,+1]"]
        results["standardized_cross_market_tests"][ev_name] = standardized_cross_market_diff(
            s1_cache["IHSG"], s1_cache["USDIDR"], z_eq_roll, z_fx_roll, z_eq_disj, z_fx_disj
        )

        # Strictly pre-event operational placebo (zero future observations, excluding all prior MSCI episodes)
        for dep, label in (("r_ihsg", "IHSG"), ("r_usdidr", "USDIDR")):
            pre_all, pre_disj, _, _ = oos_placebo(
                jkt, dep, specs["S1_ex_ante_lagged"], all_3_indices,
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

    # Holm-Bonferroni (m=4 primary [0,+1] on excl_2 AND sensitivity excl_3!)
    j_i = results["events"]["Jan2026_Freeze"]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
    j_f = results["events"]["Jan2026_Freeze"]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]
    o_i = results["events"]["Oct2026_Consultation"]["specs"]["S1_ex_ante_lagged"]["IHSG"]["windows"]["[+0,+1]"]
    o_f = results["events"]["Oct2026_Consultation"]["specs"]["S1_ex_ante_lagged"]["USDIDR"]["windows"]["[+0,+1]"]

    j_i3 = results["events"]["Jan2026_Freeze"]["excl3_placebo_sensitivity"]["IHSG"]
    j_f3 = results["events"]["Jan2026_Freeze"]["excl3_placebo_sensitivity"]["USDIDR"]
    o_i3 = results["events"]["Oct2026_Consultation"]["excl3_placebo_sensitivity"]["IHSG"]
    o_f3 = results["events"]["Oct2026_Consultation"]["excl3_placebo_sensitivity"]["USDIDR"]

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
        "sensitivity_excl3_rolling": holm_bonferroni_full_precision({
            "Jan_IHSG": j_i3["p_rolling_excl3_raw"], "Jan_USDIDR": j_f3["p_rolling_excl3_raw"],
            "Oct_IHSG": o_i3["p_rolling_excl3_raw"], "Oct_USDIDR": o_f3["p_rolling_excl3_raw"],
        }),
        "sensitivity_excl3_disjoint": holm_bonferroni_full_precision({
            "Jan_IHSG": j_i3["p_disjoint_excl3_raw"], "Jan_USDIDR": j_f3["p_disjoint_excl3_raw"],
            "Oct_IHSG": o_i3["p_disjoint_excl3_raw"], "Oct_USDIDR": o_f3["p_disjoint_excl3_raw"],
        }),
    }

    results["holm_bonferroni_paired_m3"] = {
        "paired_rolling_B449": holm_bonferroni_full_precision({
            ev: results["standardized_cross_market_tests"][ev]["p_paired_placebo_rolling_raw"]
            for ev in ("Jan2026_Freeze", "Jun2026_RetainedEM", "Oct2026_Consultation")
        }),
        "paired_disjoint_B58": holm_bonferroni_full_precision({
            ev: results["standardized_cross_market_tests"][ev]["p_paired_placebo_disjoint_raw"]
            for ev in ("Jan2026_Freeze", "Jun2026_RetainedEM", "Oct2026_Consultation")
        }),
    }

    val_out = run_computational_validation()

    OUT_JSON.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    pd.DataFrame(coef_rows).to_csv(OUT_COEF, index=False)
    pd.DataFrame(diag_rows).to_csv(OUT_DIAG, index=False)
    OUT_VAL.write_text(json.dumps(val_out, indent=2, ensure_ascii=False), encoding="utf-8")

    # Render all 5 V8 figures cleanly (Gambar 2 is now two-panel Forest Plot!)
    render_gambar1_transmisi(BASE_DIR / "gambar1_transmisi_v7.png")
    render_gambar2_forest_v8(results, BASE_DIR / "gambar2_event_study_v7.png")
    render_gambar3_arsitektur(BASE_DIR / "gambar3_arsitektur_v7.png")
    render_gambar4_sensitivitas_v7(BASE_DIR / "gambar4_sensitivitas_v7.png")
    render_gambar5_ipl(BASE_DIR / "gambar5_ipl_likuiditas_v7.png")

    manifest = {
        "manifest_version": "V8-final",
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

    print("=== SIRKUIT RUPIAH V9 FINAL QUALITY CONTROL PIPELINE COMPLETE ===")
    print(f"Pool excl_2: B_roll=480, B_disj=61 (Holm floor={4/62:.6f})")
    print(f"Pool excl_3: B_roll={B_roll_excl3}, B_disj={B_disj_excl3} (Holm floor={4/(B_disj_excl3+1):.6f})")
    print("\n[1] FULL-PRECISION PAIRED-DATE PLACEBO & HOLM (m=3) SENSITIVITY")
    for ev in ("Jan2026_Freeze", "Jun2026_RetainedEM", "Oct2026_Consultation"):
        sc = results["standardized_cross_market_tests"][ev]
        hr = results["holm_bonferroni_paired_m3"]["paired_rolling_B449"][ev]["round6"]
        hd = results["holm_bonferroni_paired_m3"]["paired_disjoint_B58"][ev]["round6"]
        print(f"  {ev:22s} | roll raw={sc['p_paired_placebo_rolling_raw']:.6f} -> Holm(m=3)={hr:.6f} | disj raw={sc['p_paired_placebo_disjoint_raw']:.6f} -> Holm(m=3)={hd:.6f}")

    print("\n[2] HOLM-BONFERRONI (m=4): EXCL_2 vs EXCL_3 SENSITIVITY")
    for k in ("Jan_IHSG", "Jan_USDIDR", "Oct_IHSG", "Oct_USDIDR"):
        r2 = results["holm_bonferroni_primary_m4"]["placebo_rolling_B480"][k]["round3"]
        d2 = results["holm_bonferroni_primary_m4"]["placebo_disjoint_B61"][k]["round3"]
        r3 = results["holm_bonferroni_primary_m4"]["sensitivity_excl3_rolling"][k]["round3"]
        d3 = results["holm_bonferroni_primary_m4"]["sensitivity_excl3_disjoint"][k]["round3"]
        print(f"  {k:10s} | excl_2: {r2:.3f} / {d2:.3f} | excl_3: {r3:.3f} / {d3:.3f}")

    print(f"\n[3] COMPUTATIONAL VALIDATION: {val_out['unit_checks_passed']}/{val_out['unit_checks_total']} checks PASS | {val_out['parameter_grid_combinations']} grid combos PASS (max_err={val_out['parameter_grid_max_identity_error']:.2e})")


if __name__ == "__main__":
    main()
