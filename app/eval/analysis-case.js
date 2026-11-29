// Synthetic seven-day shop fixture. Never run against the user's shop database.
import {observeStock} from '../server/analysis.js';
export function seedAnalysisCase(desk,now=new Date()){
 const db=desk.db;
 db.prepare('INSERT OR REPLACE INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,1)').run('Evaluation shop · synthetic demand','9000000000',now.toISOString());
 const date=days=>new Date(now.getTime()-days*86400000).toISOString();
 const request=(days,retailer,term,qty,id=null,kind='not_carried')=>db.prepare('INSERT INTO unmet_demand(retailer_id,term,product_id,kind,qty,created_at) VALUES (?,?,?,?,?,?)').run(retailer,term,id,kind,qty,date(days));
 for(let d=0;d<7;d++){
  const id=db.prepare("INSERT INTO orders(retailer_id,status,pickup_code,total,created_at,billed_at) VALUES (?,'billed','1234',322,?,?)").run(d%2+1,date(d),date(d)).lastInsertRowid;
  db.prepare('INSERT INTO order_lines(order_id,product_id,qty,price,product_name) VALUES (?,9,7,46,?)').run(id,'Sugar 1kg');
 }
 db.prepare('UPDATE products SET stock=3 WHERE id=9').run();
 for(const d of [0,1,2])observeStock(db,[9],new Date(date(d)));
 request(2,1,'Ginger biscuits',4);request(2,1,'GINGER BISCUITS',2);request(1,2,'ginger biscuits',6);
 request(0,3,'Green tea 250g',3);
 request(2,1,'Urad Dal 1kg',10,7,'out_of_stock');request(1,2,'Urad Dal 1kg',10,7,'out_of_stock');
 return {synthetic:true,expected:{sugar_buy_packs:56,ginger_trial_units:12,urad_buy_packs:24,watchlist:'Green tea 250g'}};
}
