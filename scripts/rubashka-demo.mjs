import { readFile } from "node:fs/promises";
import { productImage, rollbackMedia, withMediaTracking } from "../apps/api/media.ts";

const designs = [
  {name:"Ko‘k chiziqli ayollar ko‘ylagi",category:"Ko‘ylak",audience:"women",color:"Ko‘k",material:"Paxta va viskoza aralashmasi",price:189000,rating:4.8,reviews:34},
  {name:"Erkaklar uchun zig‘ir ko‘ylak",category:"Ko‘ylak",audience:"men",color:"Sutrang",material:"Yengil zig‘ir",price:229000,rating:4.7,reviews:28},
  {name:"Qora ayollar futbolkasi",category:"Futbolka",audience:"women",color:"Qora",material:"Yumshoq paxta",price:119000,rating:4.9,reviews:52},
  {name:"Zaytun rang erkaklar kurtkasi",category:"Kurtka",audience:"men",color:"Zaytun",material:"Paxta kanvas",price:349000,rating:4.6,reviews:19},
  {name:"Qora erkaklar polo ko‘ylagi",category:"Polo",audience:"men",color:"Qora",material:"Pike paxta",price:169000,rating:4.8,reviews:31},
  {name:"Bej ayollar trench paltosi",category:"Palto",audience:"women",color:"Bej",material:"Paxta gabardin",price:489000,rating:4.7,reviews:16},
  {name:"Ayollar ko‘k jinsi kurtkasi",category:"Kurtka",audience:"women",color:"Ko‘k",material:"Denim paxta",price:379000,rating:4.8,reviews:23},
  {name:"Kulrang erkaklar futbolkasi",category:"Futbolka",audience:"men",color:"Kulrang",material:"Paxta",price:129000,rating:4.5,reviews:14},
];

async function localImage(number, kind) {
  const bytes=await readFile(new URL(`../apps/web/images/${number}${kind}.webp`,import.meta.url));
  return productImage({image:bytes.toString("base64"),mime:"image/webp"});
}

