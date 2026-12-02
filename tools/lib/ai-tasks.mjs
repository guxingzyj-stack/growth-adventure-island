import {createRequire} from 'node:module';
import {BankDomain} from './bank-store.mjs';
const require=createRequire(import.meta.url),core=require('../../js/ai-tasks-core.js');
export const createAITasks=options=>core({BankDomain}).createAITasks(options);
