CREATE TABLE users (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password TEXT, google_sub TEXT UNIQUE, role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','staff','admin')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_user ON sessions(user_id);
--> statement-breakpoint
CREATE TABLE oauth (state TEXT PRIMARY KEY NOT NULL, nonce TEXT NOT NULL, verifier TEXT NOT NULL, destination TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE attempts (id TEXT PRIMARY KEY NOT NULL, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE products (
 id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL,category TEXT NOT NULL,description TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>0),sale INTEGER CHECK(sale>0 AND sale<price),stock INTEGER NOT NULL CHECK(stock>=0),
 image TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),version INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE media (id TEXT PRIMARY KEY NOT NULL, mime TEXT NOT NULL, bytes TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE shipping (id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL,low TEXT NOT NULL,high TEXT NOT NULL,
 fee INTEGER NOT NULL CHECK(fee>=0),days INTEGER NOT NULL CHECK(days>=0), version INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE settings (id INTEGER PRIMARY KEY NOT NULL CHECK(id=1), live INTEGER NOT NULL DEFAULT 0 CHECK(live IN (0,1)),
 address TEXT NOT NULL, phone TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE orders (
 id TEXT PRIMARY KEY NOT NULL, customer TEXT NOT NULL REFERENCES users(id), nonce TEXT NOT NULL,
 receiver TEXT NOT NULL, phone TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('pickup','delivery')),address TEXT NOT NULL,
 fee INTEGER NOT NULL CHECK(fee>=0),days INTEGER NOT NULL,subtotal INTEGER NOT NULL CHECK(subtotal>0),
 method TEXT NOT NULL CHECK(method IN ('pix','receipt')),pix TEXT,paid INTEGER NOT NULL DEFAULT 0 CHECK(paid IN (0,1)),
 demo INTEGER NOT NULL CHECK(demo IN (0,1)),status TEXT NOT NULL DEFAULT 'received',created INTEGER NOT NULL, UNIQUE(customer,nonce)
);
--> statement-breakpoint
CREATE INDEX orders_customer ON orders(customer,created);
--> statement-breakpoint
CREATE TABLE lines (order_id TEXT NOT NULL REFERENCES orders(id), product TEXT NOT NULL REFERENCES products(id),
 name TEXT NOT NULL, unit INTEGER NOT NULL CHECK(unit>0), qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 99),PRIMARY KEY(order_id,product));
--> statement-breakpoint
CREATE TABLE transaction_guard (ok INTEGER NOT NULL CONSTRAINT current_values CHECK(ok=1));
