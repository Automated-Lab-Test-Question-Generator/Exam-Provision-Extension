const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const dbPath = path.join(__dirname, "..", "database", "labquest.db");

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    // console.error("Error connecting to SQLite DB:", err);
  } else {
    // console.log("Connected to SQLite database.");
  }
});

db.exec(`
  CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT
  );

  CREATE TABLE IF NOT EXISTS papers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    teacher_id INTEGER,
    paper_type INTEGER,
    created_at TEXT
  );


  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paper_id INTEGER,
    part INTEGER,
    question_text TEXT,
    image_path TEXT,
    FOREIGN KEY (paper_id) REFERENCES papers(id)
 );


    CREATE TABLE IF NOT EXISTS students (
                usn TEXT PRIMARY KEY,
                system_number INTEGER NOT NULL
            );


    CREATE TABLE IF NOT EXISTS papers_students (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                paper_id INTEGER NOT NULL,
                usn TEXT NOT NULL,
                q_attempt_1 TEXT,          
                q_changed TEXT,   
                q_changed_flag INTEGER DEFAULT 0,            
                attempt_start_time TEXT,      
                cheated_flag INTEGER DEFAULT 0,
                UNIQUE (paper_id, usn),
                FOREIGN KEY (paper_id) REFERENCES papers(id),
                FOREIGN KEY (usn) REFERENCES students(usn)
            );

      CREATE TABLE IF NOT EXISTS assignments (
        paper_id INTEGER NOT NULL,
        system_number INTEGER NOT NULL,
        part INTEGER NOT NULL, 
        question_id INTEGER NOT NULL,
        usn TEXT NOT NULL,
        assigned_at TEXT,
        PRIMARY KEY (paper_id, system_number, part), 
        FOREIGN KEY (paper_id) REFERENCES papers(id),
        FOREIGN KEY (question_id) REFERENCES questions(id),
        FOREIGN KEY (usn) REFERENCES students(usn)
    );


`);

// Add is_live column to papers
db.run(
  `
    ALTER TABLE papers ADD COLUMN is_live INTEGER DEFAULT 0;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding is_live column to papers:", err.message);
    }
  },
);

// Add q_changed_time column for the timer reset
db.run(
  `
    ALTER TABLE papers_students ADD COLUMN q_changed_time TEXT;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding q_changed_time column:", err.message);
    }
  },
);

// ⭐ NEW: Add marks columns to papers table (paper-level configuration)
db.run(
  `
    ALTER TABLE papers ADD COLUMN total_marks INTEGER DEFAULT 50;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding total_marks column to papers:", err.message);
    }
  },
);

db.run(
  `
    ALTER TABLE papers ADD COLUMN marks_deducted_on_change INTEGER DEFAULT 7;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding marks_deducted_on_change column to papers:", err.message);
    }
  },
);

// ⭐ NEW: Add original and changed question columns to papers_students
db.run(
  `
    ALTER TABLE papers_students ADD COLUMN p1_original_question INTEGER DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding p1_original_question column:", err.message);
    }
  },
);

db.run(
  `
    ALTER TABLE papers_students ADD COLUMN p2_original_question INTEGER DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding p2_original_question column:", err.message);
    }
  },
);

db.run(
  `
    ALTER TABLE papers_students ADD COLUMN p1_changed_question INTEGER DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding p1_changed_question column:", err.message);
    }
  },
);

db.run(
  `
    ALTER TABLE papers_students ADD COLUMN p2_changed_question INTEGER DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding p2_changed_question column:", err.message);
    }
  },
);

// ⭐ NEW: Add marks columns to papers_students table (student-level marks)
db.run(
  `
    ALTER TABLE papers_students ADD COLUMN marks_during_exam INTEGER DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding marks_during_exam column:", err.message);
    }
  },
);

db.run(
  `
    ALTER TABLE papers_students ADD COLUMN marks_entered_by_teacher INTEGER DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding marks_entered_by_teacher column:", err.message);
    }
  },
);

// NEW: Add crashed_flag column for system crash recovery
db.run(
  `
    ALTER TABLE papers_students ADD COLUMN crashed_flag INTEGER DEFAULT 0;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding crashed_flag column:", err.message);
    }
  },
);

// p3 and p4 support for papers with more than 2 parts
[
  "p3_original_question",
  "p4_original_question",
  "p3_changed_question",
  "p4_changed_question",
].forEach((col) => {
  db.run(`ALTER TABLE papers_students ADD COLUMN ${col} INTEGER DEFAULT NULL`, (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error(`Error adding ${col} column:`, err.message);
    }
  });
});

// Reason text when cheated_flag is set
db.run(
  `
    ALTER TABLE papers_students ADD COLUMN cheat_reason TEXT DEFAULT NULL;
`,
  (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      // console.error("Error adding cheat_reason column:", err.message);
    }
  },
);

db.run(
  `
    CREATE TABLE IF NOT EXISTS paper_mark_phases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        paper_id INTEGER NOT NULL,
        phase_name TEXT NOT NULL,
        max_marks INTEGER NOT NULL,
        deduct_on_change INTEGER DEFAULT 0,
        FOREIGN KEY (paper_id) REFERENCES papers(id)
    );
`,
  (err) => {
    if (err) {
      // console.error("Error creating paper_mark_phases:", err.message);
    }
  },
);

db.run(
  `
    CREATE TABLE IF NOT EXISTS student_phase_marks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        paper_id INTEGER NOT NULL,
        usn TEXT NOT NULL,
        phase_id INTEGER NOT NULL,
        marks_awarded INTEGER DEFAULT NULL,
        UNIQUE(paper_id, usn, phase_id),
        FOREIGN KEY (paper_id) REFERENCES papers(id),
        FOREIGN KEY (usn) REFERENCES students(usn),
        FOREIGN KEY (phase_id) REFERENCES paper_mark_phases(id)
    );
`,
  (err) => {
    if (err) {
      // console.error("Error creating student_phase_marks:", err.message);
    }
  },
);

module.exports = db;
