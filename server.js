// Local Food Marketplace - zero-dependency backend (Node 22.5+, built-in node:sqlite)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {DatabaseSync}=require('node:sqlite');
const db=new DatabaseSync(path.join(__dirname,'data.db'));
const SECRET=process.env.SECRET||crypto.randomBytes(32).toString('hex');
const PORT=process.env.PORT||3000;
db.exec(`PRAGMA journal_mode=WAL;
create table if not exists users(id integer primary key,name,email unique,phone,pass,role,createdAt);
create table if not exists businesses(id integer primary key,ownerId,name,type,cats,address,city,state,pin,lat,lng,tags,status,code,docs,rating,emoji,hours,createdAt,verifiedAt);
create table if not exists food(id integer primary key,businessId,name,type,description,emoji,price,discount,studentDiscount,available,createdAt);
create table if not exists orders(id text primary key,customerId,businessId,items,subtotal,discount,total,method,payStatus,status,createdAt);
create table if not exists certs(id integer primary key,businessId,name,number,issue,expiry,status,verifiedBy);`);

const hash=p=>{const s=crypto.randomBytes(16).toString('hex');return s+':'+crypto.scryptSync(p,s,32).toString('hex')};
const check=(p,h)=>{const[s,k]=h.split(':');return crypto.timingSafeEqual(crypto.scryptSync(p,s,32),Buffer.from(k,'hex'))};
const sign=o=>{const b=Buffer.from(JSON.stringify(o)).toString('base64url');return b+'.'+crypto.createHmac('sha256',SECRET).update(b).digest('base64url')};
const verify=t=>{try{const[b,s]=t.split('.');if(crypto.createHmac('sha256',SECRET).update(b).digest('base64url')!==s)return null;const o=JSON.parse(Buffer.from(b,'base64url'));return o.exp>Date.now()?o:null}catch{return null}};
const now=()=>new Date().toISOString();
const rnd=n=>crypto.randomBytes(n).toString('hex').toUpperCase().slice(0,4);
const q=(sql,...a)=>db.prepare(sql).all(...a), one=(sql,...a)=>db.prepare(sql).get(...a), run=(sql,...a)=>db.prepare(sql).run(...a);

