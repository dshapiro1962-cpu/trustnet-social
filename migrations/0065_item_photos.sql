-- 0065 · your own photo of something you saved (v0.106.0)
--
-- dan, 29 Nov 2026: "give the option to add a photo but if no photo is added
-- the item should show as one with no photo". No Google photos for now.
--
-- A photo is the person's OWN: it sits in a private bucket, in a folder named
-- after them (<user id>/...), and belongs to THEIR recommendation
-- (recommendations.photo_path) - not to the shared item, which other people
-- hold too.
--
-- WHO CAN SEE IT: for now, only its owner. No screen shows other people's items
-- with photos yet. When one does (the circles feed, a shared list), reading
-- widens to the people the item is shared with, as dan decided - in its own
-- migration, with its own check, rather than granted in advance here.
--
-- Run each numbered statement on its own; each is idempotent.

-- 1
alter table public.recommendations add column if not exists photo_path text;

-- 2
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-photos', 'item-photos', false, 4194304, array['image/jpeg'])
on conflict (id) do nothing;

-- 3
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'item photos: owner reads') then
    create policy "item photos: owner reads" on storage.objects for select to authenticated
      using (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

-- 4
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'item photos: owner adds') then
    create policy "item photos: owner adds" on storage.objects for insert to authenticated
      with check (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

-- 5
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'item photos: owner replaces') then
    create policy "item photos: owner replaces" on storage.objects for update to authenticated
      using (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

-- 6
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'item photos: owner removes') then
    create policy "item photos: owner removes" on storage.objects for delete to authenticated
      using (bucket_id = 'item-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;
