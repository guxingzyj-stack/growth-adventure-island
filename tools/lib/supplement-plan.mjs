import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),core=require('../../js/supplement-plan-core.js');
export const supplementPlan=core({ParentDomain:require('../../js/parent-domain.js')}).supplementPlan;
