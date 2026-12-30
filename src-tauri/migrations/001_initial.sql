CREATE TABLE categories(id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, hidden INTEGER NOT NULL);
CREATE TABLE events(id TEXT PRIMARY KEY, title TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL CHECK(end>=start), category TEXT NOT NULL REFERENCES categories(id), color TEXT, notes TEXT NOT NULL);
CREATE INDEX event_dates ON events(start,end);
CREATE TABLE preferences(id INTEGER PRIMARY KEY CHECK(id=1), theme TEXT NOT NULL, revision INTEGER NOT NULL);
INSERT INTO preferences VALUES(1,'system',0);
INSERT INTO categories VALUES ('work','Work','#668BC2',0),('personal','Personal','#729C81',0),('travel','Travel','#C78C56',0),('health','Health','#C57474',0),('learning','Learning','#9A82BA',0),('important','Important','#B29F4D',0);
PRAGMA user_version=1;
