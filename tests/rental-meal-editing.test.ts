import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggestRentalMeals,matchRentalPortions,initialCommonNeeds} from '../lib/rental-meal-editing.ts';
import {mealNeedsProblems} from '../lib/rental-meal-needs.ts';
import type {RentalMeal} from '../lib/camp-rentals.ts';
test('generation fills missing slots without overwriting edits or existing requirements',()=>{
 const needs={food:'yes' as const,diet:'none' as const,groups:[{food:'Peanut allergy',diet:'',portions:2}]};
 const existing:RentalMeal={day:'2027-02-10',meal:'lunch',portions:51,unit_cents:0,notes:'Keep this kitchen note',needs};
 const generated=suggestRentalMeals([existing],'2027-02-10T10:00','2027-02-12T10:00',60,needs);
 assert.equal(generated.added,5);assert.equal(generated.meals.length,6);assert.deepEqual(generated.meals[0],existing);
 assert.equal(generated.meals[1].portions,60);assert.deepEqual(generated.meals[1].needs,needs);
 generated.meals[1].needs!.groups[0].food='Edited only here';assert.equal(needs.groups[0].food,'Peanut allergy');
 assert.equal(suggestRentalMeals(generated.meals,'2027-02-10T10:00','2027-02-12T10:00',60).added,0);
 assert.equal(suggestRentalMeals([],'2027-02-10T10:00','2027-02-10T18:00',60).added,0);
});
test('portion matching reports changed and unchanged meals while preserving preparation counts for review',()=>{
 const meals:RentalMeal[]=[{day:'2027-02-10',meal:'lunch',portions:50,unit_cents:0,notes:'Fixture note',needs:{food:'yes',diet:'none',groups:[{food:'Peanut',diet:'',portions:55}]}},{day:'2027-02-10',meal:'dinner',portions:60,unit_cents:0,notes:''}];
 const result=matchRentalPortions(meals,60);assert.equal(result.changed,1);assert.equal(result.meals[0].notes,'Fixture note');assert.equal(meals[0].portions,50);
 assert.equal(matchRentalPortions(result.meals,60).changed,0);
 const reduced=matchRentalPortions(result.meals,50);assert.equal(reduced.meals[0].needs!.groups[0].portions,55);
 assert.ok(mealNeedsProblems(reduced.meals[0].needs,50,'needs').some(i=>i.code==='specialWithinMeal'));
 assert.equal(matchRentalPortions([],60).changed,0);
});
test('shared requirements start together only when existing meals agree; blanks never mean None',()=>{
 assert.equal(initialCommonNeeds([]).needs.food,'');assert.equal(initialCommonNeeds([]).shared,true);
 const meals:RentalMeal[]=[{day:'2027-02-10',meal:'lunch',portions:50,unit_cents:0,notes:'',needs:{food:'none',diet:'none',groups:[]}},{day:'2027-02-10',meal:'dinner',portions:50,unit_cents:0,notes:'',needs:{food:'unknown',diet:'none',groups:[]}}];
 assert.equal(initialCommonNeeds(meals).shared,false);
 assert.equal(initialCommonNeeds([meals[0],{...meals[1],needs:meals[0].needs}]).shared,true);
});
