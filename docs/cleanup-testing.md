# Dedicated fictional cleanup testing / Pruebas ficticias de limpieza

Use **Administration → Data retention** / **Administración → Conservación de datos** as an individually signed-in Camp Leadership user. Only choose weeks beginning **FICTIONAL CLEANUP / LIMPIEZA FICTICIA**, followed by your name (Jon or YinDi). Their regular 2027 examples are separate and must not be selected for cleanup testing.

Each tester has two weeks. Use today's cleanup cutoff (the dates below are eligible from September 30, 2026).

| Week / Semana | Initial proposal / Propuesta inicial | Preserved / Conservados |
| --- | --- | --- |
| 15 months / 15 meses | 6 move to restricted archive / 6 pasan al archivo restringido | 3 blocked: hold, positive fee, incomplete departure / 3 bloqueados: excepción, cargo, salida incompleta |
| 2 years / 2 años | 6 individual records removed; aggregate totals retained / 6 registros individuales eliminados; se conservan totales agregados | 1 active hold / 1 excepción activa |

## English

1. Choose your **15 months** week and prepare a proposal. Confirm the counts above. Preparing must not change the registrations.
2. Read the confirmation, check the approval box, and approve. Verify six initials-only records appear in the restricted archive. The original registrations disappear; the three blocked examples remain.
3. Choose your **2 years** week, prepare and approve. Verify six eligible records disappear and season/week totals appear. Your held example remains.
4. To test holds, use the reference on the active hold or copy a remaining registration reference. Add a hold with a fictional reason and review date. Prepare again: held records must not be removed. Release only your fictional hold with a reason, then prepare a new proposal. A previously prepared proposal must be rejected if records/holds changed.
5. Do not release holds or approve cleanup for regular camp examples. Positive-fee and incomplete-departure examples are intentionally blocked. Cleanup is irreversible; ask for a new dedicated fixture set if you need to repeat an approved run.

## Español

1. Seleccione su semana de **15 meses** y prepare una propuesta. Confirme los conteos indicados. Preparar la propuesta no debe cambiar las inscripciones.
2. Lea la confirmación, marque la casilla y apruebe. Deben aparecer seis registros con iniciales en el archivo restringido. Las inscripciones originales desaparecen; los tres ejemplos bloqueados permanecen.
3. Seleccione su semana de **2 años**, prepare y apruebe. Deben desaparecer los seis registros elegibles y aparecer los totales por temporada/semana. El ejemplo con excepción permanece.
4. Para probar excepciones, use la referencia de una excepción activa o copie una referencia de inscripción restante. Registre una excepción con motivo ficticio y fecha de revisión. Al preparar de nuevo, los registros protegidos no deben eliminarse. Libere solamente su excepción ficticia, indicando el motivo, y prepare una propuesta nueva. Si cambiaron datos o excepciones, la propuesta anterior debe rechazarse.
5. No libere excepciones ni apruebe limpiezas para los ejemplos habituales del campamento. Los ejemplos con cargo y salida incompleta están bloqueados intencionalmente. La limpieza es irreversible; solicite otro conjunto ficticio si necesita repetir una ejecución aprobada.

## Installation

The optional `db/fictional-cleanup-fixtures.sql` installs four dedicated weeks and 32 fictional registrations after migration 054. It is not included in automatic startup migrations or the base seed. Run it only in the authorized private fictional pilot, inside a transaction. Reapplication skips already installed weeks, including records subsequently archived/deleted; it never resets tester changes or recreates removed records. Reserved IDs 905401–905404 are checked for collisions before use. No coupons, real financial payments, Yappy orders, invitations or regular examples are created/modified.
