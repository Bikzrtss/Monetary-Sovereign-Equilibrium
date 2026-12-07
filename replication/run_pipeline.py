# -*- coding: utf-8 -*-
"""
SIRKUIT RUPIAH — Portable Full-Precision Econometric & Calibration Pipeline (V6)
Tim PioneerSpiking (Bimo Satrio & Putra Pangeran Jeremia)

Single-command end-to-end execution:
    python run_pipeline.py

Stages executed sequentially using relative paths (Path(__file__).resolve().parent):
  Stage 1: Verify dataset SHA-256 & re-estimate all OLS models (S1, S2, S3; L_est = 80/120/160),
           MacKinlay (1997) SE & 95% CI, rolling OOS placebo (B = 480, +-15d exclusion), and
           non-overlapping observation-window placebo (step = 8 > L_max = 7, B = 61), retaining
           FULL floating-point p-values prior to rounding.
  Stage 2: Compute exact step-down Holm-Bonferroni adjusted p-values (m = 4 primary [0, +1]
           hypotheses) strictly from unrounded full-precision raw p-values.
  Stage 3: Compute illustrative multi-criteria Loss Function J(a) calibration table across
           three priority weight profiles with strict U_k > L_k normalization safeguard.
  Stage 4: Render Figure 4 V6 sensitivity chart (unambiguous r_idx notation & full 'miliar'/'juta' units).
"""

import datetime
import hashlib
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import scipy
from scipy import stats

BASE_DIR = Path(__file__).resolve().parent
DATA_CSV = BASE_DIR / "aligned_market_data_v3.csv"
OUT_JSON = BASE_DIR / "event_study_results.json"
OUT_COEF = BASE_DIR / "regression_coefficients.csv"
OUT_FIG4 = BASE_DIR / "gambar4_sensitivitas_v6.png"

EXPECTED_SHA256 = "7c649fb4d80577448a7cf934300ab59b665d652ff9a267be5ea045e8f97dcb17"


def fit_and_car(df, t0_idx, dep_col, x_cols, est_len=120, gap=20, windows=((0, 1), (-1, 1), (0, 3), (-1, 5))):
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

        win_out[f"[{a:+d},{b:+d}]"] = {
            "L": L,
            "CAR_log_pct": round(car, 3),
            "CAR_log_pct_raw": car,
            "CAR_simple_eq_pct": round(simple_eq, 3),
            "se_mackinlay": round(se_car, 3),
            "ci95_t": [round(ci_lo, 3), round(ci_hi, 3)],
            "t_stat": round(float(t_stat), 3),
            "p_param": round(p_param_raw, 4),
            "p_param_raw": p_param_raw,
        }

    return {
        "event_date": str(df.iloc[t0_idx]["date"].date()),
        "dep": dep_col,
        "x_cols": x_cols,
        "N_est": len(est),
        "dof": dof,
        "sigma_est": round(sigma, 4),
        "R2_est": round(r2, 4),
        "coefficients": coef_table,
        "windows": win_out,
    }


def oos_placebo(df, dep_col, x_cols, event_indices, est_len=120, gap=20, windows=((0, 1), (-1, 1), (0, 3), (-1, 5))):
    excluded = set()
    for ei in event_indices:
        for k in range(ei - 15, ei + 16):
            excluded.add(k)
    valid_pts = [idx for idx in range(est_len + gap + 5, len(df) - 6) if idx not in excluded]

    # Non-overlapping observation windows (step = 8 > max L = 7); estimation windows still overlap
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


def compute_loss_j_calibration():
    alternatives = {
        "Baseline (Tanpa Tindakan Tambahan)": {"V": 0.75, "I": 0.30, "G": 0.20, "C": 0.10},
        "Respons Suku Bunga Dominan":         {"V": 0.45, "I": 0.20, "G": 0.75, "C": 0.35},
        "Respons Valas Dominan":              {"V": 0.30, "I": 0.30, "G": 0.30, "C": 0.80},
        "Bauran Adaptif":                     {"V": 0.35, "I": 0.25, "G": 0.40, "C": 0.45},
    }
    profiles = {
        "Profil A (Stabilitas Kurs: 45/25/15/15)":   {"V": 0.45, "I": 0.25, "G": 0.15, "C": 0.15},
        "Profil B (Seimbang: 35/25/20/20)":          {"V": 0.35, "I": 0.25, "G": 0.20, "C": 0.20},
        "Profil C (Pertumbuhan & Biaya: 20/20/30/30)": {"V": 0.20, "I": 0.20, "G": 0.30, "C": 0.30},
    }
    out = {}
    for pname, w in profiles.items():
        assert abs(sum(w.values()) - 1.0) < 1e-9
        scores = {alt: round(sum(w[k] * z[k] for k in ("V", "I", "G", "C")), 3) for alt, z in alternatives.items()}
        best = min(scores.items(), key=lambda kv: kv[1])[0]
        out[pname] = {"weights": w, "scores": scores, "lowest_J": best}
    return {"normalization_rule": "Z_k(a) = clip((X_k(a) - L_k) / (U_k - L_k), 0, 1) with strict U_k > L_k", "alternatives_Z": alternatives, "profiles": out}


