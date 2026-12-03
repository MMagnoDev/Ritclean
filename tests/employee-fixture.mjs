// Generic employee fixtures must not exercise the CEO's exempt role.
import {seedWorkspace as original} from '../lib/model.ts';
export function seedWorkspace(){const w=original();w.people[0].id='designer-test';for(const a of w.activities)if(a.ownerId==='rafael')a.ownerId='designer-test';w.settings.owners=w.settings.owners.map(id=>id==='rafael'?'designer-test':id);return w;}
