const db = require("../db/connection");
const { getUniqueRandomQuestion } = require("../utils/randomQuestion");

// --- CONFIGURATION ---
const GRACE_PERIOD_MS = 3000; // 3 seconds grace period (must match frontend)

// --- DATABASE HELPER FUNCTIONS ---

// 1. Fetches all questions for a specific paper
async function fetchTestQuestions(paperId) {
  const query = `
        SELECT id AS question_id, paper_id, part, question_text, image_path 
        FROM questions 
        WHERE paper_id = ?
        ORDER BY part ASC, id ASC;
    `;
  return new Promise((resolve, reject) => {
    db.all(query, [paperId], (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// 2. Fetches the current assignment state for a paper
async function fetchCurrentAssignments(paperId) {
  const query = `
        SELECT system_number, part, question_id, usn
        FROM assignments 
        WHERE paper_id = ?;
    `;
  return new Promise((resolve, reject) => {
    db.all(query, [paperId], (err, rows) => {
      if (err) return reject(err);

      const systemAssignmentsMap = new Map();
      const usnAssignmentsMap = new Map();

      rows.forEach(row => {
        const systemNum = parseInt(row.system_number, 10);
        const partNum = parseInt(row.part, 10);
        
        if (!systemAssignmentsMap.has(systemNum)) systemAssignmentsMap.set(systemNum, new Map());
        systemAssignmentsMap.get(systemNum).set(partNum, row.question_id);

        if (!usnAssignmentsMap.has(row.usn)) usnAssignmentsMap.set(row.usn, new Map());
        usnAssignmentsMap.get(row.usn).set(partNum, row.question_id);
      });

      resolve({ systemAssignmentsMap, usnAssignmentsMap });
    });
  });
}

// 3. Atomic UPSERT for assignments
async function saveAssignment(paperId, systemNumber, part, questionId, usn) {
  const upsertQuery = `
        INSERT INTO assignments (paper_id, system_number, part, question_id, usn, assigned_at) 
        VALUES (?, ?, ?, ?, ?, DATETIME('now'))
        ON CONFLICT(paper_id, system_number, part) DO UPDATE SET 
            question_id = excluded.question_id, 
            assigned_at = DATETIME('now'),
            usn = excluded.usn;
    `;

  return new Promise((resolve, reject) => {
    db.run(
      upsertQuery,
      [paperId, systemNumber, part, questionId, usn],
      (err) => {
        if (err) {
          // console.error("Atomic Upsert Error:", err.message);
          return reject(err);
        }
        resolve();
      },
    );
  });
}

// -------------------------
// CONTROLLER FUNCTIONS
// -------------------------

let getAvailableTests = (req, res) => {
  // Only show papers that the teacher has marked as live
  const query = `
        SELECT id, title, paper_type
        FROM papers
        WHERE is_live = 1;
    `;

  db.all(query, [], (err, rows) => {
    if (err) {
      return res
        .status(500)
        .json({ message: "Failed to query papers from the database." });
    }
    return res.json({ livePapers: rows });
  });
};

// Called when a student's timer runs out or they click "Submit"
let completeTest = (req, res) => {
  const { usn, paperId, status, timeRemaining } = req.body;

  if (!usn || !paperId) {
    return res.status(400).json({ message: "Missing usn or paperId." });
  }

  // We don't need to store status/timeRemaining for the exam, but log it cleanly
  // console.log(`Test completed: usn=${usn} paperId=${paperId} status=${status} timeLeft=${timeRemaining}`);

  return res.json({ success: true, message: "Test completion recorded." });
};

// Called via navigator.sendBeacon when a refresh/close is detected
let cheatViolation = (req, res) => {
  const { usn, paperId, reason, violated } = req.body;

  if (!usn || !paperId) {
    return res.status(400).json({ message: "Missing usn or paperId." });
  }

  if (violated) {
    db.run(
      `
            UPDATE papers_students
            SET cheated_flag = 1,
                cheat_reason = ?
            WHERE paper_id = ? AND usn = ?
        `,
      [reason || "Unknown reason", paperId, usn],
      (err) => {
        if (err) {
          // console.error("Error setting cheated_flag via violation endpoint:", err.message);
        }
      },
    );
  }

  return res.json({ success: true });
};

let studentLogin = (req, res) => {
  const { usn, systemNumber, paperId } = req.body;

  if (!paperId || !usn || !systemNumber) {
    return res.status(400).json({ message: "Missing required login details." });
  }

  const paperQuery = `SELECT id, title FROM papers WHERE id = ?`;

  db.get(paperQuery, [paperId], (err, paper) => {
    if (err) {
      // console.error("DB Error checking paper status:", err.message);
      return res
        .status(500)
        .json({ message: "Server error checking paper status." });
    }
    if (!paper) {
      return res.status(404).json({ message: "Test not found." });
    }

    const studentUpsertQuery = `
            INSERT INTO students (usn, system_number) 
            VALUES (?, ?)
            ON CONFLICT(usn) DO UPDATE SET system_number=excluded.system_number;
        `;

    db.run(studentUpsertQuery, [usn, systemNumber], (err) => {
      if (err) {
        // console.error("DB Error inserting/updating student:", err.message);
      }

      // Ensure row in papers_students exists
      const papersStudentsUpsert = `
                INSERT INTO papers_students (paper_id, usn, q_attempt_1, q_changed, q_changed_flag, attempt_start_time)
                VALUES (?, ?, '-', '-', 0, NULL)
                ON CONFLICT(paper_id, usn) DO NOTHING;
            `;
      db.run(papersStudentsUpsert, [paperId, usn], (psErr) => {
        if (psErr) {
          // console.error("Error inserting into papers_students:", psErr.message);
        }

        return res.json({
          success: true,
          message: "Login successful.",
          paperId: paper.id,
          paperTitle: paper.title,
        });
      });
    });
  });
};

let getFullPaperView = (req, res) => {
  const { paperId } = req.params;

  const query = `
        SELECT id, part, question_text, image_path
        FROM questions
        WHERE paper_id = ?
        ORDER BY part ASC, id ASC;
    `;

  db.all(query, [paperId], (err, rows) => {
    if (err) {
      // console.error("DB error fetching full paper view:", err.message);
      return res
        .status(500)
        .json({ message: "Failed to retrieve paper questions." });
    }

    const parts = rows.reduce((acc, question) => {
      const partNum = question.part;
      if (!acc[partNum]) acc[partNum] = [];
      acc[partNum].push(question);
      return acc;
    }, {});

    return res.json({ success: true, parts });
  });
};

// -------------------------
// ⭐ FIXED LOGIC FOR ASSIGNMENT (WITH GRACE PERIOD)
// -------------------------
let getAssignedQuestion = async (req, res) => {
  const { paperId, usn, systemNumber, partIds, forceNewAssignment } = req.body;

  if (
    !paperId ||
    !usn ||
    !systemNumber ||
    !Array.isArray(partIds) ||
    partIds.length === 0
  ) {
    return res
      .status(400)
      .json({ message: "Missing required student details." });
  }

  const uniqueParts = [...new Set(partIds)]
    .map((p) => parseInt(p, 10))
    .filter((p) => !isNaN(p) && p > 0)
    .sort((a, b) => a - b);

  try {
    // ---- Read existing attempt_start_time, cheated_flag, and crashed_flag ----
    const startQuery = `
            SELECT attempt_start_time, cheated_flag, crashed_flag 
            FROM papers_students 
            WHERE paper_id = ? AND usn = ?
        `;

    const statusRow = await new Promise((resolve) => {
      db.get(startQuery, [paperId, usn], (err, row) => {
        resolve(row);
      });
    });

    const startTime = statusRow ? statusRow.attempt_start_time : null;
    const cheatedFlag = statusRow ? statusRow.cheated_flag : 0;
    const crashedFlag = statusRow ? statusRow.crashed_flag : 0;

    // ⭐ CHEAT TERMINATION LOGIC - If already marked as cheated, block all requests
    if (cheatedFlag === 1) {
      return res.status(403).json({
        error: "Test Terminated",
        message:
          "This test session has been terminated due to suspicious activity.",
        testTerminated: true,
      });
    }

    // ⭐ CRASH RECOVERY LOGIC - If crashed_flag = 1, skip grace period and allow re-entry
    if (crashedFlag === 1) {
      // Reset crashed_flag and set new attempt_start_time (must be awaited to prevent race conditions)
      await new Promise((resolve, reject) => {
        db.run(
          `
                  UPDATE papers_students
                  SET crashed_flag = 0, attempt_start_time = DATETIME('now')
                  WHERE paper_id = ? AND usn = ?
              `,
          [paperId, usn],
          (err) => {
            if (err) return reject(err);
            resolve();
          }
        );
      });

      // Continue with normal question assignment (grace period check will be skipped since startTime is now fresh)
    }

    // ⭐ GRACE PERIOD LOGIC - Allow requests within the grace period
    if (startTime && !forceNewAssignment) {
      // Calculate time elapsed since test started
      const startTimeDate = new Date(startTime + "Z"); // SQLite returns UTC time
      const currentTime = new Date();
      const elapsedMs = currentTime - startTimeDate;

      // console.log(`⏱️ Time elapsed since start: ${elapsedMs}ms (Grace period: ${GRACE_PERIOD_MS}ms)`);

      // If OUTSIDE grace period → This is a refresh attempt, terminate
      if (elapsedMs > GRACE_PERIOD_MS) {
        // console.log(`🚨 REFRESH DETECTED after grace period (${elapsedMs}ms > ${GRACE_PERIOD_MS}ms)`);

        // Mark as cheated in DB
        db.run(
          `
                    UPDATE papers_students
                    SET cheated_flag = 1,
                        cheat_reason = 'Page refreshed after grace period'
                    WHERE paper_id = ? AND usn = ?
                `,
          [paperId, usn],
        );

        // Terminate the test
        return res.status(403).json({
          error: "Test Terminated",
          message: "Refresh detected. This test session has been terminated.",
          testTerminated: true,
        });
      } else {
        // WITHIN grace period → Allow the request (student might be having loading issues)
        // console.log(`✅ Request within grace period (${elapsedMs}ms < ${GRACE_PERIOD_MS}ms) - allowing`);
      }
    }

    // If first attempt → Set start time (ONLY ONCE). Await to ensure DB is consistent.
    if (!startTime) {
      // console.log('📝 Setting attempt_start_time for first load');
      await new Promise((resolve, reject) => {
        db.run(
          `
                  UPDATE papers_students
                  SET attempt_start_time = DATETIME('now')
                  WHERE paper_id = ? AND usn = ?
              `,
          [paperId, usn],
          (err) => {
            if (err) return reject(err);
            resolve();
          }
        );
      });
    }

    const availableQuestions = await fetchTestQuestions(paperId);
    const { systemAssignmentsMap, usnAssignmentsMap } = await fetchCurrentAssignments(paperId);
    const assignedQuestions = {};

    let questionWasChanged = false;

    // Delete existing old assignments for same USN if they changed system?
    // Not strictly necessary since checkSystemInUse prevents others, but let's just 
    // delete previous assignments if system number differs to keep DB clean.
    db.run("DELETE FROM assignments WHERE paper_id = ? AND usn = ? AND system_number != ?", [paperId, usn, systemNumber]);

    for (const targetPart of uniqueParts) {
      const usnAssignments = usnAssignmentsMap.get(usn);
      let existingQuestionId = usnAssignments ? usnAssignments.get(targetPart) : null;

      let selectedQuestion = null;

      // 1️⃣ Reuse existing question (prevents refresh cheating)
      if (existingQuestionId && !forceNewAssignment) {
        selectedQuestion = availableQuestions.find(
          (q) => q.question_id === existingQuestionId,
        );
      }

      // 2️⃣ Assign NEW question ONLY if required
      if (!selectedQuestion) {
        let questionsForPart = availableQuestions.filter(
          (q) => q.part === targetPart,
        );

        if (questionsForPart.length === 0) {
          assignedQuestions[targetPart] = null;
          continue;
        }

        // LEFT/RIGHT BLOCKING (using systemAssignmentsMap)
        const currentSys = parseInt(systemNumber, 10);
        const leftSys = currentSys - 1;
        const rightSys = currentSys + 1;

        let blockedIds = new Set();

        const leftAssignments = systemAssignmentsMap.get(leftSys);
        if (leftAssignments?.has(targetPart)) {
          blockedIds.add(leftAssignments.get(targetPart));
        }

        const rightAssignments = systemAssignmentsMap.get(rightSys);
        if (rightAssignments?.has(targetPart)) {
          blockedIds.add(rightAssignments.get(targetPart));
        }

        // ⭐ Prevent assigning the SAME question they already had
        if (forceNewAssignment && existingQuestionId) {
          blockedIds.add(existingQuestionId);
        }

        const filtered = questionsForPart.filter(
          (q) => !blockedIds.has(q.question_id),
        );

        if (filtered.length === 0) {
          return res.status(409).json({
            error: "Conflict",
            message: `All questions for Part ${targetPart} are blocked.`,
          });
        }

        selectedQuestion = getUniqueRandomQuestion(
          filtered,
          systemAssignmentsMap,
          systemNumber,
          targetPart,
        );

        if (!selectedQuestion) {
          return res.status(409).json({
            error: "Conflict",
            message: `Cannot assign a unique question for Part ${targetPart}.`,
          });
        }

        // SAVE
        await saveAssignment(
          paperId,
          systemNumber,
          targetPart,
          selectedQuestion.question_id,
          usn,
        );

        // Was it changed?
        if (
          existingQuestionId &&
          selectedQuestion.question_id !== existingQuestionId
        ) {
          questionWasChanged = true;
        }
      }

      // Add question number
      if (selectedQuestion) {
        const allQuestionsInPart = availableQuestions.filter(
          (q) => q.part === targetPart,
        );
        const index = allQuestionsInPart.findIndex(
          (q) => q.question_id === selectedQuestion.question_id,
        );
        selectedQuestion = { ...selectedQuestion, question_number: index + 1 };
      }

      assignedQuestions[targetPart] = selectedQuestion;
    }

    const partNumsForDb = [1, 2, 3, 4].map((p) =>
      assignedQuestions[p] ? assignedQuestions[p].question_number : null,
    );

    // ⭐ NEW: Store original and changed question numbers in papers_students
    // We rely on availableQuestions being ordered by part ASC, id ASC for stable question_number index.
    // If this is the first assignment (not a change), store as original.
    // We use a SQL IS NULL guard to ensure this is NEVER overwritten on reset re-entries.
    if (!forceNewAssignment) {
      await new Promise((resolve, reject) => {
        db.run(
          `
                  UPDATE papers_students
                  SET p1_original_question = ?,
                      p2_original_question = ?,
                      p3_original_question = ?,
                      p4_original_question = ?
                  WHERE paper_id = ? AND usn = ?
                    AND p1_original_question IS NULL
              `,
          [...partNumsForDb, paperId, usn],
          (err) => {
            if (err) return reject(err);
            resolve();
          }
        );
      });
    }

    // Mark changed and store changed question numbers
    if (questionWasChanged) {
      await new Promise((resolve, reject) => {
        db.run(
          `
                  UPDATE papers_students
                  SET q_changed = 'Yes',
                      q_changed_flag = 1,
                      p1_changed_question = ?,
                      p2_changed_question = ?,
                      p3_changed_question = ?,
                      p4_changed_question = ?
                  WHERE paper_id = ? AND usn = ?
              `,
          [...partNumsForDb, paperId, usn],
          (err) => {
            if (err) return reject(err);
            resolve();
          }
        );
      });
    }

    return res.json({
      message: `Assignment successful.`,
      assignedQuestions,
      timerReset: false,
      startTime: startTime,
    });
  } catch (error) {
    // console.error("Lab test assignment error:", error.message);
    res.status(500).json({ error: "Internal Server Error." });
  }
};

let checkSystemInUse = (req, res) => {
  const { systemNumber, paperId, usn } = req.body;

  if (!paperId || !systemNumber || !usn) {
    return res
      .status(400)
      .json({ message: "Missing system number, USN, or paper ID." });
  }

  // ⭐ CRITICAL FIX: The query must check BOTH system_number AND paper_id.
  const query = `
        SELECT usn 
        FROM assignments
        WHERE system_number = ? AND paper_id = ?;
    `;

  db.get(query, [systemNumber, paperId], (err, row) => {
    if (err) {
      // console.error("DB error checking system status:", err.message);
      return res
        .status(500)
        .json({ message: "Server error during system check." });
    }

    if (row && row.usn !== usn) {
      // Found a DIFFERENT student using this system for this paper. BLOCK the login.
      return res.status(409).json({
        message: `System ${systemNumber} is currently occupied for this test. Please try a different system or test.`,
      });
    }

    // System is free for this paper or belongs to the same USN. Allow login to proceed (return a 200 OK status).
    return res.json({
      success: true,
      message: "System is available for this test.",
    });
  });
};

// EXPORT
module.exports = {
  getAvailableTests,
  studentLogin,
  getFullPaperView,
  getAssignedQuestion,
  checkSystemInUse,
  completeTest,
  cheatViolation
};
