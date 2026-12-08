-- No "handed in on paper" mark any more (owner, 2026-12-08): a form filled in by
-- hand is typed into the ordinary form by staff (Registration tab, "Fill in").
-- The forms already marked on paper stay as they are (answers {"_paper": true});
-- they count until 31 August like any form and are replaced when filled in.
-- ASCII only.

drop function public.forms_on_paper(uuid, date);
drop function public.forms_on_paper_undo(uuid);
