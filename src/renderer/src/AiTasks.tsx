import {TaskSubscriptions} from './task-subscriptions'
import {ArrowLeft,ArrowUpRight,Check,CheckCircle2,ChevronDown,Clock3,LoaderCircle,RotateCcw,Settings2,Sparkles,X} from 'lucide-react'
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import type {AgentProcessContext,AgentRunRecord} from '../../shared/agent-types'
import type {AgentViewKey} from './agent-ui/Shell'
import {useI18n} from './i18n'
export interface AiTaskOrigin {source:AgentViewKey;scrollTop:number}
export interface AiRequest {key:string;title:string;prompt:string;process?:AgentProcessContext}
export interface AiTask extends AiRequest {id:string;origin:AiTaskOrigin;phase:'needs-provider'|'queued'|'preparing'|'running'|'ready'|'failed'|'cancelled';run:AgentRunRecord|null;message:string;read:boolean}
interface TasksApi {tasks:AiTask[];open:boolean;toggle:()=>void;request:(input:AiRequest)=>void;find:(key:string)=>AiTask|undefined;show:()=>void}
const Context=createContext<TasksApi>({tasks:[],open:false,toggle:()=>undefined,request:()=>undefined,find:()=>undefined,show:()=>undefined})
const ActionContext=createContext<{request:(request:AiRequest)=>void;subscriptions:TaskSubscriptions<AiTask>}>({request:()=>undefined,subscriptions:new TaskSubscriptions<AiTask>()})
export const useAiTasks=():TasksApi=>useContext(Context)
export function readableTaskError(error:unknown):string {return (error instanceof Error?error.message:String(error)).replace(/^Error invoking remote method ['"].+?['"]: (?:Error: )?/,'').replace(/^Error: /,'')}
export function aiRunReady(run:AgentRunRecord):boolean {return run.status==='completed'||(['awaiting-confirmation','plan-ready'].includes(run.status)&&Boolean(run.response||run.presentation))}
export function AiTaskProvider({configured,visibleRunId,origin,start,onRun,onOpen,onConfigure,children}:{configured:boolean;visibleRunId:string|null;origin:()=>AiTaskOrigin;start:(task:AiTask,publish:(run:AgentRunRecord)=>void,signal:AbortSignal)=>Promise<AgentRunRecord>;onRun:(run:AgentRunRecord)=>void;onOpen:(run:AgentRunRecord,origin:AiTaskOrigin)=>void;onConfigure:(origin:AiTaskOrigin)=>void;children:React.ReactNode}):React.JSX.Element {
  const {t}=useI18n()
  const [tasks,setTasks]=useState<AiTask[]>([]),[open,setOpen]=useState(false)
  const panel=useRef<HTMLElement>(null)
  const subscriptions=useRef(new TaskSubscriptions<AiTask>())
  const current=useRef(tasks),active=useRef<string|null>(null),controllers=useRef(new Map<string,AbortController>()),early=useRef(new Map<string,{run:AgentRunRecord;complete:boolean}>())
  const latest=useRef({configured,visibleRunId,origin,start,onRun,onOpen,onConfigure});latest.current={configured,visibleRunId,origin,start,onRun,onOpen,onConfigure}
  const update=useCallback((fn:(tasks:AiTask[])=>AiTask[]):void=>{current.current=fn(current.current);subscriptions.current.update(current.current);setTasks(current.current)},[])
  const publish=useCallback((run:AgentRunRecord,complete=true):void=>{
    if(!current.current.some(task=>task.run?.id===run.id)&&active.current){early.current.set(run.id,{run,complete});if(early.current.size>32)early.current.delete(early.current.keys().next().value!)}else early.current.delete(run.id);latest.current.onRun(run)
    update((items)=>items.map((task)=>task.run?.id!==run.id||task.phase==='cancelled'?task:{...task,run,phase:run.status==='failed'?'failed':run.status==='cancelled'?'cancelled':complete||aiRunReady(run)?'ready':'running',message:run.error||'',read:complete?latest.current.visibleRunId===run.id:task.read}))
  },[update])
  useEffect(()=>window.diskCollie?.onAgentRunEvent((event)=>{
    if(event.type==='status'){update((items)=>items.map((task)=>task.run?.id===event.runId&&task.phase!=='cancelled'?{...task,message:event.message,run:{...task.run!,status:event.status}}:task));return}
    publish(event.run,true)
  }),[publish,update])
  useEffect(()=>{
    if(visibleRunId)update((items)=>items.map((task)=>task.run?.id===visibleRunId?{...task,read:true}:task))
  },[visibleRunId,update])
  useEffect(()=>{
    if(!configured&&tasks.some((task)=>task.phase==='queued')){update((items)=>items.map((task)=>task.phase==='queued'?{...task,phase:'needs-provider'}:task));return}
    if(configured&&tasks.some((task)=>task.phase==='needs-provider')){update((items)=>items.map((task)=>task.phase==='needs-provider'?{...task,phase:'queued',message:''}:task));return}
    if(active.current){const existing=tasks.find((task)=>task.id===active.current);if(existing&&['preparing','running'].includes(existing.phase))return;controllers.current.delete(active.current);active.current=null}
    if(!configured)return
    const next=tasks.find((task)=>task.phase==='queued');if(!next)return
    active.current=next.id;const controller=new AbortController();controllers.current.set(next.id,controller)
    update((items)=>items.map((task)=>task.id===next.id?{...task,phase:'preparing',message:''}:task))
    void latest.current.start(next,(run)=>publish(run,true),controller.signal).then((initial)=>{
      const buffered=early.current.get(initial.id),run=buffered?.run||initial;early.current.delete(initial.id)
      latest.current.onRun(run)
      update((items)=>items.map((task)=>task.id!==next.id||task.phase==='cancelled'?task:{...task,run,phase:run.status==='failed'?'failed':run.status==='cancelled'?'cancelled':buffered?.complete||aiRunReady(run)?'ready':'running',message:run.error||'',read:latest.current.visibleRunId===run.id}))
      if(controller.signal.aborted&&window.diskCollie)void window.diskCollie.cancelAgentRun(run.id)
    }).catch((error)=>{update((items)=>items.map((task)=>task.id!==next.id||task.phase==='cancelled'?task:{...task,phase:latest.current.configured?'failed':'needs-provider',message:latest.current.configured?readableTaskError(error):'',read:false}))})
  },[tasks,configured,publish,update])
  useEffect(()=>{
    if(!open)return
    const close=(event:PointerEvent):void=>{if(event.target instanceof Node&&!panel.current?.contains(event.target)&&!(event.target instanceof Element&&event.target.closest('.ai-task-launcher')))setOpen(false)}
    const escape=(event:KeyboardEvent):void=>{if(event.key==='Escape'){setOpen(false);document.querySelector<HTMLButtonElement>('.ai-task-launcher')?.focus()}}
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape)}
  },[open])
  const viewTask=useCallback((task:AiTask):void=>{if(!task.run)return;update((items)=>items.map((item)=>item.id===task.id?{...item,read:true}:item));setOpen(false);latest.current.onOpen(task.run,task.origin)},[update])
  const request=useCallback((input:AiRequest):void=>{
    const existing=current.current.find((task)=>task.key===input.key&&task.phase!=='cancelled')
    if(existing){const changed={...existing,origin:latest.current.origin()};update((items)=>items.map((task)=>task.id===existing.id?changed:task));if(existing.phase==='ready')viewTask(changed);else setOpen(true);return}
    const task:AiTask={...input,id:crypto.randomUUID(),origin:latest.current.origin(),phase:latest.current.configured?'queued':'needs-provider',run:null,message:'',read:false}
    update((items)=>[...items,task]);setOpen(true)
  },[update,viewTask])
  const actionContext=useMemo(()=>({request,subscriptions:subscriptions.current}),[request])
  const toggle=useCallback(()=>setOpen(previous=>!previous),[])
  const show=useCallback(()=>setOpen(true),[])
  const find=useCallback((key:string)=>tasks.find(task=>task.key===key&&task.phase!=='cancelled'),[tasks])
  const context=useMemo(()=>({tasks,open,toggle,request,find,show}),[tasks,open,toggle,request,find,show])
  const cancel=(task:AiTask):void=>{controllers.current.get(task.id)?.abort();if(task.run&&window.diskCollie)void window.diskCollie.cancelAgentRun(task.run.id).catch(()=>undefined);update((items)=>items.map((item)=>item.id===task.id?{...item,phase:'cancelled',read:true}:item))}
  const retry=(task:AiTask):void=>{update((items)=>items.map((item)=>item.id===task.id?{...item,phase:configured?'queued':'needs-provider',message:'',run:null,read:false}:item));setOpen(true)}
  const pending=tasks.filter((task)=>['queued','preparing','running'].includes(task.phase)).length,unread=tasks.filter((task)=>task.phase==='ready'&&!task.read).length
  const originName=(value:AgentViewKey):string=>t(`nav.${value==='overview'?'home':value==='health'?'cleanup':value}`)
  return <Context.Provider value={context}><ActionContext.Provider value={actionContext}>{children}</ActionContext.Provider>
    {open&&tasks.length>0&&<aside ref={panel} className="ai-task-hub" aria-label={t('tasks.title')}>
      {open&&<section className="ai-task-panel"><header><div><Sparkles size={16}/><strong>{t('tasks.title')}</strong></div><button className="icon-button" aria-label={t('tasks.minimize')} onClick={()=>setOpen(false)}><ChevronDown size={17}/></button></header><div className="ai-task-list">{[...tasks].reverse().map((task)=><article key={task.id} className={`ai-task-row phase-${task.phase}`} data-task-key={task.key}><span className="ai-task-status">{['preparing','running'].includes(task.phase)?<Clock3 size={17}/>:task.phase==='ready'?<CheckCircle2 size={17}/>:task.phase==='needs-provider'?<Settings2 size={17}/>:<Clock3 size={17}/>}</span><div className="ai-task-copy"><strong title={task.title}>{task.title}</strong><small>{originName(task.origin.source)} · {t(`tasks.${task.phase}`)}{task.phase==='ready'&&!task.read&&<i>{t('tasks.new')}</i>}</small>{task.message&&<p>{task.message}</p>}<div className="ai-task-actions">{task.phase==='needs-provider'?<button onClick={()=>{setOpen(false);latest.current.onConfigure(task.origin)}}>{t('tasks.configure')}<Settings2 size={12}/></button>:task.run&&task.phase!=='cancelled'?<button onClick={()=>viewTask(task)}>{t(task.phase==='ready'?'tasks.view':'tasks.progress')}<ArrowUpRight size={12}/></button>:null}{['failed','cancelled'].includes(task.phase)&&<button onClick={()=>retry(task)}><RotateCcw size={12}/>{t('common.retry')}</button>}</div></div><button className="icon-button" aria-label={t(['ready','failed','cancelled'].includes(task.phase)?'tasks.dismiss':'tasks.cancel')} onClick={()=>['ready','failed','cancelled'].includes(task.phase)?update((items)=>items.filter((item)=>item.id!==task.id)):cancel(task)}><X size={14}/></button></article>)}</div><footer>{t('tasks.stay')}</footer></section>}

    </aside>}
      <span className="sr-only" role="status" aria-live="polite">{unread?t('tasks.unread',{count:unread}):pending?t('tasks.active',{count:pending}):''}</span>
  </Context.Provider>
}
export function AiTaskToolbar():React.JSX.Element|null {
  const {t}=useI18n(),{tasks,open,toggle}=useAiTasks()
  if(!tasks.length)return null
  const pending=tasks.filter((task)=>['queued','preparing','running'].includes(task.phase)).length,unread=tasks.filter((task)=>task.phase==='ready'&&!task.read).length
  return <button className={`ai-task-launcher ${unread?'has-unread':''}`} aria-expanded={open} aria-label={t('tasks.open')} onClick={toggle}>{pending?<Clock3 size={15}/>:unread?<CheckCircle2 size={15}/>:<Sparkles size={15}/>}<span>{t('tasks.title')}</span>{pending>0&&<b>{pending}</b>}{unread>0&&<b className="ai-task-unread">{t('tasks.unread',{count:unread})}</b>}</button>
}
export function AiActionButton({request,label,size=15}:{request:AiRequest;label?:string;size?:number}):React.JSX.Element {
  const {t}=useI18n(),queue=useContext(ActionContext)
  const subscribe=useCallback((listener:()=>void)=>queue.subscriptions.subscribe(request.key,listener),[queue,request.key])
  const task=useSyncExternalStore(subscribe,()=>queue.subscriptions.get(request.key))
  const busy=task&&['queued','preparing','running'].includes(task.phase)
  return <button className={`icon-button ai-action ${task?'is-'+task.phase:''}`} data-ai-key={request.key} data-ai-state={task?.phase||'idle'} data-tooltip={t(task?`tasks.tip.${task.phase}`:'file.ask')} aria-label={`${label||t('file.ask')} ${request.title}`} aria-busy={Boolean(busy)} onClick={()=>queue.request(request)}>{busy?<Clock3 size={size}/>:task?.phase==='ready'?<Check size={size}/>:task?.phase==='needs-provider'?<Settings2 size={size}/>:<Sparkles size={size}/>}</button>
}
