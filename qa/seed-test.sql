-- Synthetic QA data for a LOCAL or TEST database only. Never run on production.
insert into categories (name, slug, sort_order, active) values
 ('Earbuds','earbuds',1,true), ('Chargers','chargers',2,true), ('Power Banks','power-banks',3,true)
on conflict do nothing;
insert into site_settings (id, brand_name, currency, phone, whatsapp_number, free_shipping_threshold, shipping_fee, cod_enabled, status)
values (1,'Buy N Try QA','PKR','03001234567','923001234567',5000,250,true,'published')
on conflict (id) do update set free_shipping_threshold=5000, shipping_fee=250, cod_enabled=true, whatsapp_number='923001234567', status='published';
insert into products (name, slug, category, price, quantity, stock_status, status, featured, free_shipping, is_demo, short_description, sku) values
 ('QA Earbuds','qa-earbuds','earbuds',2000,10,'in-stock','published',true,false,false,'Test earbuds','QA-EB-1'),
 ('QA Charger Last One','qa-charger-last','chargers',3000,1,'in-stock','published',false,false,false,'Only one in stock','QA-CH-1'),
 ('QA Power Bank','qa-power-bank','power-banks',6000,5,'in-stock','published',true,false,false,'Above free-shipping threshold','QA-PB-1'),
 ('QA Free Ship Cable','qa-free-ship','chargers',1500,5,'in-stock','published',false,true,false,'Free shipping flag','QA-FS-1'),
 ('QA Sold Out','qa-sold-out','earbuds',2500,0,'out-of-stock','published',false,false,false,'Out of stock','QA-SO-1'),
 ('QA Urdu Name test','qa-urdu','earbuds',1800,10,'in-stock','published',false,false,false,'Test','QA-UR-1');
insert into product_images (product_id, url, sort_order, source)
 select id, '/gadget/gadget-hero-audio.webp', 0, 'qa' from products;
