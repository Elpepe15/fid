const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

let pool;
function db(){
  if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL belum dikonfigurasi di Vercel.');
  if(!pool) pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false},max:5,idleTimeoutMillis:10000,connectionTimeoutMillis:10000});
  return pool;
}
const COOKIE='future_session';
const SESSION_SECONDS=60*60*24*7;
function b64(v){return Buffer.from(v).toString('base64url');}
function sign(value){const secret=process.env.SESSION_SECRET||'';if(secret.length<32)throw new Error('SESSION_SECRET wajib diisi dengan minimal 32 karakter.');return crypto.createHmac('sha256',secret).update(value).digest('base64url');}
function makeToken(user){const payload=b64(JSON.stringify({id:user.id,exp:Math.floor(Date.now()/1000)+SESSION_SECONDS}));return payload+'.'+sign(payload);}
function parseCookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return [x.slice(0,i),decodeURIComponent(x.slice(i+1))]}));}
function readToken(req){try{const token=parseCookies(req)[COOKIE];if(!token)return null;const [payload,signature]=token.split('.');if(!payload||!signature)return null;const expected=sign(payload);const a=Buffer.from(signature),b=Buffer.from(expected);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return null;const data=JSON.parse(Buffer.from(payload,'base64url').toString());if(data.exp<Math.floor(Date.now()/1000))return null;return data.id;}catch{return null;}}
function setCookie(res,token){res.setHeader('Set-Cookie',`${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_SECONDS}${process.env.NODE_ENV==='production'?'; Secure':''}`);}
function clearCookie(res){res.setHeader('Set-Cookie',`${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${process.env.NODE_ENV==='production'?'; Secure':''}`);}
function send(res,status,data){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));}
function body(req){return new Promise((resolve,reject)=>{let raw='';req.on('data',c=>{raw+=c;if(raw.length>1e6)reject(new Error('Payload terlalu besar.'));});req.on('end',()=>{try{resolve(raw?JSON.parse(raw):{});}catch{reject(new Error('Format JSON tidak valid.'));}});req.on('error',reject);});}
async function userFrom(req){const id=readToken(req);if(!id)return null;const q=await db().query('SELECT id, full_name, email, nis, role, created_at FROM profiles WHERE id=$1',[id]);return q.rows[0]||null;}
const TABLES={
 profiles:{columns:['id','full_name','email','nis','role','created_at'],write:['role'],sort:['created_at','full_name','email'],id:'id'},
 career_assessments:{columns:['id','user_id','answers','result_code','result_summary','created_at'],write:['answers','result_code','result_summary'],sort:['created_at'],id:'id'},
 career_plans:{columns:['id','user_id','goal','next_step','target_date','status','created_at'],write:['goal','next_step','target_date','status'],sort:['created_at'],id:'id'},
 consultation_requests:{columns:['id','student_id','counselor_id','topic','message','status','scheduled_at','private_notes','created_at'],write:['status','counselor_id','scheduled_at','private_notes'],sort:['created_at'],id:'id'},
 career_resources:{columns:['id','title','category','description','content_url','published','created_by','created_at'],write:['title','category','description','content_url','published'],sort:['created_at','title'],id:'id'},
 career_fields:{columns:['id','title','description','skills','education_path','created_at'],write:['title','description','skills','education_path'],sort:['title','created_at'],id:'id'}
};
function isStaff(user){return user.role==='admin'||user.role==='counselor';}
function fail(status,msg){const e=new Error(msg);e.status=status;throw e;}
function validateData(table,data,action,user){if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'Data tidak valid.');const allowed=TABLES[table].write;for(const k of Object.keys(data))if(!allowed.includes(k))fail(400,`Kolom ${k} tidak diizinkan.`);
 if(table==='profiles'&&user.role!=='admin')fail(403,'Hanya Admin yang dapat mengubah role.');
 if(table==='consultation_requests'&&!isStaff(user))fail(403,'Akses ditolak.');
 if(table==='career_fields'&&!isStaff(user))fail(403,'Hanya Guru BK/Admin yang dapat mengelola bidang karier.');
 if(table==='career_resources'&&user.role==='student')fail(403,'Akses ditolak.');
 if(table==='career_resources'&&user.role==='counselor'&&action!=='insert'){
   // Ownership is additionally enforced in SQL WHERE below.
 }
 if(table==='career_plans'&&action==='update'&&!['student','admin'].includes(user.role))fail(403,'Akses ditolak.');
}
function addFilters(where,values,filters,allowed){for(const f of (Array.isArray(filters)?filters:[])){if(!f||!allowed.includes(f.column))continue;values.push(f.value);where.push(`"${f.column}"=$${values.length}`);}}
async function dataApi(req,res,user){const input=await body(req);const table=input.table,action=input.action||'select';const spec=TABLES[table];if(!spec)fail(400,'Tabel tidak dikenal.');if(!['select','count','insert','update','delete'].includes(action))fail(400,'Operasi tidak didukung.');
 const values=[],where=[];addFilters(where,values,input.filters,spec.columns);
 // Enforce row-level access on the server; never trust client-supplied owner IDs.
 if(table==='profiles'){
   if(user.role==='student'){values.push(user.id);where.push(`id=$${values.length}`);}
   else if(user.role==='counselor'){
     values.push(user.id); const ownIdParam=`$${values.length}`;
     values.push('student'); const studentRoleParam=`$${values.length}`;
     where.push(`(id=${ownIdParam} OR role=${studentRoleParam})`);
   }
 } else if(table==='career_assessments'||table==='career_plans'){
   if(user.role==='student'){values.push(user.id);where.push(`user_id=$${values.length}`);}
 } else if(table==='consultation_requests'){
   if(user.role==='student'){values.push(user.id);where.push(`student_id=$${values.length}`);}
 } else if(table==='career_resources'){
   if(user.role==='student'){where.push('published=true');}
   if(user.role==='counselor'){values.push(user.id);where.push(`created_by=$${values.length}`);}
 }
 if(action==='count'){
   if(table==='career_fields'&&!isStaff(user))fail(403,'Akses ditolak.');
   const result=await db().query(`SELECT COUNT(*)::int AS count FROM ${table}`+(where.length?' WHERE '+where.join(' AND '):''),values);
   return send(res,200,{data:result.rows[0].count});
 }
 if(action==='select'){
   if(table==='career_fields'&&!isStaff(user)){} // public read
   else if(table==='career_fields'&&!isStaff(user))fail(403,'Akses ditolak.');
   let sql=`SELECT ${spec.columns.map(c=>`"${c}"`).join(',')} FROM ${table}`;
   if(where.length)sql+=' WHERE '+where.join(' AND ');
   if(input.order&&spec.sort.includes(input.order.column))sql+=` ORDER BY "${input.order.column}" ${input.order.ascending===false?'DESC':'ASC'}`;
   else if(spec.sort.includes('created_at'))sql+=' ORDER BY created_at DESC';
   const result=await db().query(sql,values);
   const rows=result.rows.map(r=>{if(table==='consultation_requests'&&user.role==='student')delete r.private_notes;return r;});
   return send(res,200,{data:rows});
 }
 if(action==='insert'){
   validateData(table,input.data,action,user);const data={...input.data};
   if(table==='profiles')fail(403,'Pembuatan profil hanya melalui registrasi.');
   if(table==='career_assessments'){delete data.user_id;data.user_id=user.id;}
   if(table==='career_plans'){delete data.user_id;data.user_id=user.id;}
   if(table==='consultation_requests'){delete data.student_id;data.student_id=user.id;data.status='pending';}
   if(table==='career_resources'){delete data.created_by;data.created_by=user.id;}
   const keys=Object.keys(data);if(!keys.length)fail(400,'Tidak ada data untuk disimpan.');
   const vals=keys.map(k=>data[k]);const cols=keys.map(k=>`"${k}"`).join(',');const marks=keys.map((_,i)=>`$${i+1}`).join(',');
   const result=await db().query(`INSERT INTO ${table} (${cols}) VALUES (${marks}) RETURNING ${spec.columns.map(c=>`"${c}"`).join(',')}`,vals);return send(res,201,{data:result.rows[0]});
 }
 if(!where.length)fail(400,'Filter wajib untuk operasi ubah/hapus.');
 validateData(table,input.data||{},action,user);
 if(table==='profiles'&&user.role!=='admin')fail(403,'Akses ditolak.');
 if(table==='consultation_requests'&&!isStaff(user))fail(403,'Akses ditolak.');
 if(table==='career_resources'&&user.role==='counselor'&&action==='delete'){} 
 if(action==='delete'){
   if(table==='profiles'){
     if(user.role!=='admin')fail(403,'Hanya Admin yang dapat menghapus akun.');
     const idFilter=(input.filters||[]).find(f=>f&&f.column==='id'&&f.value);
     if(!idFilter)fail(400,'ID akun wajib ditentukan untuk penghapusan.');
     if(String(idFilter.value)===String(user.id))fail(400,'Akun Admin yang sedang digunakan tidak dapat dihapus.');
     const result=await db().query('DELETE FROM profiles WHERE id=$1 RETURNING id',[idFilter.value]);
     return send(res,200,{data:result.rowCount});
   }
   if(table!=='career_resources'||user.role!=='admin'&&user.role!=='counselor')fail(403,'Penghapusan tidak diizinkan.');
   const result=await db().query(`DELETE FROM ${table} WHERE ${where.join(' AND ')} RETURNING ${spec.columns[0]}`,values);return send(res,200,{data:result.rowCount});
 }
 const data={...(input.data||{})};if(table==='consultation_requests'&&user.role==='counselor')data.counselor_id=user.id;const keys=Object.keys(data);if(!keys.length)fail(400,'Tidak ada perubahan.');
 const sets=keys.map(k=>{values.push(data[k]);return `"${k}"=$${values.length}`;});
 const result=await db().query(`UPDATE ${table} SET ${sets.join(',')} WHERE ${where.join(' AND ')} RETURNING ${spec.columns.map(c=>`"${c}"`).join(',')}`,values);return send(res,200,{data:result.rows[0]||null});
}
module.exports=async function handler(req,res){
 try{
  if(req.method!=='GET'&&req.headers.origin&&req.headers.host){const origin=new URL(req.headers.origin).host;if(origin!==req.headers.host)fail(403,'Permintaan lintas situs ditolak.');}
  const path=(req.url||'/').split('?')[0].replace(/^\/+|\/+$/g,'').split('/');
  if(path[0]!=='api')return send(res,404,{error:'Endpoint tidak ditemukan.'});
  const route=path.slice(1).join('/');
  if(route==='auth/register'&&req.method==='POST'){
    const b=await body(req);const full_name=String(b.full_name||'').trim(),email=String(b.email||'').trim().toLowerCase(),password=String(b.password||''),nis=String(b.nis||'').trim()||null;
    if(full_name.length<2||full_name.length>120)fail(400,'Nama lengkap minimal 2 karakter.');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Format email tidak valid.');if(password.length<8||Buffer.byteLength(password,'utf8')>72)fail(400,'Password harus minimal 8 karakter dan maksimal 72 byte.');
    const hash=await bcrypt.hash(password,12);const result=await db().query('INSERT INTO profiles(full_name,email,nis,role,password_hash) VALUES($1,$2,$3,$4,$5) RETURNING id,full_name,email,nis,role,created_at',[full_name,email,nis,'student',hash]);const user=result.rows[0];setCookie(res,makeToken(user));return send(res,201,{user});
  }
  if(route==='auth/login'&&req.method==='POST'){
    const b=await body(req);const email=String(b.email||'').trim().toLowerCase(),password=String(b.password||'');const result=await db().query('SELECT id,full_name,email,nis,role,created_at,password_hash FROM profiles WHERE email=$1',[email]);const user=result.rows[0];if(!user||!(await bcrypt.compare(password,user.password_hash)))fail(401,'Email atau password salah.');delete user.password_hash;setCookie(res,makeToken(user));return send(res,200,{user});
  }
  if(route==='auth/logout'&&req.method==='POST'){clearCookie(res);return send(res,200,{ok:true});}
  if(route==='auth/me'&&req.method==='GET'){const user=await userFrom(req);return send(res,200,{user:user||null});}
  if(route==='data'&&req.method==='POST'){const user=await userFrom(req);if(!user)fail(401,'Sesi berakhir. Silakan masuk kembali.');return await dataApi(req,res,user);}
  return send(res,404,{error:'Endpoint tidak ditemukan.'});
 }catch(error){console.error('Future.id API:',error.message);const status=error.status||(error.code==='23505'?409:500);const message=error.status?error.message:(error.code==='23505'?'Email atau NIS sudah terdaftar.':(error.message.includes('DATABASE_URL')?error.message:'Terjadi kesalahan server. Periksa konfigurasi database.'));return send(res,status,{error:message});}
};
