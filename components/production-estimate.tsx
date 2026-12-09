'use client';
import {useState} from 'react';
import {hours, type CustomProcess} from '../lib/model';

export function CustomProcessFields({task,disabled=false}:{task?:CustomProcess;disabled?:boolean}){
 return <>
  <label>Nome da tarefa<input name="taskName" defaultValue={task?.name} maxLength={160} required disabled={disabled}/></label>
  <label>Descrição da tarefa (opcional)<textarea name="taskDescription" defaultValue={task?.description} rows={3} maxLength={2000} disabled={disabled}/></label>
 </>;
}

export function ProductionEstimate({minutes,disabled=false}:{minutes?:number;disabled?:boolean}){
 const [val,setVal]=useState(minutes?String(minutes):'');
 const num=Number(val);
 return <label>Produção prevista (minutos)
  <input type="number" name="estimate" min={1} max={60000} step={1} value={val} onChange={e=>setVal(e.target.value)} required disabled={disabled}/>
  {Number.isFinite(num)&&num>=1&&<small className="field-help">Equivale a <strong>{hours(num)}</strong>{num>480?' (acima de 8h — confira se não digitou um zero a mais)':''}.</small>}
 </label>;
}
