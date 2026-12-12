
import {json,fail,requireAdmin} from '../_utils';

export async function onRequestGet({request,env}){

  if(!await requireAdmin(request,env)){
    return fail('لاگ اِن درکار ہے',401);
  }

  try{
    const tables=[
      'bookings',
      'stops',
      'segments',
      'seat_blocks'
    ];

    const backup={
      application:'Waraich Express',
      backup_version:1,
      created_at:new Date().toISOString(),
      database:'waraich-express-db',
      tables:{}
    };

    for(const table of tables){
      const result=await env.DB.prepare(
        `SELECT * FROM ${table}`
      ).all();

      backup.tables[table]=result.results;
    }

    return new Response(JSON.stringify(backup,null,2),{
      status:200,
      headers:{
        'Content-Type':'application/json; charset=utf-8',
        'Content-Disposition':'attachment; filename="waraich-express-backup.json"',
        'Cache-Control':'no-store'
      }
    });

  }catch(e){
    return fail('بیک اپ تیار نہیں ہوسکا: '+e.message,500);
  }
}
