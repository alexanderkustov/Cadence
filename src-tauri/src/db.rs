use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
pub type Result<T> = std::result::Result<T, String>;
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Category {
    pub id: String,
    pub name: String,
    pub color: String,
    pub hidden: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Event {
    pub id: String,
    pub title: String,
    pub start: String,
    pub end: String,
    pub category: String,
    pub color: Option<String>,
    pub notes: String,
}
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Plan {
    pub categories: Vec<Category>,
    pub events: Vec<Event>,
    pub theme: String,
}
#[derive(Serialize)]
pub struct Snapshot {
    pub revision: i64,
    pub plan: Plan,
    pub undo: bool,
    pub redo: bool,
}
pub struct Store {
    db: Connection,
    undo: Vec<Plan>,
    redo: Vec<Plan>,
    history_revision: Option<i64>,
}
fn err(e: rusqlite::Error) -> String {
    e.to_string()
}
fn color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
}
fn date(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.len() != 10
        || !bytes.iter().enumerate().all(|(i, b)| {
            if i == 4 || i == 7 {
                *b == b'-'
            } else {
                b.is_ascii_digit()
            }
        })
    {
        return false;
    }
    let y: u32 = s[..4].parse().unwrap();
    let m: usize = s[5..7].parse().unwrap();
    let d: u32 = s[8..].parse().unwrap();
    let leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0);
    y > 0
        && (1..=12).contains(&m)
        && d >= 1
        && d <= [
            31,
            if leap { 29 } else { 28 },
            31,
            30,
            31,
            30,
            31,
            31,
            30,
            31,
            30,
            31,
        ][m - 1]
}
impl Plan {
    pub fn validate(&self) -> Result<()> {
        if !matches!(self.theme.as_str(), "light" | "dark" | "system") || self.categories.is_empty()
        {
            return Err("The plan needs a valid appearance and at least one category.".into());
        }
        let mut cats = HashSet::new();
        for c in &self.categories {
            if c.id.is_empty()
                || c.name.trim().is_empty()
                || !color(&c.color)
                || !cats.insert(&c.id)
            {
                return Err("Invalid category in plan.".into());
            }
        }
        let mut ids = HashSet::new();
        for e in &self.events {
            if e.title.trim().is_empty()
                || !date(&e.start)
                || !date(&e.end)
                || e.end < e.start
                || !cats.contains(&e.category)
                || e.id.is_empty()
                || !ids.insert(&e.id)
                || e.color.as_deref().is_some_and(|v| !color(v))
            {
                return Err("Check the event title, dates, category and color.".into());
            }
        }
        Ok(())
    }
}
impl Store {
    pub fn open(db: Connection) -> Result<Self> {
        db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;")
            .map_err(err)?;
        let tx = db.unchecked_transaction().map_err(err)?;
        let version: i64 = tx
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(err)?;
        match version {
            0 => tx
                .execute_batch(include_str!("../migrations/001_initial.sql"))
                .map_err(err)?,
            1 => (),
            _ => return Err("Database requires a newer Cadence version.".into()),
        };
        tx.commit().map_err(err)?;
        Ok(Self {
            db,
            undo: vec![],
            redo: vec![],
            history_revision: None,
        })
    }
    pub fn read(&self) -> Result<Snapshot> {
        let tx = self.db.unchecked_transaction().map_err(err)?;
        let (revision, theme) = tx
            .query_row(
                "SELECT revision,theme FROM preferences WHERE id=1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(err)?;
        let categories = tx
            .prepare("SELECT id,name,color,hidden FROM categories ORDER BY rowid")
            .map_err(err)?
            .query_map([], |r| {
                Ok(Category {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    color: r.get(2)?,
                    hidden: r.get(3)?,
                })
            })
            .map_err(err)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(err)?;
        let events = tx
            .prepare("SELECT id,title,start,end,category,color,notes FROM events ORDER BY rowid")
            .map_err(err)?
            .query_map([], |r| {
                Ok(Event {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    start: r.get(2)?,
                    end: r.get(3)?,
                    category: r.get(4)?,
                    color: r.get(5)?,
                    notes: r.get(6)?,
                })
            })
            .map_err(err)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(err)?;
        tx.commit().map_err(err)?;
        Ok(Snapshot {
            revision,
            plan: Plan {
                theme,
                events,
                categories,
            },
            undo: self.history_revision == Some(revision) && !self.undo.is_empty(),
            redo: self.history_revision == Some(revision) && !self.redo.is_empty(),
        })
    }
    pub fn change(&mut self, rev: i64, plan: Option<Plan>, action: &str) -> Result<Snapshot> {
        let old = self.read()?;
        if self.history_revision != Some(old.revision) {
            self.undo.clear();
            self.redo.clear();
        }
        if old.revision != rev {
            return Err("The plan changed in another window. Reload before editing.".into());
        }
        let next = match action {
            "save" => plan,
            "undo" => self.undo.last().cloned(),
            "redo" => self.redo.last().cloned(),
            _ => None,
        }
        .ok_or("Nothing to apply")?;
        next.validate()?;
        let tx = self.db.transaction().map_err(err)?;
        if tx
            .execute(
                "UPDATE preferences SET revision=revision+1,theme=? WHERE revision=?",
                params![next.theme, rev],
            )
            .map_err(err)?
            != 1
        {
            return Err("Plan changed in another window.".into());
        }
        for c in &next.categories {
            tx.execute("INSERT INTO categories VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,color=excluded.color,hidden=excluded.hidden WHERE name!=excluded.name OR color!=excluded.color OR hidden!=excluded.hidden",params![c.id,c.name,c.color,c.hidden]).map_err(err)?;
        }
        let keep: HashSet<_> = next.events.iter().map(|e| &e.id).collect();
        for e in &old.plan.events {
            if !keep.contains(&e.id) {
                tx.execute("DELETE FROM events WHERE id=?", [&e.id])
                    .map_err(err)?;
            }
        }
        for e in &next.events {
            tx.execute("INSERT INTO events VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,start=excluded.start,end=excluded.end,category=excluded.category,color=excluded.color,notes=excluded.notes WHERE (title,start,end,category,color,notes) IS NOT (excluded.title,excluded.start,excluded.end,excluded.category,excluded.color,excluded.notes)",params![e.id,e.title,e.start,e.end,e.category,e.color,e.notes]).map_err(err)?;
        }
        for c in &old.plan.categories {
            if !next.categories.iter().any(|x| x.id == c.id) {
                tx.execute("DELETE FROM categories WHERE id=?", [&c.id])
                    .map_err(err)?;
            }
        }
        tx.commit().map_err(err)?;
        self.history_revision = Some(rev + 1);
        match action {
            "undo" => {
                self.undo.pop();
                self.redo.push(old.plan)
            }
            "redo" => {
                self.redo.pop();
                self.undo.push(old.plan)
            }
            _ => {
                self.redo.clear();
                if self.undo.len() == 32 {
                    self.undo.remove(0);
                }
                self.undo.push(old.plan)
            }
        }
        self.read()
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn actual_file_roundtrip() {
        let p = std::env::temp_dir().join(format!("cadence-test-{}.sqlite", std::process::id()));
        let mut s = Store::open(Connection::open(&p).unwrap()).unwrap();
        let orig = s.read().unwrap();
        let mut plan = orig.plan.clone();
        plan.events.push(Event {
            id: "event".into(),
            category: "work".into(),
            title: "Trip".into(),
            start: "2028-02-29".into(),
            end: "2029-01-04".into(),
            notes: "note".into(),
            color: None,
        });
        s.change(orig.revision, Some(plan.clone()), "save").unwrap();
        assert!(s
            .change(orig.revision, Some(orig.plan.clone()), "save")
            .is_err());
        assert_eq!(
            s.change(orig.revision + 1, None, "undo").unwrap().plan,
            orig.plan
        );
        assert_eq!(
            s.change(orig.revision + 2, None, "redo").unwrap().plan,
            plan
        );
        let mut bad = plan.clone();
        bad.events[0].start = "2027-02-29".into();
        assert!(s.change(orig.revision + 3, Some(bad), "save").is_err());
        drop(s);
        let reopened = Store::open(Connection::open(&p).unwrap()).unwrap();
        assert_eq!(reopened.read().unwrap().plan, plan);
        drop(reopened);
        std::fs::remove_file(p).unwrap();
    }
    #[test]
    fn century_dates() {
        assert!(date("2000-02-29"));
        assert!(!date("2100-02-29"));
        assert!(!date("2026-04-31"));
        assert!(!date("0000-01-01"));
    }
}
