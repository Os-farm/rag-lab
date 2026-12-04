"""Generate the synthetic GA4 sample data used in this repository.

The numbers are random (fixed seed). They have the same shape as the daily
aggregates the lab used (ga4_daily / ga4_events_daily / ga4_source_daily),
but they are NOT real analytics data.
"""
import csv, datetime as dt, json, math, os, random

random.seed(20261204)
OUT = os.path.join(os.path.dirname(__file__), "..", "sample-data")
start, end = dt.date(2026, 1, 13), dt.date(2026, 12, 3)
PAGE_TYPES = {"article": 0.24, "company": 0.12, "industry": 0.10, "money": 0.10, "agent_review": 0.08,
              "choose": 0.07, "prep": 0.07, "practice": 0.06, "top": 0.08, "other": 0.04, "unknown": 0.04}
CHANNELS = {"検索": 0.42, "直接": 0.46, "参照": 0.06, "SNS": 0.04, "その他": 0.02}
EVENTS = ["session_start", "page_view", "first_visit", "user_engagement", "scroll", "click", "affiliate_click",
          "form_start", "form_submit", "view_search_results"]
SHINDAN = ["shindan_start", "shindan_result", "shindan_cta_click"]  # sent from 2026-12-02 only

def split(total, weights):
    out = {k: max(0, int(round(total * w * random.uniform(0.7, 1.3)))) for k, w in weights.items()}
    return {k: v for k, v in out.items() if v > 0}

pages, events, sources = [], [], []
d = start
while d <= end:
    day = (d - start).days
    base = 60 + day * 0.9 + 25 * math.sin(day / 9)            # slow growth with a wave
    if d.weekday() >= 5: base *= 0.8
    total = max(5, int(random.gauss(base, base * 0.12)))
    for pt, s in split(total, PAGE_TYPES).items():
        users = max(1, int(s * random.uniform(0.82, 0.95)))
        pages.append((d.isoformat(), pt, s, users, int(s * random.uniform(1.3, 2.1))))
    for ch, s in split(total, CHANNELS).items():
        sources.append((d.isoformat(), ch, s))
    for ev in EVENTS:
        if ev == "affiliate_click":
            n = sum(random.random() < 0.004 for _ in range(total))
            ses = n
        else:
            ratio = {"session_start": 1, "page_view": 1.7, "first_visit": 0.8, "user_engagement": 1.1, "scroll": 0.6,
                     "click": 0.15, "form_start": 0.02, "form_submit": 0.01, "view_search_results": 0.01}[ev]
            n = int(total * ratio * random.uniform(0.85, 1.15)); ses = min(total, n)
        if n: events.append((d.isoformat(), ev, n, ses))
    if d >= dt.date(2026, 12, 2):
        for ev, n in zip(SHINDAN, (random.randint(5, 9), random.randint(2, 5), random.randint(0, 2))):
            if n: events.append((d.isoformat(), ev, n, n))
    d += dt.timedelta(days=1)

os.makedirs(OUT, exist_ok=True)
for name, head, rows in [("ga4_daily", ["date", "page_type", "sessions", "users", "pageviews"], pages),
                         ("ga4_events_daily", ["date", "event_name", "events", "sessions"], events),
                         ("ga4_source_daily", ["date", "channel", "sessions"], sources)]:
    with open(os.path.join(OUT, name + ".csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(head); w.writerows(rows)

# Facts the evaluation set needs (computed from the sample above)
nov = lambda r: r[0].startswith("2026-11"); octo = lambda r: r[0].startswith("2026-10")
f = {}
f["nov_search"] = sum(r[2] for r in sources if nov(r) and r[1] == "検索")
f["oct_search"] = sum(r[2] for r in sources if octo(r) and r[1] == "検索")
f["nov_direct"] = sum(r[2] for r in sources if nov(r) and r[1] == "直接")
by_pt = {}
for r in pages:
    if nov(r): by_pt[r[1]] = by_pt.get(r[1], 0) + r[2]
f["nov_top_page_type"] = max(by_pt, key=by_pt.get); f["nov_top_page_sessions"] = by_pt[f["nov_top_page_type"]]
f["nov_affiliate_click"] = sum(r[2] for r in events if nov(r) and r[1] == "affiliate_click")
f["dec_shindan_result"] = sum(r[2] for r in events if r[0] >= "2026-12" and r[1] == "shindan_result")
f["nov_users_daily_sum"] = sum(r[3] for r in pages if nov(r))
weeks = {}
for r in sources:
    if nov(r):
        d0 = dt.date.fromisoformat(r[0]); wk = (d0 - dt.timedelta(days=d0.weekday())).isoformat(); weeks[wk] = weeks.get(wk, 0) + r[2]
full = [v for k, v in weeks.items() if dt.date.fromisoformat(k) >= dt.date(2026, 11, 2) and dt.date.fromisoformat(k) <= dt.date(2026, 11, 23)]
f["nov_week_sessions_min"], f["nov_week_sessions_max"] = min(full), max(full)
wc = {}
for r in events:
    if nov(r) and r[1] == "affiliate_click":
        d0 = dt.date.fromisoformat(r[0]); wk = (d0 - dt.timedelta(days=d0.weekday())).isoformat(); wc[wk] = wc.get(wk, 0) + r[2]
f["nov_week_clicks_min"], f["nov_week_clicks_max"] = min([wc.get(k, 0) for k in weeks]), max(wc.values() or [0])
f["rows"] = len(pages) + len(events) + len(sources)
print(json.dumps(f, ensure_ascii=False, indent=1))
json.dump(f, open(os.path.join(OUT, "facts.json"), "w"), ensure_ascii=False, indent=1)
