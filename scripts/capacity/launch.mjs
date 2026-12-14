import {spawn} from 'node:child_process';
import {existsSync,readdirSync} from 'node:fs';
import {resolve,delimiter,dirname} from 'node:path';
if(process.argv.slice(2).some(arg=>arg!=='--recovery'))throw Error('unsupported-local-acceptance-argument');
const testScript=process.argv.includes('--recovery')?'scripts/capacity/recovery.mjs':'scripts/capacity/run.mjs';
const cli=resolve('artifacts/capacity-tools/node_modules/firebase-tools/lib/bin/firebase.js');
if(!existsSync(cli))throw Error('Install pinned Firebase CLI into artifacts/capacity-tools; see docs/launch-readiness-rc5.md.');
const env={...process.env};
for(const key of Object.keys(env))if(/^(STRIPE_|VERCEL_|TPX_|GOOGLE_|GCLOUD_|FIREBASE_|FIRESTORE_EMULATOR_HOST$)/.test(key))delete env[key];
Object.assign(env,{CI:'true',FIREBASE_CLI_DISABLE_UPDATE_CHECK:'true',NODE_USE_SYSTEM_CA:'1',XDG_CONFIG_HOME:resolve('artifacts/capacity-tools/config'),FIREBASE_EMULATORS_PATH:resolve('artifacts/capacity-tools/emulators'),JAVA_TOOL_OPTIONS:'-Xms128m -Xmx1024m'});
const java=resolve('artifacts/capacity-tools/java');
const pathKey=Object.keys(env).find(key=>key.toLowerCase()==='path'),originalPath=pathKey?env[pathKey]:'';
if(pathKey)delete env[pathKey];
env.PATH=dirname(process.execPath)+delimiter+originalPath;
if(existsSync(java)){const directory=readdirSync(java).find(name=>existsSync(resolve(java,name,'bin/java.exe')));if(directory)env.PATH=resolve(java,directory,'bin')+delimiter+env.PATH;}
const child=spawn(process.execPath,[cli,'emulators:exec','--project','demo-tpx-capacity','--config','firebase.capacity.json','--only','auth,firestore','"'+process.execPath+'" '+testScript],{env,stdio:'inherit',windowsHide:true});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
