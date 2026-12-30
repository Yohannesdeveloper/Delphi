-- Add optional post picture / thumbnail URL or data URI to markets

alter table public.markets
  add column if not exists image_url text;
