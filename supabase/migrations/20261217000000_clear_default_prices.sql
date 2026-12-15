-- There is no fixed pricing, so new leads no longer start with a placeholder price.
-- This clears the old placeholder (GBP 1,200 a month and GBP 500 setup) from leads nobody has
-- quoted yet. It only touches deals still at Sheet lead or Callback that carry exactly both
-- placeholder values, so a price you typed yourself is left alone. Safe to run more than once.
update public."Deal"
   set "customMrr" = 0, "customSetupFee" = 0
 where "customMrr" = 1200
   and "customSetupFee" = 500
   and "stage" in ('SHEET_LEAD', 'ATTEMPTING');
