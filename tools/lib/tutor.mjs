import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),core=require('../../js/tutor-core.js');
export const createTutor=options=>core({uuid:()=>crypto.randomUUID()}).createTutor(options);