// ---------- seed ----------
if(!one('select id from users limit 1')){
  const devPw=process.env.DEV_PASSWORD||crypto.randomBytes(6).toString('base64url');
  run('insert into users(name,email,phone,pass,role,createdAt) values(?,?,?,?,?,?)','Platform Developer','developer@foodmarket.local','',hash(devPw),'developer',now());
  console.log('\n>>> Developer login: developer@foodmarket.local / '+devPw+'  (set DEV_PASSWORD to choose your own)\n');
  const demo=hash('demo1234');
  ['Aarav','Diya','Rohan','Sneha','Kabir','Meera','Ishaan','Anaya','Vivaan','Tara'].forEach((n,i)=>
    run('insert into users(name,email,phone,pass,role,createdAt) values(?,?,?,?,?,?)',n+' Sharma',n.toLowerCase()+'@demo.com','98000000'+(10+i),demo,i<6?'student':'customer',now()));
  const B=[['ABC Food Corner','Fast Food','Fast Food,Snacks','🍔',.004,.006,4.6,'Student Friendly,Budget Friendly,Popular',[['Paneer Burger','Vegetarian',150,20,'🍔',10],['Cheese Pizza','Vegetarian',280,20,'🍕',10],['Chicken Wrap','Non-Vegetarian',170,10,'🌯',5],['Masala Fries','Snack',90,15,'🍟',10]]],
  ['Student Cafe','Cafe','Beverages,Snacks,Desserts','☕',-.006,.003,4.4,'Student Friendly,Budget Friendly',[['Cold Coffee','Beverage',110,25,'🥤',15],['Veg Sandwich','Vegetarian',80,10,'🥪',10],['Brownie','Dessert',100,20,'🍫',10],['Masala Chai','Beverage',30,0,'☕',0]]],
  ['Royal Restaurant','Restaurant','North Indian,Indian','🍛',.009,-.004,4.8,'Premium,Family Friendly,Non-Vegetarian',[['Paneer Butter Masala','Vegetarian',220,10,'🍛',5],['Butter Chicken','Non-Vegetarian',320,15,'🍗',5],['Garlic Naan','Main Course',45,0,'🫓',0],['Gulab Jamun','Dessert',80,10,'🍮',0]]],
  ['Campus Kitchen','Cloud Kitchen','Indian,South Indian,Healthy','🥗',-.003,-.008,4.3,'Student Friendly,Healthy Food,Vegetarian,Fast Delivery',[['Masala Dosa','Vegetarian',90,10,'🥞',10],['Healthy Bowl','Vegan',160,25,'🥗',10],['Veg Thali','Vegetarian',120,15,'🍱',15],['Idli Sambar','Vegetarian',60,0,'🍚',5]]],
  ['Food Hub','Food Stall','Chinese,Fast Food','🍜',.002,.011,4.1,'Budget Friendly,Popular,Fast Delivery',[['Veg Noodles','Vegetarian',100,10,'🍜',10],['Chilli Chicken','Non-Vegetarian',180,10,'🍗',5],['Momos','Snack',70,15,'🥟',10],['Fried Rice','Main Course',110,20,'🍚',10]]]];
  B.forEach((b,i)=>{
    const o=run('insert into users(name,email,phone,pass,role,createdAt) values(?,?,?,?,?,?)',b[0]+' Owner','owner'+(i+1)+'@demo.com','97000000'+i,demo,'business',now()).lastInsertRowid;
    const bid=run('insert into businesses(ownerId,name,type,cats,address,city,state,pin,lat,lng,tags,status,code,docs,rating,emoji,hours,createdAt,verifiedAt) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      o,b[0],b[1],b[2],(i+1)+' University Road','Gorakhpur','Uttar Pradesh','273001',26.7606+b[4],83.3732+b[5],b[7],'verified','BUS-'+rnd(2)+'-'+rnd(2)+'X','[]',b[6],b[3],'9:00 AM - 10:00 PM',now(),now()).lastInsertRowid;
    b[8].forEach(f=>run('insert into food(businessId,name,type,description,emoji,price,discount,studentDiscount,available,createdAt) values(?,?,?,?,?,?,?,?,?,?)',bid,f[0],f[1],'Freshly prepared '+f[0].toLowerCase()+' from '+b[0]+'.',f[4],f[2],f[3],f[5],1,now()));
    [['ISO 22000','ISO-'+(100000+i*7919)],['FSSAI License','FSSAI-'+(2000000+i*131)],['Hygiene Certified','HYG-'+(500+i)]].slice(0,i%3+1).forEach(c=>run('insert into certs(businessId,name,number,issue,expiry,status,verifiedBy) values(?,?,?,?,?,?,?)',bid,c[0],c[1],'2026-01-01','2027-12-31','Verified','developer'));
  });
  const c=one('select id from users where email=?','aarav@demo.com').id, f=q('select * from food where businessId=1');
  [['Completed','upi'],['Preparing','cod'],['Placed','card']].forEach(([s,m],i)=>{
    const it=[{id:f[i].id,name:f[i].name,qty:2,unit:Math.round(f[i].price*(1-f[i].discount/100))}],sub=f[i].price*2,tot=it[0].unit*2;
    run('insert into orders values(?,?,?,?,?,?,?,?,?,?,?)','ORD-'+rnd(3),c,1,JSON.stringify(it),sub,sub-tot,tot,m,m=='cod'?'pending':'paid',s,now());});
}

// ---------- helpers ----------
const FLOW={online:['Placed','Accepted','Preparing','Ready','Completed'],cod:['Placed','Accepted','Preparing','Ready','Out for Delivery','Delivered']};
const err=(c,m)=>{throw Object.assign(new Error(m),{c})};
const str=(v,max=120,req=true)=>{v=String(v??'').trim();if(req&&!v)err(400,'Missing required field');return v.slice(0,max)};
const num=(v,min,max)=>{v=Number(v);if(!Number.isFinite(v)||v<min||v>max)err(400,'Invalid number');return v};
const email=v=>{v=str(v,120).toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))err(400,'Invalid email');return v};
const pw=v=>{v=String(v||'');if(v.length<8)err(400,'Password must be at least 8 characters');return v};
const bizOf=u=>one('select * from businesses where ownerId=?',u.id);
const activeBiz=u=>{const b=bizOf(u);if(!b||b.status!=='verified')err(403,'Business is not verified');return b};
const unit=(f,role)=>Math.round(f.price*(1-Math.min(90,f.discount+(role==='student'?f.studentDiscount:0))/100));
const pubBiz=b=>({id:b.id,name:b.name,type:b.type,cats:b.cats,address:b.address,city:b.city,lat:b.lat,lng:b.lng,tags:b.tags,rating:b.rating,emoji:b.emoji,hours:b.hours,status:b.status,
  certs:q("select name,number,issue,expiry from certs where businessId=? and status='Verified'",b.id),maxDisc:one('select max(discount) m from food where businessId=? and available=1',b.id).m||0});
