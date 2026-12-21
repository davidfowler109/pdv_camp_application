'use client';

import {useId,useRef,useState,type KeyboardEvent} from 'react';
import Link from './app-link';
import type {Locale} from '../../lib/copy';
import type {StaffNavSection,staffNavigation} from '../../lib/staff-navigation';

type Group=ReturnType<typeof staffNavigation>[number];
export function StaffNavMenu({locale,active,groups}:{locale:Locale;active:StaffNavSection;groups:Group[]}){
  const [mobileOpen,setMobileOpen]=useState(false);
  const contentsId=useId();
  const nav=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null);
  const current=groups.flatMap(group=>group.items).find(item=>item.key===active);
  const operations=groups.find(group=>group.id==='operations');
  const secondary=groups.filter(group=>group.id!=='operations');
  function close(){
    setMobileOpen(false);
    nav.current?.querySelectorAll('details[open]').forEach(details=>details.removeAttribute('open'));
  }
  function escape(event:KeyboardEvent<HTMLElement>){
    if(event.key!=='Escape')return;
    if(mobileOpen&&toggle.current?.getClientRects().length){event.preventDefault();close();toggle.current.focus();return;}
    const details=(event.target as HTMLElement).closest('details');
    if(details?.open){event.preventDefault();details.open=false;details.querySelector('summary')?.focus();}
  }
  function links(group:Group){
    return <ul className="staff-nav-links">{group.items.map(item=><li key={item.key}>
      <Link href={item.href} aria-current={item.key===active?'page':undefined} onNavigate={close}>{item.label}</Link>
    </li>)}</ul>;
  }
  return <nav ref={nav} className="staff-nav" data-menu-open={mobileOpen} onKeyDown={escape} aria-label={locale==='es'?'Navegación del personal':'Staff navigation'}>
    <div className="staff-nav-mobile-bar">
      <button ref={toggle} type="button" aria-expanded={mobileOpen} aria-controls={contentsId} onClick={()=>setMobileOpen(open=>!open)}>{locale==='es'?'Menú':'Menu'}</button>
      <span className="staff-nav-current" title={current?.label}>{current?.label}</span>
    </div>
    <div id={contentsId} className="staff-nav-content">
      {operations&&<div className="staff-nav-group" role="group" aria-label={operations.label}><h2>{operations.label}</h2>{links(operations)}</div>}
      {!!secondary.length&&<div className="staff-nav-secondary">{secondary.map(group=>{
        const selected=group.items.find(item=>item.key===active);
        return <div key={group.id} className="staff-nav-section" role="group" aria-label={group.label}>
          <details className="staff-nav-disclosure" data-active={selected?true:undefined}>
            <summary><span className="staff-nav-group-title">{group.label}</span>{selected&&<span className="staff-nav-section-current">{selected.label}</span>}</summary>
            {links(group)}
          </details>
        </div>;
      })}</div>}
    </div>
  </nav>;
}
