'use client';

import {useEffect,useId,useRef,useState,type KeyboardEvent} from 'react';
import Link from './app-link';
import type {Locale} from '../../lib/copy';
import type {StaffNavSection,staffNavigation} from '../../lib/staff-navigation';

type Group=ReturnType<typeof staffNavigation>[number];
export function StaffNavMenu({locale,active,groups}:{locale:Locale;active:StaffNavSection;groups:Group[]}){
  const [mobileOpen,setMobileOpen]=useState(false),[openGroup,setOpenGroup]=useState<string|null>(null);
  const contentsId=useId();
  const nav=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null);
  const buttons=useRef<Record<string,HTMLButtonElement|null>>({});
  const panels=useRef<Record<string,HTMLUListElement|null>>({});
  const currentGroup=groups.find(group=>group.items.some(item=>item.key===active));
  const current=currentGroup?.items.find(item=>item.key===active);
  const operations=groups.find(group=>group.id==='operations');
  const secondary=groups.filter(group=>group.id!=='operations');
  function close(){setMobileOpen(false);setOpenGroup(null);}
  useEffect(()=>{setMobileOpen(false);setOpenGroup(null);},[active,locale]);
  useEffect(()=>{
    function outside(event:PointerEvent){if(!nav.current?.contains(event.target as Node)){setMobileOpen(false);setOpenGroup(null);}}
    document.addEventListener('pointerdown',outside);
    return ()=>document.removeEventListener('pointerdown',outside);
  },[]);
  function escape(event:KeyboardEvent<HTMLElement>){
    if(event.key!=='Escape')return;
    if(openGroup){event.preventDefault();setOpenGroup(null);buttons.current[openGroup]?.focus();}
    else if(mobileOpen&&toggle.current?.getClientRects().length){event.preventDefault();close();toggle.current.focus();}
  }
  function enterGroup(event:KeyboardEvent<HTMLButtonElement>,id:string){
    if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
    event.preventDefault();setOpenGroup(id);
    const last=event.key==='ArrowUp';
    requestAnimationFrame(()=>{const links=panels.current[id]?.querySelectorAll('a');if(links?.length)links[last?links.length-1:0].focus();});
  }
  function links(group:Group,dropdown=false){
    return <ul ref={node=>{if(dropdown)panels.current[group.id]=node;}} id={dropdown?contentsId+'-'+group.id:undefined} hidden={dropdown&&openGroup!==group.id} className={'staff-nav-links'+(dropdown?' staff-nav-dropdown':'')}>
      {group.items.map(item=><li key={item.key}><Link href={item.href} aria-current={item.key===active?'page':undefined} onNavigate={close}>{item.label}</Link></li>)}
    </ul>;
  }
  return <div className="staff-nav-shell">
    <nav ref={nav} className="staff-nav" data-menu-open={mobileOpen} onKeyDown={escape}
      onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))close();}}
      aria-label={locale==='es'?'Navegación del personal':'Staff navigation'}>
      <div className="staff-nav-mobile-bar"><button ref={toggle} type="button" aria-expanded={mobileOpen} aria-controls={contentsId}
        onClick={()=>{setMobileOpen(!mobileOpen);setOpenGroup(null);}}>{locale==='es'?'Menú':'Menu'}</button></div>
      <div id={contentsId} className="staff-nav-content">
        {operations&&<div className="staff-nav-group" role="group" aria-label={operations.label}><h2>{operations.label}</h2>{links(operations)}</div>}
        {!!secondary.length&&<div className="staff-nav-secondary">{secondary.map(group=><div key={group.id} className="staff-nav-section" role="group" aria-label={group.label}>
          <button ref={node=>{buttons.current[group.id]=node;}} className="staff-nav-group-toggle" type="button" data-active={currentGroup?.id===group.id?true:undefined}
            aria-expanded={openGroup===group.id} aria-controls={contentsId+'-'+group.id} onKeyDown={event=>enterGroup(event,group.id)}
            onClick={()=>setOpenGroup(openGroup===group.id?null:group.id)}>{group.label}<span aria-hidden="true" className="staff-nav-chevron"/></button>
          {links(group,true)}
        </div>)}</div>}
      </div>
    </nav>
    {current&&<nav className="staff-breadcrumb" aria-label={locale==='es'?'Ubicación actual':'Breadcrumb'}><ol><li>{currentGroup!.label}</li><li aria-current="page">{current.label}</li></ol></nav>}
  </div>;
}
