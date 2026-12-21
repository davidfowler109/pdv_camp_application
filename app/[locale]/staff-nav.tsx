import {StaffNavMenu} from './staff-nav-menu';
import {currentRole} from '../../lib/session';
import type {Locale} from '../../lib/copy';
import {staffNavigation,type StaffNavSection} from '../../lib/staff-navigation';

export async function StaffNav({locale,active,week}:{locale:Locale;week?:number;active:StaffNavSection}){
  const groups=staffNavigation(locale,await currentRole(),week);
  if(!groups.length)return null;
  return <StaffNavMenu locale={locale} active={active} groups={groups}/>;
}
