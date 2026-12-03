"use server";
import {getDatabase} from "../../../../lib/database";
import {currentRole} from "../../../../lib/session";
import {saveCabinGroup,type CabinGroupInput,type CabinGroupResult} from "../../../../lib/cabin-group-save";

export async function saveCabinSelection(input:CabinGroupInput):Promise<CabinGroupResult> {
  if(await currentRole()!=="leadership")return {status:"denied"};
  try {
    if(!input||!Array.isArray(input.rooms))return {status:"invalid"};
    return await (await getDatabase()).transaction(tx=>saveCabinGroup(tx,input));
  } catch {return {status:"unavailable"};}
}