const mkCode=()=>{for(;;){const c='BUS-'+rnd(2)+rnd(2)+'-'+rnd(2)+rnd(1)+'X';if(!one('select id from businesses where code=?',c))return c}};
const foodIn=(w)=>q(`select f.* from food f join businesses b on b.id=f.businessId where b.status='verified' ${w}`);
const addUser=(name,em,phone,pass,role)=>{if(one('select id from users where email=?',em))err(409,'Email already registered');return run('insert into users(name,email,phone,pass,role,createdAt) values(?,?,?,?,?,?)',name,em,phone,hash(pass),role,now()).lastInsertRowid};
const tokenFor=u=>({token:sign({id:u.id,exp:Date.now()+864e5}),user:{id:u.id,name:u.name,email:u.email,role:u.role}});

const routes=[];const R=(m,p,roles,f)=>routes.push({m,p:new RegExp('^'+p+'$'),roles,f});
// public
R('POST','/api/signup',0,(b)=>{const role=b.role==='student'?'student':'customer';const id=addUser(str(b.name),email(b.email),str(b.phone,15),pw(b.password),role);return tokenFor(one('select * from users where id=?',id))});
R('POST','/api/login',0,(b)=>{const u=one('select * from users where email=?',str(b.email).toLowerCase());
  const ok=u&&check(String(b.password||''),u.pass);if(!ok)err(401,'Invalid email or password');
  const allowed={customer:['customer','student'],business:['business'],developer:['developer']}[b.portal]||[];if(!allowed.includes(u.role))err(403,'This account cannot use this login');
  if(u.role==='business'){const bz=bizOf(u);if(!bz||bz.status!=='verified')err(403,{pending:'Your business is awaiting developer verification.',rejected:'Your registration was rejected.',suspended:'Your business is suspended.'}[bz&&bz.status]||'Not verified');}
  return tokenFor(u)});
