"""Supplement the summary with location totals and compact activity charts."""
def atlas(rows, grain):
    report = analyze(rows, grain)
    primary = next((key for key in METRICS if key in report['totals']), None)
    sites, buckets = defaultdict(list), defaultdict(list)
    days = []
    for row in rows:
        value = row.get(primary)
        if not _number(value):
            continue
        site = row.get('city') or row.get('region')
        if isinstance(site, str):
            sites[site].append(value)
        try:
            days.append((date.fromisoformat(row.get('date')), value))
        except (ValueError, TypeError):
            pass
    report['sites'] = {key: math.fsum(col) for key,col in sites.items()}
    if days:
        first, last = min(days)[0], max(days)[0]
        # Partition the observed days into at most 72 contiguous intervals.
        width = max(1, math.ceil(((last-first).days + 1)/72))
        for day,value in days:
            buckets[(day-first).days // width].append(value)
        from datetime import timedelta
        report['trend'] = [dict(
            start=(first+timedelta(days=i*width)).isoformat(),
            end=min(last,first+timedelta(days=(i+1)*width-1)).isoformat(),
            value=math.fsum(buckets[i])
        ) for i in sorted(buckets)]
    return report
