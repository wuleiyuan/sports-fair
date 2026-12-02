#!/usr/bin/env python3
"""Deduplicate activities.json by date+elapsed_time+type, keep longer distance.

Run after Keep sync, before training load computation.

2026-12-02 修复: key 里必须带 type。之前只按 (date, moving_time) 分组,
把 Hiking 和同一时刻的 Walk/Run 当成"重复活动"互删 —— GPX 徒步
2023-11-08 / 2026-08-10 的距离比 Keep 的 Walk 略短, 被稳定误杀,
导致线上徒步永远只有 12 条 (应为 13 条)。不同运动类型绝不互删。
"""
import json
import sys
from collections import defaultdict

JSON_PATH = 'src/static/activities.json'

def main():
    with open(JSON_PATH) as f:
        activities = json.load(f)

    if not activities:
        print("activities.json is empty, nothing to dedup")
        return

    before = len(activities)

    # Group by date + moving_time + type.
    # type 必须进 key: 同一秒开始的 Hiking 和 Walk 是两次不同运动, 不是重复。
    groups = defaultdict(list)
    for i, a in enumerate(activities):
        key = (
            a.get('start_date', '')[:10],
            str(a.get('moving_time', '')),
            a.get('type', ''),
        )
        groups[key].append(i)

    # For each group, keep only the one with max distance
    remove_indices = set()
    for key, indices in groups.items():
        if len(indices) <= 1:
            continue
        # Keep the one with largest distance
        best = max(indices, key=lambda i: activities[i].get('distance', 0) or 0)
        for i in indices:
            if i != best:
                remove_indices.add(i)

    if not remove_indices:
        print(f"No duplicates found ({before} entries)")
        return

    # Remove from end to start to keep indices valid
    activities = [a for i, a in enumerate(activities) if i not in remove_indices]
    after = len(activities)

    with open(JSON_PATH, 'w', encoding='utf-8') as f:
        json.dump(activities, f, indent=0, ensure_ascii=False)

    print(f"Removed {len(remove_indices)} duplicate(s): {before} → {after} entries")
    for i in sorted(remove_indices):
        a = activities[i] if i < after else None
        # Can't print removed entries easily after rebuild, so print summary
    print("Dedup complete.")


if __name__ == '__main__':
    main()