R('GET','/api/me',['customer','student','business','developer'],(b,u)=>({user:{id:u.id,name:u.name,email:u.email,role:u.role}}));
R('POST','/api/register-business',0,(b)=>{
  const em=email(b.email),id=addUser(str(b.owner),em,str(b.phone,15),pw(b.password),'business');
  const tags=Array.isArray(b.tags)?b.tags.map(t=>str(t,30)).join(','):'',cats=Array.isArray(b.cats)?b.cats.map(t=>str(t,30)).join(','):'';
  const docs=(Array.isArray(b.docs)?b.docs:[]).slice(0,6).map(d=>str(d,80));
  run('insert into businesses(ownerId,name,type,cats,address,city,state,pin,lat,lng,tags,status,docs,rating,emoji,hours,createdAt) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,str(b.name),str(b.type,30),cats,str(b.address,200),str(b.city,60),str(b.state,60),str(b.pin,10),num(b.lat??26.7606,-90,90),num(b.lng??83.3732,-180,180),tags,'pending',JSON.stringify(docs),4.0,'🍽️','9:00 AM - 10:00 PM',now());
  return {ok:true,status:'pending'}});
R('GET','/api/businesses',0,()=>q("select * from businesses where status='verified'").map(pubBiz));
R('GET','/api/food',0,()=>foodIn('and f.available=1'));
R('GET','/api/business/(\\d+)',0,(b,u,m)=>{const x=one("select * from businesses where id=? and status='verified'",m[1]);if(!x)err(404,'Not found');return {business:pubBiz(x),menu:q('select * from food where businessId=?',x.id)}});
// customer
R('POST','/api/orders',['customer','student'],(b,u)=>{
  const bz=one("select * from businesses where id=? and status='verified'",num(b.businessId,1,1e9));if(!bz)err(400,'Business unavailable');
  const method=['upi','card','netbanking','cod'].includes(b.method)?b.method:err(400,'Invalid payment method');
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>30)err(400,'Cart is empty');
  let sub=0,tot=0;const items=b.items.map(i=>{const f=one('select * from food where id=? and businessId=? and available=1',num(i.id,1,1e9),bz.id);if(!f)err(400,'Item unavailable');const qty=num(i.qty,1,50),un=unit(f,u.role);sub+=f.price*qty;tot+=un*qty;return {id:f.id,name:f.name,qty,unit:un}});
  const id='ORD-'+rnd(3)+rnd(1);run('insert into orders values(?,?,?,?,?,?,?,?,?,?,?)',id,u.id,bz.id,JSON.stringify(items),sub,sub-tot,tot,method,method==='cod'?'pending':'paid','Placed',now());
  return {id,total:tot,method}});
R('GET','/api/orders/mine',['customer','student'],(b,u)=>q('select o.*,b.name bname from orders o join businesses b on b.id=o.businessId where customerId=? order by createdAt desc',u.id).map(o=>({...o,items:JSON.parse(o.items),flow:FLOW[o.method==='cod'?'cod':'online']})));
// business
R('GET','/api/biz/me',['business'],(b,u)=>{const bz=bizOf(u);return {business:bz,code:bz.status==='verified'?bz.code:null}});
R('GET','/api/biz/dashboard',['business'],(b,u)=>{const bz=activeBiz(u),day=now().slice(0,10);
  const orders=q('select o.*,u.name cname from orders o join users u on u.id=o.customerId where businessId=? order by createdAt desc',bz.id).map(o=>({...o,items:JSON.parse(o.items),flow:FLOW[o.method==='cod'?'cod':'online']}));
  const today=orders.filter(o=>o.createdAt.startsWith(day)&&o.status!=='Rejected'),food=q('select * from food where businessId=? order by id desc',bz.id);
  return {business:bz,orders,food,stats:{todayOrders:today.length,todaySales:today.reduce((s,o)=>s+o.total,0),foodItems:food.length,activeDiscounts:food.filter(f=>f.discount>0).length,pending:orders.filter(o=>o.status==='Placed').length}}});
const foodBody=b=>[str(b.name,80),str(b.type,30),str(b.description,400,false),str(b.emoji||'🍽️',8),num(b.price,1,100000),Math.round(num(b.discount||0,0,90)),Math.round(num(b.studentDiscount||0,0,90)),b.available?1:0];
R('POST','/api/biz/food',['business'],(b,u)=>{const bz=activeBiz(u);run('insert into food(businessId,name,type,description,emoji,price,discount,studentDiscount,available,createdAt) values(?,?,?,?,?,?,?,?,?,?)',bz.id,...foodBody(b),now());return {ok:true}});
R('PUT','/api/biz/food/(\\d+)',['business'],(b,u,m)=>{const bz=activeBiz(u);if(!one('select id from food where id=? and businessId=?',m[1],bz.id))err(404,'Not found');run('update food set name=?,type=?,description=?,emoji=?,price=?,discount=?,studentDiscount=?,available=? where id=?',...foodBody(b),m[1]);return {ok:true}});
R('DELETE','/api/biz/food/(\\d+)',['business'],(b,u,m)=>{const bz=activeBiz(u);run('delete from food where id=? and businessId=?',m[1],bz.id);return {ok:true}});
R('POST','/api/orders/([A-Z0-9-]+)/status',['business'],(b,u,m)=>{const bz=activeBiz(u),o=one('select * from orders where id=? and businessId=?',m[1],bz.id);if(!o)err(404,'Not found');
  const flow=FLOW[o.method==='cod'?'cod':'online'],i=flow.indexOf(o.status);
  if(b.action==='reject'){if(o.status!=='Placed')err(400,'Only new orders can be rejected');run("update orders set status='Rejected' where id=?",o.id)}
  else{if(i<0||i>=flow.length-1)err(400,'Order is closed');const n=flow[i+1];run('update orders set status=?,payStatus=? where id=?',n,(n==='Completed'||n==='Delivered')?'paid':o.payStatus,o.id)}
  return {ok:true}});
