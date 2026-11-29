/* Future.id API client — no Supabase SDK */
class FutureQuery {
  constructor(table){ this.table=table; this.action='select'; this.data=null; this.filters=[]; this.sort=null; this.one=false; }
  select(){ this.action='select'; return this; }
  count(){ this.action='count'; return this; }
  insert(data){ this.action='insert'; this.data=data; return this; }
  update(data){ this.action='update'; this.data=data; return this; }
  delete(){ this.action='delete'; return this; }
  eq(column,value){ this.filters.push({column,value}); return this; }
  order(column,opts={}){ this.sort={column,ascending:opts.ascending!==false}; return this; }
  single(){ this.one=true; return this; }
  async execute(){
    try {
      const response=await fetch('/api/data',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({table:this.table,action:this.action,data:this.data,filters:this.filters,order:this.sort})});
      const payload=await response.json().catch(()=>({error:'Respons server tidak valid.'}));
      if(!response.ok) return {data:null,error:{message:payload.error||'Permintaan gagal.'}};
      let data=payload.data??null;if(this.one&&Array.isArray(data))data=data[0]??null;
      return {data,error:null};
    } catch(error){ return {data:null,error:{message:'Tidak dapat menghubungi server. Periksa koneksi internet.'}}; }
  }
  then(resolve,reject){ return this.execute().then(resolve,reject); }
}
window.futureAPI={
  from(table){return new FutureQuery(table);},
  auth:{
    async getSession(){try{const r=await fetch('/api/auth/me',{credentials:'same-origin'});const j=await r.json();return {data:{session:j.user?{user:j.user}:null},error:null};}catch(e){return {data:{session:null},error:e};}},
    async signOut(){await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'});return {error:null};}
  }
};
