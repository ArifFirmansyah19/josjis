-- Seluruh isi detail beberapa PK dalam satu permintaan, supaya cepat di jaringan HP.
-- Sebelumnya 8 permintaan dalam dua tahap berurutan. Hanya membaca, dan berjalan dengan
-- hak pengguna (RLS): MKS hanya mendapat PK miliknya.
-- p_ref: sertakan daftar notaris, asuradur, dan master dokumen.
create or replace function public.pk_detail_lengkap(p_ids uuid[], p_ref boolean default false)
returns jsonb language sql stable security invoker set search_path to '' as $$
  select jsonb_build_object(
    'pk', coalesce((
      select jsonb_object_agg(p.id, jsonb_build_object(
        'pk', to_jsonb(p),
        'related', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.pk_related_party r where r.pk_id = p.id), '[]'),
        'asuransi', coalesce((select jsonb_agg(to_jsonb(s)) from public.pk_asuransi s where s.pk_id = p.id), '[]'),
        'dokumen', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'pk_id', d.pk_id, 'document_id', d.document_id,
          'status', d.status, 'rejection_note', d.rejection_note, 'expired_at', d.expired_at)) from public.pk_dokumen d where d.pk_id = p.id), '[]'),
        'agunan', coalesce((
          select jsonb_agg(to_jsonb(a) || jsonb_build_object(
            'master', (select to_jsonb(m) from public.agunan m where m.id = a.agunan_id),
            'pengikatan', (select to_jsonb(i) from public.agunan_pengikatan i where i.pk_agunan_id = a.id limit 1),
            'migrasi', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from public.pk_agunan_migrasi g where g.agunan_id = a.id), '[]')
          ) order by a.created_at) from public.pk_agunan a where a.pk_id = p.id), '[]')
      )) from public.pk p where p.id = any (p_ids[1:20])), '{}'),
    'ref', case when p_ref then jsonb_build_object(
      'notaris', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'nama_notaris', n.nama_notaris, 'kabupaten', n.kabupaten, 'nomor_rekening', n.nomor_rekening) order by n.nama_notaris) from public.notaris n), '[]'),
      'asuradur', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'nama_asuradur', u.nama_asuradur, 'nomor_rekening_giro', u.nomor_rekening_giro, 'jenis_asuransi', u.jenis_asuransi) order by u.nama_asuradur) from public.asuradur u), '[]'),
      'dokumen', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'kode', k.kode, 'nama', k.nama, 'kategori', k.kategori) order by k.kategori, k.nama) from public.master_dokumen k where k.aktif), '[]')
    ) end);
$$;
revoke all on function public.pk_detail_lengkap(uuid[], boolean) from public, anon;
grant execute on function public.pk_detail_lengkap(uuid[], boolean) to authenticated;
