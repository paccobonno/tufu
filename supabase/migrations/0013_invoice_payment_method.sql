-- 0013 : moyen de paiement d'une facture (espèces, virement, chèque, effet ; carte = paiement en ligne).
alter table invoices add column if not exists payment_method text
  check (payment_method in ('cash','transfer','cheque','bill','card'));
