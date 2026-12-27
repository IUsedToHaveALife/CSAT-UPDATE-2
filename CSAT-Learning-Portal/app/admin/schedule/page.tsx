import { notFound, redirect } from 'next/navigation';

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS !== '1') notFound();

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
    else if (value !== undefined) query.set(key, value);
  }
  redirect('/admin/dashboard' + (query.size ? '?' + query : '') + '#calendar');
}
