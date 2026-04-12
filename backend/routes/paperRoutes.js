const express = require("express");
const router = express.Router();
const db = require("../db/connection");
const sessionStore = require("../session/store");
const upload = require("../middleware/upload");
const docUpload = require("../middleware/docUpload");
const multer = require("multer");

const { confirmAndSaveParsed, createFromDocument } = require("../controllers/paperController");

const requireTeacher = (req, res, next) => {
  if (!sessionStore.currentTeacherId) {
    return res.status(401).json({ error: "Not logged in" });
  }
  next();
};

router.use(requireTeacher);

router.post("/create", upload.any(), express.json(), (req, res) => {
  // console.log(
  //   "POST /api/paper/create -> body:",
  //   JSON.stringify(req.body).slice(0, 1000)
  // );
  // console.log("Session teacherId:", sessionStore.currentTeacherId);
  return confirmAndSaveParsed(req, res);
});

router.get("/teacher/:teacherId", (req, res) => {
  const loggedIn = sessionStore.currentTeacherId;
  const teacherId = req.params.teacherId;

  if (!loggedIn) {
    return res.status(401).json({ error: "Not logged in" });
  }

  if (parseInt(teacherId) !== parseInt(loggedIn)) {
    return res
      .status(403)
      .json({ error: "Unauthorized: Cannot view other's papers" });
  }

  const query = "SELECT * FROM papers WHERE teacher_id = ?";
  db.all(query, [teacherId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    return res.json(rows);
  });
});

// Get a single paper by ID
router.get("/:id", (req, res) => {
  const teacherId = sessionStore.currentTeacherId;
  const paperId = req.params.id;

  if (!teacherId) {
    return res.status(401).json({ error: "Not logged in" });
  }

  const queryPaper = "SELECT * FROM papers WHERE id = ? AND teacher_id = ?";

  // 🟢 FIX 1: Selecting the 'image_path' from the questions table
  const queryQuestions =
    "SELECT question_text, part, image_path FROM questions WHERE paper_id = ? ORDER BY part";

  db.get(queryPaper, [paperId, teacherId], (err, paper) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!paper) return res.status(404).json({ error: "Paper not found" });

    db.all(queryQuestions, [paperId], (err2, questions) => {
      if (err2) return res.status(500).json({ error: err2.message });

      // Group by part
      const parts = [];
      questions.forEach((q) => {
        const partIndex = q.part - 1;
        if (!parts[partIndex]) parts[partIndex] = { questions: [] };

        // 🟢 FIX 2: Mapping the retrieved 'image_path' to the 'image' property
        parts[partIndex].questions.push({
          text: q.question_text,
          image: q.image_path,
        });
      });

      return res.json({
        id: paper.id,
        title: paper.title,
        image_path: paper.image_path,
        parts: parts,
      });
    });
  });
});

// paperRoutes.js (Only the PUT route needs modification)

router.put("/:id", express.json(), (req, res) => {
  const teacherId = sessionStore.currentTeacherId;
  const paperId = req.params.id;
  const { title, parts } = req.body; // 'parts' now contains structured objects

  if (!teacherId) return res.status(401).json({ message: "Not logged in" });
  if (!title || !Array.isArray(parts))
    return res.status(400).json({ message: "Missing fields" });

  db.serialize(() => {
    db.get(
      "SELECT * FROM papers WHERE id = ? AND teacher_id = ?",
      [paperId, teacherId],
      (err, row) => {
        if (err) return res.status(500).json({ message: err.message });
        if (!row) return res.status(403).json({ message: "Unauthorized" });

        db.run(
          "UPDATE papers SET title = ?, paper_type = ? WHERE id = ?",
          [title, parts.length > 1 ? 2 : 1, paperId],
          (err2) => {
            if (err2) return res.status(500).json({ message: err2.message });

            // Deleting all old questions first
            db.run(
              "DELETE FROM questions WHERE paper_id = ?",
              [paperId],
              (err3) => {
                if (err3)
                  return res.status(500).json({ message: err3.message });

                // 🟢 FIX: Update the prepared statement to include image_path
                const stmt = db.prepare(
                  "INSERT INTO questions (paper_id, part, question_text, image_path) VALUES (?, ?, ?, ?)"
                );
                
                parts.forEach((p, idx) => {
                  (p.questions || []).forEach((q) => {
                    // 🟢 FIX: Pass the question text AND the image path
                    const questionText = q.text || q; // Handle both string (old) and object (new) format
                    const imagePath = q.image || null; // Retrieve the image path

                    stmt.run(paperId, idx + 1, questionText, imagePath);
                  });
                });

                stmt.finalize((errFinalize) => {
                  if (errFinalize) {
                    // console.error("Error finalizing stmt:", errFinalize);
                    return res
                      .status(500)
                      .json({ message: "DB error inserting questions" });
                  }
                  return res.json({ success: true, message: "Paper updated" });
                });
              }
            );
          }
        );
      }
    );
  });
});

// ... rest of the file

router.delete("/:id", (req, res) => {
  const teacherId = sessionStore.currentTeacherId;
  const { id } = req.params;

  if (!teacherId) {
    return res.status(401).json({ error: "Not logged in" });
  }

  db.get(
    "SELECT * FROM papers WHERE id = ? AND teacher_id = ?",
    [id, teacherId],
    (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row)
        return res.status(403).json({ error: "Unauthorized: Not your paper" });

      db.run("DELETE FROM questions WHERE paper_id = ?", [id], (err) => {
        if (err) return res.status(500).json({ error: err.message });

        db.run("DELETE FROM papers WHERE id = ?", [id], (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          res.json({ message: "Paper deleted successfully" });
        });
      });
    }
  );
});

const docUploadMiddleware = (req, res, next) => {
    // The field name 'document' must match the frontend FormData key
    docUpload.single('document')(req, res, function (err) {
        if (err instanceof multer.MulterError) {
            return res.status(400).json({ message: "File upload error: " + err.message });
        } else if (err) {
            // Catches the custom file filter error from docUpload.js
            return res.status(400).json({ message: err.message });
        }
        next();
    });
};


// --- NEW ROUTE FOR DOCUMENT UPLOAD AND NLP ---
router.post("/create-from-doc", docUploadMiddleware, express.json(), (req, res) => {
    // console.log("POST /api/paper/create-from-doc initiated.");
    return createFromDocument(req, res); // This now returns data, not saves it.
});

// Toggle a paper's live status (teacher activates/deactivates the exam)
router.put("/:id/live", express.json(), (req, res) => {
    const teacherId = sessionStore.currentTeacherId;
    const paperId = req.params.id;
    const { is_live } = req.body;

    if (!teacherId) return res.status(401).json({ error: "Not logged in" });
    if (is_live === undefined) return res.status(400).json({ error: "Missing is_live field" });

    db.get("SELECT * FROM papers WHERE id = ? AND teacher_id = ?", [paperId, teacherId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(403).json({ error: "Unauthorized or paper not found" });

        db.run("UPDATE papers SET is_live = ? WHERE id = ?", [is_live ? 1 : 0, paperId], (err2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            return res.json({ success: true, is_live: is_live ? 1 : 0 });
        });
    });
});

// GET student count for a paper
router.get("/:id/student-count", (req, res) => {
    const paperId = req.params.id;
    
    db.get("SELECT COUNT(*) as count FROM papers_students WHERE paper_id = ?", [paperId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        return res.json({ count: row ? row.count : 0 });
    });
});

// ... existing GET, PUT, DELETE routes remain the same
module.exports = router;