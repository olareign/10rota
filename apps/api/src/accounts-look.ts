/* What on the connected accounts needs a look: accounts that signed their owner out, and posts that didn't go or may not have.
   A post that failed only because of a sign-out is covered by its account, so it isn't listed twice. */

const REAL = "join businesses b on b.id = x.business_id and not b.demo and b.removed_at is null";
const LAST = "(select max(l.at) from sends l where l.business_id = x.business_id and l.platform = x.platform and l.status = 'sent')";

export const ACCOUNTS = `select 'a:' || x.business_id || ':' || x.platform as id, b.id as "businessId", b.name as business, x.platform, x.name,
    case x.status when 'on' then 'fine' else 'signed_out' end as what, null as why, null as detail, x.connected_at as at, ${LAST} as "lastPost",
    coalesce(x.status = 'expired' and x.emailed_at > now() - interval '1 day', false) as emailed, false as "canCheck"
  from connections x ${REAL}`;
const POSTS = `select 's:' || x.business_id || ':' || x.platform || ':' || x.post_id, b.id, b.name, x.platform, coalesce(c.name, ''),
    x.status, x.why, x.detail, x.at, ${LAST}, x.told_at is not null,
    x.status = 'unsure' and (x.outside_id is not null or x.platform = 'facebook')
  from sends x ${REAL} left join connections c on c.business_id = x.business_id and c.platform = x.platform
  where x.status in ('failed','unsure') and x.at > now() - interval '30 days' and not (x.why = 'signed_out' and c.status is distinct from 'on')`;
export const LOOK = `${ACCOUNTS} where x.status = 'expired' union all ${POSTS}`;
export const LOOK_COUNT = `select count(*)::int from (${LOOK}) k`;