export async function curateRubashkaDemo(db) {
  if(process.env.NODE_ENV==="production")throw Error("RUBASHKA demo curation is development only");
  // Repair older demo batches that restarted numbering at one. Keep SKU, orders and stock intact.
  await db.query(`WITH ranked AS (
    SELECT p.id,row_number() OVER(PARTITION BY p.name ORDER BY split_part(v.sku,'-',2)::int,p.id) pos,
           split_part(v.sku,'-',2)::int seed
    FROM products p JOIN product_attributes a ON a.product_id=p.id AND a.name='rubashka_demo_curated'
    JOIN product_variants v ON v.product_id=p.id AND v.sku ~ '^TEST-[0-9]+-0$'
    WHERE p.demo_rank IS NOT NULL AND p.description LIKE 'RUBASHKA mahalliy kolleksiyasi.%'
  ) UPDATE products p SET name=p.name||' · №'||(r.seed+1)
    FROM ranked r WHERE p.id=r.id AND r.pos>1`);
  await db.query(`UPDATE product_variants v SET color='Sutrang'
    FROM products p JOIN product_attributes a ON a.product_id=p.id AND a.name='rubashka_demo_curated'
    WHERE v.product_id=p.id AND v.sku ~ '^TEST-[0-9]+-[0-2]$' AND v.color='Oq'
      AND p.material='Yengil zig‘ir' AND p.description LIKE 'RUBASHKA mahalliy kolleksiyasi.%'
      AND p.demo_rank%8=2`);
  const candidates=await db.query(`SELECT p.id,p.name,p.description,p.material,p.status,p.store_id,p.category_id,
      min((regexp_match(v.sku,'^TEST-([0-9]+)-0$'))[1]::int) seed_number,
      (SELECT id FROM product_images WHERE product_id=p.id ORDER BY is_primary DESC,id LIMIT 1) image_id
    FROM products p JOIN stores s ON s.id=p.store_id
    JOIN product_variants v ON v.product_id=p.id
    WHERE p.status='PUBLISHED' AND p.deleted_at IS NULL
      AND p.demo_rank IS NULL AND p.name ~ '^Andijon ko‘ylagi [0-9]+$' AND p.description='Mahalliy paxta matosi'
      AND (SELECT count(*) FROM product_images WHERE product_id=p.id)=1 AND (SELECT count(*) FROM product_variants WHERE product_id=p.id)=3
      AND s.name LIKE 'Andijon atelyesi %'
      AND v.sku ~ '^TEST-[0-9]+-[0-2]$'
      AND NOT EXISTS(SELECT 1 FROM product_attributes a WHERE a.product_id=p.id AND a.name='rubashka_demo_curated')
      AND NOT EXISTS(SELECT 1 FROM variant_images vi JOIN product_variants pv ON pv.id=vi.variant_id WHERE pv.product_id=p.id)
    GROUP BY p.id HAVING count(*)=3 AND bool_and(p.name='Andijon ko‘ylagi '||(split_part(v.sku,'-',2)::int+1))
      AND bool_and(v.color=(ARRAY['Oq','Qora','Ko‘k'])[split_part(v.sku,'-',3)::int+1])
    ORDER BY seed_number,p.created_at,p.id`);
  if(!candidates.rowCount)return 0;
  const {rows:[{offset}]}=await db.query("SELECT coalesce(max(demo_rank),0) AS offset FROM products");
  const categoryNames=[...new Set([...designs.map(item=>item.category),"Bolalar kiyimi"])];
  const categoryIds=new Map();
  for(const name of categoryNames){
    const {rows:[category]}=await db.query("INSERT INTO categories(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id",[name]);
    categoryIds.set(name,category.id);
  }
  await db.query("BEGIN");
  try {
    await withMediaTracking(async()=>{
      for(const [position,product] of candidates.rows.entries()){
        const index=Number(offset)+position;
        const design=designs[index%designs.length];
        const number=index+1;
        const kids=index>=8&&index%5===2;
        const chosenCategory=kids?"Bolalar kiyimi":design.category;
        const suffix=index<8?"":index>=40?" · №"+(product.seed_number+1):` — ${["kundalik", "yangi mavsum", "shahar uslubi", "asosiy kolleksiya"][(Math.floor(index/8)-1)%4]}`;
        const modelKey=index<8?await localImage(index+1,""):null;
        const flatKey=await localImage(index%8+1,"-flat");
        const name=kids?`Bolalar uchun ${design.color.toLowerCase()} ${design.category.toLowerCase()}${suffix}`:design.name+suffix;
        const description=`RUBASHKA mahalliy kolleksiyasi. ${kids?"Bolalar uchun qulay bichim. ":""}Kundalik kiyishga mos, puxta tikilgan va qulay bichim.`;
        await db.query(`UPDATE products SET name=$2,description=$3,material=$4,category_id=$5,audience=$6,
            demo_rating=$7,demo_reviews=$8,demo_rank=$9
          WHERE id=$1`,[product.id,name,description,design.material,categoryIds.get(chosenCategory),kids?"kids":design.audience,design.rating,design.reviews,number]);
        const variants=await db.query("SELECT id FROM product_variants WHERE product_id=$1 ORDER BY sku",[product.id]);
        for(const [variantIndex,variant] of variants.rows.entries()){
          if(offset>0){
            await db.query("UPDATE product_variants SET color=$2 WHERE id=$1",[variant.id,design.color]);
            continue;
          }
          const base=design.price+variantIndex*5000;
          const sale=(index===0||index===3)?Math.floor(base*.9):null;
          await db.query("UPDATE product_variants SET color=$2,price=$3,sale_price=$4 WHERE id=$1",[variant.id,design.color,base,sale]);
        }
        if(modelKey){
          if(product.image_id)await db.query("UPDATE product_images SET object_key=$2,is_primary=true,tryon=false,visual_features=NULL WHERE id=$1",[product.image_id,modelKey]);
          else await db.query("INSERT INTO product_images(product_id,object_key,is_primary,tryon) VALUES($1,$2,true,false)",[product.id,modelKey]);
          await db.query("INSERT INTO product_images(product_id,object_key,is_primary,tryon) VALUES($1,$2,false,true)",[product.id,flatKey]);
        }else if(product.image_id){
          await db.query("UPDATE product_images SET object_key=$2,is_primary=true,tryon=true,visual_features=NULL WHERE id=$1",[product.image_id,flatKey]);
        }else await db.query("INSERT INTO product_images(product_id,object_key,is_primary,tryon) VALUES($1,$2,true,true)",[product.id,flatKey]);
        await db.query("INSERT INTO product_attributes(product_id,name,value) VALUES($1,'rubashka_demo_curated',$2) ON CONFLICT(product_id,name) DO UPDATE SET value=excluded.value",[product.id,String(number)]);
      }
    });
    await db.query("COMMIT");
  }catch(error){
    await db.query("ROLLBACK");await rollbackMedia();throw error;
  }
  return candidates.rowCount;
}