// developer
R('GET','/api/dev/overview',['developer'],()=>{const c=s=>one(s).n;
  return {stats:{businesses:c('select count(*) n from businesses'),verified:c("select count(*) n from businesses where status='verified'"),pending:c("select count(*) n from businesses where status='pending'"),customers:c("select count(*) n from users where role='customer'"),students:c("select count(*) n from users where role='student'"),orders:c('select count(*) n from orders'),food:c('select count(*) n from food')},
  businesses:q('select b.*,u.name owner,u.email oemail,u.phone from businesses b join users u on u.id=b.ownerId order by b.id desc'),users:q("select id,name,email,phone,role,createdAt from users where role in ('customer','student')"),
  orders:q('select o.*,b.name bname,u.name cname from orders o join businesses b on b.id=o.businessId join users u on u.id=o.customerId order by createdAt desc limit 100').map(o=>({...o,items:JSON.parse(o.items)})),certs:q('select c.*,b.name bname from certs c join businesses b on b.id=c.businessId')}});
R('POST','/api/dev/business/(\\d+)/(verify|reject|suspend)',['developer'],(b,u,m)=>{const bz=one('select * from businesses where id=?',m[1]);if(!bz)err(404,'Not found');
  if(m[2]==='verify'){const code=bz.code||mkCode();run("update businesses set status='verified',code=?,verifiedAt=? where id=?",code,now(),bz.id);return {code}}
  run('update businesses set status=? where id=?',m[2]==='reject'?'rejected':'suspended',bz.id);return {ok:true}});
R('POST','/api/dev/certs',['developer'],(b,u)=>{if(!one('select id from businesses where id=?',num(b.businessId,1,1e9)))err(404,'Business not found');
  run('insert into certs(businessId,name,number,issue,expiry,status,verifiedBy) values(?,?,?,?,?,?,?)',b.businessId,str(b.name,80),str(b.number,60),str(b.issue,12),str(b.expiry,12),b.status==='Pending'?'Pending':'Verified',u.name);return {ok:true}});
R('DELETE','/api/dev/certs/(\\d+)',['developer'],(b,u,m)=>{run('delete from certs where id=?',m[1]);return {ok:true}});

// ---------- server ----------
const sec={'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'same-origin'};
http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(!url.pathname.startsWith('/api/')){if(req.method!=='GET'){res.writeHead(405);return res.end()}res.writeHead(200,{'content-type':'text/html; charset=utf-8',...sec});return res.end(fs.readFileSync(path.join(__dirname,'public','index.html')))}
  let body='';req.on('data',d=>{body+=d;if(body.length>2e5)req.destroy()});
  req.on('end',()=>{const send=(c,o)=>{res.writeHead(c,{'content-type':'application/json',...sec});res.end(JSON.stringify(o))};
    try{let r,m;for(const x of routes){if(x.m===req.method&&(m=url.pathname.match(x.p))){r=x;break}}
      if(!r)return send(404,{error:'Not found'});
      let u=null;const t=(req.headers.authorization||'').replace('Bearer ','');const tk=t&&verify(t);if(tk)u=one('select * from users where id=?',tk.id);
      if(r.roles){if(!u)return send(401,{error:'Please log in'});if(!r.roles.includes(u.role))return send(403,{error:'Forbidden'})}
      send(200,r.f(body?JSON.parse(body):{},u,m))}
    catch(e){if(e.c)return send(e.c,{error:e.message});console.error(e);send(e instanceof SyntaxError?400:500,{error:'Request failed'})}});
}).listen(PORT,()=>console.log('Food Marketplace running at http://localhost:'+PORT));
