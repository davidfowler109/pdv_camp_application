import type {Database} from './database.ts';
export async function canDeleteRental(db:Database,id:string){
 return (await db.query<{allowed:boolean}>(`SELECT
  EXISTS(SELECT 1 FROM camp_rental WHERE id=$1 AND state IN ('inquiry','quoted') AND actual_count IS NULL)
  AND NOT EXISTS(SELECT 1 FROM rental_payment WHERE rental_id=$1)
  AND NOT EXISTS(SELECT 1 FROM rental_agreement WHERE rental_id=$1 AND accepted_by IS NOT NULL)
  AND NOT EXISTS(SELECT 1 FROM rental_inquiry WHERE rental_id=$1 AND (published_revision IS NOT NULL OR published_at IS NOT NULL))
  AND NOT EXISTS(SELECT 1 FROM rental_history WHERE rental_id=$1 AND (operation IN ('attendance','markShared','publishQuote') OR detail->>'state' IN ('confirmed','completed')))
  AS allowed`,[id])).rows[0].allowed;
}
export async function canDeleteRentalCustomer(db:Database,id:string){
 return (await db.query<{allowed:boolean}>(`SELECT
  EXISTS(SELECT 1 FROM rental_customer WHERE id=$1)
  AND NOT EXISTS(SELECT 1 FROM camp_rental WHERE customer_id=$1)
  AND NOT EXISTS(SELECT 1 FROM rental_inquiry WHERE created_customer_id=$1)
  AND NOT EXISTS(SELECT 1 FROM rental_agreement WHERE snapshot->'customer'->>'id'=$1::text)
  AS allowed`,[id])).rows[0].allowed;
}