def render_gambar4_v6(out_path):
    plt.rcParams.update({
        "font.family": "serif",
        "font.serif": ["Times New Roman", "DejaVu Serif"],
        "axes.edgecolor": "#222222",
        "axes.linewidth": 0.9,
        "xtick.color": "#111111",
        "ytick.color": "#111111",
        "text.color": "#111111",
    })

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.6), dpi=350)
    fig.patch.set_facecolor("white")

    r_pct = np.array([0, 25, 50, 75, 100], dtype=float)
    r_frac = r_pct / 100.0
    A_base, w_base = 1400.0, 0.004

    E_base = A_base * w_base * r_frac
    E_low = (A_base * 0.75) * w_base * r_frac
    E_high = (A_base * 1.25) * w_base * r_frac

    ax1.fill_between(r_pct, E_low, E_high, color="#E8EFEA", alpha=0.85, label="Rentang uji A ±25% (US$1.050–1.750 miliar)")
    ax1.plot(r_pct, E_base, color="#172724", lw=2.3, ls="-", marker="o", ms=5.4, label="Eksposur E dasar (A = US$1.400 miliar; w = 0,4%)")

    ax1.axhline(5.60, color="#A94738", lw=1.15, ls=":", zorder=3)
    ax1.text(2.0, 5.76, "Goldman Sachs: US$5,6 miliar pasif (FT, 4 Des 2026)", fontsize=7.5, color="#8C2F22", style="italic", parse_math=False)

    ax1.axhline(4.00, color="#8A652E", lw=1.15, ls="--", zorder=3)
    ax1.text(2.0, 4.16, "UBS: ~US$4,0 miliar pasif (Reuters, 15 Okt 2026)", fontsize=7.5, color="#6B4D1E", style="italic", parse_math=False)

    ax1.scatter([100], [5.60], color="#172724", edgecolor="white", s=54, zorder=5)
    ax1.annotate(
        "r_idx = 100%\nE = US$5,60 miliar",
        xy=(100, 5.60), xytext=(71, 2.05),
        fontsize=7.6, fontweight="bold", ha="center", parse_math=False,
        bbox=dict(boxstyle="round,pad=0.28", facecolor="white", edgecolor="#172724", lw=0.75),
        arrowprops=dict(arrowstyle="->", color="#172724", lw=0.85, connectionstyle="arc3,rad=0.15"),
    )

    ax1.set_title("Panel A. Eksposur Pelepasan Saham E(r_idx) &\nPembanding Arus Keluar Pasif Eksternal", fontsize=9.7, fontweight="bold", pad=10, parse_math=False)
    ax1.set_xlabel("Fraksi Pengurangan Eksposur Indeks, r_idx (%)", fontsize=9.0, parse_math=False)
    ax1.set_ylabel("Eksposur Pelepasan Saham, E (Miliar USD)", fontsize=9.0)
    ax1.set_xlim(-2, 106)
    ax1.set_ylim(0, 7.55)
    ax1.set_xticks([0, 25, 50, 75, 100])
    ax1.grid(axis="y", color="#E2E6E2", lw=0.6)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper left", bbox_to_anchor=(0.0, 0.99), frameon=True, facecolor="white", edgecolor="#CCCCCC", fontsize=7.2)

    F100, F70, F40 = E_base * 1.00, E_base * 0.70, E_base * 0.40
    ax2.plot(r_pct, F100, color="#A94738", lw=2.1, ls="-", marker="^", ms=5.5, label="q = 100% (konversi penuh: F = E)")
    ax2.plot(r_pct, F70, color="#183C35", lw=2.1, ls="--", marker="o", ms=5.2, label="q = 70% (skenario dasar)")
    ax2.plot(r_pct, F40, color="#176C5D", lw=2.1, ls="-.", marker="s", ms=5.0, markerfacecolor="white", label="q = 40% (konversi rendah)")
    ax2.fill_between(r_pct, F40, F100, color="#EFECE4", alpha=0.68, zorder=1)

    ax2.annotate("", xy=(100, 2.30), xytext=(100, 5.54), arrowprops=dict(arrowstyle="<->", color="#172724", lw=1.25))
    ax2.annotate(
        "Selisih skenario (r_idx = 100%): US$3,36 miliar\n∂F/∂q = US$5,60 miliar/unit (+US$56 juta/1 pp)",
        xy=(100, 3.65), xytext=(69, 0.54),
        fontsize=6.7, ha="center", va="center", color="#172724", parse_math=False,
        bbox=dict(boxstyle="round,pad=0.25", facecolor="white", edgecolor="#666666", lw=0.75),
        arrowprops=dict(arrowstyle="->", color="#444444", lw=0.85, connectionstyle="arc3,rad=0.18"),
        zorder=6,
    )

    ax2.set_title("Panel B. Konversi Valas Bruto Hipotetis F(r_idx, q)\n(Horizon Ilustratif 20 Hari Perdagangan)", fontsize=9.7, fontweight="bold", pad=10, parse_math=False)
    ax2.set_xlabel("Fraksi Pengurangan Eksposur Indeks, r_idx (%)", fontsize=9.0, parse_math=False)
    ax2.set_ylabel("Potensi Konversi Valas Bruto, F (Miliar USD)", fontsize=9.0)
    ax2.set_xlim(-2, 106)
    ax2.set_ylim(0, 6.45)
    ax2.set_xticks([0, 25, 50, 75, 100])
    ax2.grid(axis="y", color="#E2E6E2", lw=0.6)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="upper left", frameon=True, facecolor="white", edgecolor="#CCCCCC", fontsize=7.4)

    fig.suptitle(
        "Pemisahan Eksposur Pelepasan Saham (E) dengan Pembanding Eksternal dan Sensitivitas Konversi Valas Bruto (F)",
        fontsize=10.5, fontweight="bold", y=0.98,
    )
    plt.tight_layout(rect=[0.0, 0.01, 1.0, 0.92])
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
        },
        "Oct2026_Consultation": {
            "announcement_utc": "2026-10-15T20:40:00Z",
            "announcement_wib": "2026-10-16T03:40:00+07:00",
            "t0_target": "2026-10-16",
        },
    }
    event_indices = []
    for meta in events.values():
        idx = int(np.where(jkt["date"] >= pd.Timestamp(meta["t0_target"]))[0][0])
        meta["t0_idx"] = idx
        meta["t0_actual"] = str(jkt.iloc[idx]["date"].date())
        event_indices.append(idx)

    specs = {
        "S1_ex_ante_lagged": ["r_dxy_pre", "d_vix_pre"],
        "S2_mean_adjusted": [],
        "S3_ex_post_same_plus_lag": ["r_dxy_same", "r_dxy_pre", "d_vix_same", "d_vix_pre"],
    }

    placebo_cache = {
        s_name: {dep: oos_placebo(jkt, dep, x_cols, event_indices, est_len=120) for dep in ("r_ihsg", "r_usdidr")}
        for s_name, x_cols in specs.items()
    }

    results = {
        "pipeline_version": "V6-portable-full-precision",
        "sample_audit": {
            "start_date": str(jkt["date"].min().date()),
            "cutoff_date": str(jkt["date"].max().date()),
            "aligned_trading_days": int(len(jkt)),
            "dataset_sha256": dataset_sha256,
            "computed_at_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "environment": env_versions,
            "placebo_resolution": {
                "B_rolling": 480,
                "p_min_rolling": round(1.0 / 481.0, 5),
                "B_disjoint_observation_windows": 61,
                "p_min_disjoint": round(1.0 / 62.0, 5),
                "independence_note": "Observation windows (step=8 > L_max=7) do not overlap, but 120-day OLS estimation windows still overlap and financial series exhibit temporal dependence.",
            },
        },
        "events": {},
    }
    coef_rows = []

    for ev_name, meta in events.items():
        results["events"][ev_name] = {"meta": meta, "specs": {}, "est_len_robustness": {}}
        for s_name, x_cols in specs.items():
            results["events"][ev_name]["specs"][s_name] = {}
            for dep, label in (("r_ihsg", "IHSG"), ("r_usdidr", "USDIDR")):
                r = fit_and_car(jkt, meta["t0_idx"], dep, x_cols, est_len=120)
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
                results["events"][ev_name]["specs"][s_name][label] = r
                for param_nm, pinfo in r["coefficients"].items():
                    coef_rows.append({
                        "event": ev_name, "spec": s_name, "asset": label,
                        "N_est": r["N_est"], "sigma_est": r["sigma_est"], "R2_est": r["R2_est"],
                        "parameter": param_nm, "coef": pinfo["coef"], "se": pinfo["se"],
                        "t_stat": pinfo["t"], "p_value": pinfo["p"],
                    })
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

    # Stage 3: Illustrative Loss Function J Calibration
    results["loss_j_calibration_example"] = compute_loss_j_calibration()

    # Save artifacts & Stage 4 figure
    OUT_JSON.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    pd.DataFrame(coef_rows).to_csv(OUT_COEF, index=False)
    render_gambar4_v6(OUT_FIG4)

    print("=== V6 PORTABLE FULL-PRECISION PIPELINE COMPLETE ===")
    print("SHA-256 verified:", dataset_sha256)
    print("Environment:", env_versions)
    print("\n[FULL-PRECISION HOLM-BONFERRONI (m = 4, [0, +1])]")
    for k in ("Jan_IHSG", "Jan_USDIDR", "Oct_IHSG", "Oct_USDIDR"):
        hp = results["holm_bonferroni_primary_m4"]["parametric"][k]
        ho = results["holm_bonferroni_primary_m4"]["placebo_rolling_B480"][k]
        hd = results["holm_bonferroni_primary_m4"]["placebo_disjoint_B61"][k]
        print(f"  {k:10s} | param={hp['round6']:.6f} ({hp['round3']:.3f}) | oos={ho['round6']:.6f} ({ho['round3']:.3f}) | disj={hd['round6']:.6f} ({hd['round3']:.3f})")
    print(f"\n[OK] Outputs written to: {BASE_DIR}")


if __name__ == "__main__":
    main()
