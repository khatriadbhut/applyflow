import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const base=process.env.APPLYFLOW_TEST_URL||'http://127.0.0.1:5173';
const headers={Cookie:'__sites_local_auth=1'};
const start='/api/integrations/google/start';
assert.equal((await fetch(base+start,{redirect:'manual'})).status,401);
assert.equal((await fetch(base+start+'?email=invalid',{headers,redirect:'manual'})).status,400);
const response=await fetch(base+start+'?email=candidate%40example.com',{headers,redirect:'manual'});
assert.equal(response.status,302);
const destination=new URL(response.headers.get('location'));
assert.equal(destination.origin,'https://accounts.google.com');
assert.equal(destination.searchParams.get('redirect_uri'),base+'/api/integrations/google/callback');
assert.equal(destination.searchParams.get('login_hint'),'candidate@example.com');
assert.equal(destination.searchParams.get('access_type'),'offline');
assert.equal(destination.searchParams.get('prompt'),'consent');
const state=destination.searchParams.get('state');assert.match(state,/^[a-f0-9]{64}$/);
try{
 const result=execFileSync('python3',['-c',`import pathlib,sqlite3,json,sys\nstate=sys.argv[1]\nrows=[]\nfor path in pathlib.Path('.wrangler/state/v3/d1').rglob('*.sqlite'):\n db=sqlite3.connect(path)\n if db.execute("select name from sqlite_master where type='table' and name='records'").fetchone():\n  rows += db.execute("select data from records where kind='oauth_state' and id=?",(state,)).fetchall()\n db.close()\nassert len(rows)==1\nsession=json.loads(rows[0][0])\nassert session['expectedEmail']=='candidate@example.com'\nassert session['callback']==sys.argv[2]+'/api/integrations/google/callback'\nprint('State is bound to the requested account and local callback.')`,state,base],{encoding:'utf8'});
 assert(result.includes('State is bound'));
 const invalid=await fetch(base+'/api/integrations/google/callback?state=invalid',{headers,redirect:'manual'});
 assert.equal(invalid.status,303);assert.equal(new URL(invalid.headers.get('location')).searchParams.get('connect_error'),'invalid_state');
 console.log(JSON.stringify({ok:true,checks:['authenticated start','invalid address rejected','local callback retained','account hint and state binding','offline consent','invalid state rejected']}));
}finally{
 execFileSync('python3',['-c',`import pathlib,sqlite3,sys\nfor path in pathlib.Path('.wrangler/state/v3/d1').rglob('*.sqlite'):\n db=sqlite3.connect(path)\n if db.execute("select name from sqlite_master where type='table' and name='records'").fetchone():\n  db.execute("delete from records where kind='oauth_state' and id=?",(sys.argv[1],));db.commit()\n db.close()`,state],{stdio:'pipe'});
}
