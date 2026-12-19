import {execFileSync} from "node:child_process";
const run=(args,extra={})=>execFileSync(process.execPath,args,{stdio:"inherit",env:{...process.env,...extra}});
run(["node_modules/typescript/bin/tsc","-p","tsconfig.json"]);
run(["node_modules/eslint/bin/eslint.js","apps","packages","database","tests","scripts","server","integration","localhost.mjs"]);
run(["scripts/build.mjs"]);
run(["--test","tests/unit.mjs","tests/assistant.mjs","tests/api-client.mjs","tests/otp-webhook.mjs","tests/delivery.mjs"]);
run(["integration/smoke.cjs"]);
run(["tests/stage1.mjs"],{TEST_BUILD:"1",TEST_BROWSER:"1"});
console.log("Stage 1, central warehouse COD checkout and demo role login verification passed. Live routing coverage, business tariffs, SMS, S3 and AI acceptance must be recorded separately.");
