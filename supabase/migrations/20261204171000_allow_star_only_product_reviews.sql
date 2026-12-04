-- Permit verified buyers to submit a star-only product rating.
-- Written reviews remain optional; existing review text validation is preserved when text is provided.
alter table public.reviews
  alter column body drop not null;

alter table public.reviews
  drop constraint if exists reviews_body_length_check;

alter table public.reviews
  add constraint reviews_body_length_check
  check (
    body is null
    or (
      char_length(btrim(body)) >= 10
      and char_length(btrim(body)) <= 2000
    )
  );
