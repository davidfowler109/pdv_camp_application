import type {Database} from './database';

export type RetentionWeek = {
  week_id: number; name: string; ends_on: string | null;
  reduce_on: string | null; anonymize_on: string | null;
  registrations: number; reduce_candidates: number; anonymize_candidates: number;
  missing_date: number; signed_forms_due: number; insurance_due: number;
  unresolved_arrivals: number; payment_dependencies: number;
};
export type RetentionInventory = {category: string; records: number};

export function validRetentionDate(value: string): boolean {
  if (!/^20\d\d-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

// Aggregate SELECTs only. Do not fetch personal answers, documents, private links,
// or individual record IDs just to calculate a retention preview.
export async function retentionPreview(db: Database, asOf: string) {
  if (!validRetentionDate(asOf)) throw new Error('Invalid retention preview date');
  const weeks = await db.query<RetentionWeek>(`
    WITH candidates AS (
      SELECT false AS archived,r.id, r.week_id, w.name, w.ends_on,
        (w.ends_on + interval '15 months')::date AS reduce_on,
        (w.ends_on + interval '2 years')::date AS anonymize_on,
        (SELECT count(*)::integer FROM registration_signed_form f
          WHERE f.registration_id=r.id AND signed_form_expires_on(w.ends_on,r.received_at)<=$1::date) AS forms_due,
        EXISTS(SELECT 1 FROM camper_insurance i WHERE i.registration_id=r.id) AS insurance,
        EXISTS(SELECT 1 FROM camper_arrival a WHERE a.registration_id=r.id) AND
          NOT EXISTS(SELECT 1 FROM camper_departure d WHERE d.registration_id=r.id) AS unresolved_arrival,
        EXISTS(SELECT 1 FROM registration_payment p WHERE p.registration_id=r.id) OR
          EXISTS(SELECT 1 FROM yappy_order y WHERE y.registration_id=r.id) AS payment_dependency
      FROM registration r JOIN camp_week w ON w.id=r.week_id
      UNION ALL SELECT true,a.id,a.week_id,w.name,a.week_end,
        (a.week_end+interval '15 months')::date,(a.week_end+interval '2 years')::date,
        0,false,false,false FROM camper_retention_archive a JOIN camp_week w ON w.id=a.week_id
    )
    SELECT week_id,name,ends_on::text,reduce_on::text,anonymize_on::text,
      count(*)::integer AS registrations,
      count(*) FILTER(WHERE NOT archived AND reduce_on<=$1::date AND anonymize_on>$1::date)::integer AS reduce_candidates,
      count(*) FILTER(WHERE anonymize_on<=$1::date)::integer AS anonymize_candidates,
      count(*) FILTER(WHERE ends_on IS NULL)::integer AS missing_date,
      sum(forms_due)::integer AS signed_forms_due,
      count(*) FILTER(WHERE reduce_on<=$1::date AND insurance)::integer AS insurance_due,
      count(*) FILTER(WHERE reduce_on<=$1::date AND unresolved_arrival)::integer AS unresolved_arrivals,
      count(*) FILTER(WHERE reduce_on<=$1::date AND payment_dependency)::integer AS payment_dependencies
    FROM candidates GROUP BY week_id,name,ends_on,reduce_on,anonymize_on
    ORDER BY ends_on NULLS LAST,week_id`, [asOf]);
  const inventory = await db.query<RetentionInventory>(`
    SELECT 'staffApplications' AS category,count(*)::integer AS records FROM staff_application
    UNION ALL SELECT 'staffDocuments',count(*)::integer FROM staff_application_document
    UNION ALL SELECT 'staffDirectory',count(*)::integer FROM staff_member
    UNION ALL SELECT 'churchVisitors',count(*)::integer FROM church_visitor
    UNION ALL SELECT 'eventAttendees',count(*)::integer FROM event_attendee
    UNION ALL SELECT 'rentalCustomers',count(*)::integer FROM rental_customer
    UNION ALL SELECT 'rentalAgreements',count(*)::integer FROM rental_agreement
    UNION ALL SELECT 'camperPayments',count(*)::integer FROM registration_payment
    UNION ALL SELECT 'eventPayments',count(*)::integer FROM event_attendee_payment
    UNION ALL SELECT 'rentalPayments',count(*)::integer FROM rental_payment
    UNION ALL SELECT 'yappyOrders',count(*)::integer FROM yappy_order
    UNION ALL SELECT 'auditHistory',count(*)::integer FROM individual_audit`);
  return {asOf, weeks: weeks.rows, inventory: inventory.rows};
}
