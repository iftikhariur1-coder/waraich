
import {json,fail,requireAdmin} from '../_utils';

export async function onRequestGet({request,env}){
  if(!await requireAdmin(request,env)){
    return fail('لاگ اِن درکار ہے',401);
  }

  const [b,s]=await Promise.all([
    env.DB.prepare(`
      SELECT
        COALESCE(b.group_code,b.booking_code) AS booking_code,
        COALESCE(b.group_code,b.booking_code) AS group_code,
        MAX(b.passenger_name) AS passenger_name,
        MAX(b.phone) AS phone,
        MAX(b.travel_date) AS travel_date,
        MAX(a.name) AS from_name,
        MAX(c.name) AS to_name,
        GROUP_CONCAT(b.seat_no, ', ') AS seat_no,
        COUNT(*) AS seat_count,
        SUM(b.fare) AS fare,
        MAX(b.status) AS status,
        MAX(b.created_at) AS created_at
      FROM bookings b
      JOIN stops a ON a.id=b.from_stop_id
      JOIN stops c ON c.id=b.to_stop_id
      GROUP BY COALESCE(b.group_code,b.booking_code)
      ORDER BY MAX(b.created_at) DESC
      LIMIT 500
    `).all(),

    env.DB.prepare(`
      SELECT
        COUNT(DISTINCT COALESCE(group_code,booking_code)) AS total,
        COUNT(DISTINCT CASE WHEN status='pending'
          THEN COALESCE(group_code,booking_code) END) AS pending,
        COUNT(DISTINCT CASE WHEN status='approved'
          THEN COALESCE(group_code,booking_code) END) AS approved,
        COALESCE(SUM(CASE WHEN status='approved'
          THEN fare ELSE 0 END),0) AS revenue
      FROM bookings
    `).first()
  ]);

  return json({
    bookings:b.results,
    stats:s
  });
}
