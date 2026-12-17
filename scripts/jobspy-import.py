#!/usr/bin/env python3
"""Optional local JobSpy adapter. Outputs a JSON file for Leads → Import posts.
Dependency: python-jobspy (MIT), https://github.com/speedyapply/JobSpy.
No account login, messaging, or application submission is performed.
"""
import argparse
from pathlib import Path
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--query',required=True)
parser.add_argument('--location',default='Bengaluru')
parser.add_argument('--site',choices=['naukri','indeed','glassdoor','bayt','bdjobs','hellowork'],default='naukri')
parser.add_argument('--country',default='India')
parser.add_argument('--limit',type=int,default=20)
parser.add_argument('--hours',type=int,default=72)
parser.add_argument('--output',default='tmp/jobspy-jobs.json')
args=parser.parse_args()
try:
    from jobspy import scrape_jobs
except ImportError:
    parser.exit(1,'Install the optional python-jobspy package, or run with: uv run --with python-jobspy python scripts/jobspy-import.py ...\n')
if not 1<=args.limit<=100:
    parser.error('--limit must be between 1 and 100')
rows=scrape_jobs(site_name=[args.site],search_term=args.query,location=args.location,results_wanted=args.limit,hours_old=args.hours,country_indeed=args.country,verbose=1)
output=Path(args.output)
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(rows.to_json(orient='records',date_format='iso',force_ascii=False),encoding='utf-8')
print(f'{len(rows)} source results written to {output}. Review location, dates and eligibility after importing.')
if rows.empty:
    parser.exit(2,'No results. The board may have no matches or may have blocked the request; no jobs were marked closed.\n')
