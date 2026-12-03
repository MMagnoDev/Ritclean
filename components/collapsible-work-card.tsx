'use client';
import type {ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';
import {activityLabel,pageTone,type Activity,type Project} from '../lib/model';
import {UrgentBadge} from './urgency';
export function CollapsibleWorkCard({a,p,children}:{a:Activity;p:Project;children:ReactNode}){
 return <details className={'work-disclosure project-page-'+pageTone(p.agency)}><summary aria-label={'Ver mais ou menos: '+p.name}><span className="work-summary-main"><strong>{p.name}</strong><span>{activityLabel(a)}</span><span className="work-priorities"><span>{a.priority==='high'?'Alta prioridade':'Prioridade normal'}</span><UrgentBadge a={a}/></span></span><span className="work-toggle"><span className="when-closed">Ver mais</span><span className="when-open">Ver menos</span><ChevronDown size={18}/></span></summary><div className="work-expanded">{children}</div></details>;
}
