const db = require("../db/connection");
const sessionStore = require("../session/store");
const pdf = require("pdf-parse");
const mammoth = require("mammoth");
const pdfParser = pdf.default || pdf;
const pdfToText = require("pdf-to-text");
const fs = require("fs");
const natural = require("natural");

let confirmAndSaveParsed = (req, res) => {
  const teacherId = sessionStore.currentTeacherId;
  if (!teacherId)
    return res.status(401).json({ message: "Teacher not logged in" });

  const { title, totalMarks, marksDeductedOnChange } = req.body;

  // Parse marks values with defaults
  const total = parseInt(totalMarks, 10) || 50;
  const deduction = parseInt(marksDeductedOnChange, 10) || 7;

  let parts = [];
  try {
    parts = JSON.parse(req.body.parts);
  } catch (e) {
    return res.status(400).json({ message: "Invalid parts JSON" });
  }

  const imageMap = {};
  if (req.files) {
    req.files.forEach((file) => {
      const key = file.fieldname.split("mapping-")[1];
      if (key) {
        imageMap[key] = `uploads/${file.filename}`;
      }
    });
  }

  db.serialize(() => {
    db.run(
      `INSERT INTO papers (title, teacher_id, paper_type, created_at, total_marks, marks_deducted_on_change)
       VALUES (?, ?, ?, datetime('now'), ?, ?)`,
      [title, teacherId, parts.length > 1 ? 2 : 1, total, deduction],
      function (err) {
        if (err)
          return res.status(500).json({ message: "DB error inserting paper" });

        const paperId = this.lastID;

        const stmt = db.prepare(
          `INSERT INTO questions (paper_id, part, question_text, image_path)
           VALUES (?, ?, ?, ?)`
        );

        parts.forEach((part, idx) => {
          const partNum = idx + 1;
          part.questions.forEach((questionObj, qIdx) => {
            const qText = questionObj.text;
            const key = questionObj.imageKey || `${idx}-${qIdx}`;
            const img = imageMap[questionObj.imageKey] || null;
            stmt.run(paperId, partNum, qText, img);
          });
        });

        stmt.finalize((err2) => {
          if (err2) console.error();
          res.json({ success: true, paperId });
        });
      }
    );
  });
};

function basicNlpSplitter(documentText) {
    let text = documentText
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    const parts = [];
    let currentPart = null;
    let currentQuestion = null;

    const partHeaderRegex = /^(?:PART[-\s]*([A-D])|Part[-\s]*([A-D]))\s*$/i;
    const questionNumberRegex = /^(\d+)[\.\)]\s+/;
    
    const newQuestionStarters = [
        /^design and implement/i,
        /^create and/i,
        /^write and/i,
        /^design a/i,
        /^design the/i,
        /^implement a/i,
        /^implement the/i,
        /^create a/i,
        /^create the/i,
        /^write a/i,
        /^develop a/i,
        /^construct a/i,
        /^simulate a/i,
        /^demonstrate a/i,
        /^given a/i,
        /^given the/i,
        /^three users/i,
        /^two users/i,
        /^in a database/i,
        /^in a system/i,
        /^a car driver/i,
        /^a truck driver/i,
        /^a phone company/i,
        /^a drama venue/i,
        /^a financial institution/i,
        /^a courier company/i,
        /^alia is/i,
        /^alia has/i,
        /^n - queens/i,
        /^n-queens/i
    ];
    
    const ignorePatterns = [
        /^Department|^Course|^Subject|^Credits|^Faculty|^Program/i,
        /^Prepared|^Reviewed|^Sl\s*No/i,
        /^List of Programs/i,
        /^Note:/i,
        /^Assumptions?:/i,
        /^[-=\*]{3,}$/,
        /^Page \d+/i,
        /^\d+\s+\d+\s*$/,
        /^PO\/PSO|^CO\*/i,
        /^Write-Up|^Execution|^Viva|^Total|^Marks/i,
        /^Design, develop, and implement the following/i,
        /^one question to be selected/i,
        /^programs should be written/i,
        /^algorithm for the same should be written/i,
        /^TERM:|^Exam Hours:|^Exam Marks:|^I\.A\. Marks:/i,
        /^QUESTION BANK FOR/i,
        /^\*\*[A-Z\s]+\*\*$/,
        /^\+[-=+]+\+$/,
        /^\|.*\|$/,
        /^[-]{10,}$/,
        /^change of program/i,
        /^(total\s+)?[-\d]+\s*marks$/i
    ];

    function shouldIgnoreLine(line) {
        return ignorePatterns.some(pattern => pattern.test(line));
    }

    function isNewQuestionStart(line) {
        return newQuestionStarters.some(pattern => pattern.test(line));
    }

    function isPartHeader(line) {
        return partHeaderRegex.test(line);
    }

    function saveCurrentQuestion() {
        if (currentQuestion && currentQuestion.text.length > 60) {
            if (currentPart) {
                currentPart.questions.push({
                    text: currentQuestion.text.trim().replace(/\s+/g, ' '),
                    imageKey: null
                });
            }
        }
        currentQuestion = null;
    }

    currentPart = { partName: "Part A", questions: [] };
    parts.push(currentPart);

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        if (shouldIgnoreLine(line)) {
            continue;
        }

        const partMatch = line.match(partHeaderRegex);
        if (partMatch) {
            saveCurrentQuestion();
            
            const partLetter = (partMatch[1] || partMatch[2]).toUpperCase();
            const partName = `Part ${partLetter}`;
            
            if (!parts.find(p => p.partName === partName)) {
                currentPart = { partName, questions: [] };
                parts.push(currentPart);
            } else {
                currentPart = parts.find(p => p.partName === partName);
            }
            continue;
        }

        const questionMatch = line.match(questionNumberRegex);
        if (questionMatch) {
            const restOfLine = line.substring(questionMatch[0].length);
            
            if (isNewQuestionStart(restOfLine)) {
                saveCurrentQuestion();
                currentQuestion = { text: restOfLine };
                continue;
            }
        }
        
        if (isNewQuestionStart(line)) {
            saveCurrentQuestion();
            currentQuestion = { text: line };
            continue;
        }

        if (currentQuestion) {
            if (line.length < 5) continue;
            if (/^[A-D]\.?$/i.test(line)) continue;
            if (/^[ivxlc]+\.?$/i.test(line)) continue;
            
            if (currentQuestion.text.length > 150 && isNewQuestionStart(line)) {
                saveCurrentQuestion();
                currentQuestion = { text: line };
                continue;
            }
            
            currentQuestion.text += ' ' + line;
        }
    }

    saveCurrentQuestion();

    const cleanedParts = parts.filter(p => p.questions.length > 0);

    if (cleanedParts.length === 0) {
        return [{ partName: "Part A", questions: [] }];
    }

    return cleanedParts;
}

let createFromDocument = async (req, res) => {
  const teacherId = sessionStore.currentTeacherId;
  if (!teacherId) {
    return res.status(401).json({ message: "Teacher not logged in" });
  }
  
  const { title } = req.body;
  
  if (!req.file || !req.file.buffer) {
    return res
      .status(400)
      .json({
        message:
          "Document file is required or upload failed. Ensure it is a valid DOCX file.",
      });
  }

  try {
    const result = await mammoth.extractRawText({ buffer: req.file.buffer });
    const documentText = result.value;
    
    if (!documentText || documentText.trim().length === 0) {
      return res
        .status(400)
        .json({
          message:
            "Could not extract any text from the document. Please ensure it is a valid DOCX file.",
        });
    }

    const extractedParts = basicNlpSplitter(documentText);
    
    if (
      extractedParts.length === 0 ||
      extractedParts.every((p) => p.questions.length === 0)
    ) {
      return res
        .status(400)
        .json({
          message:
            "Could not extract any questions from the document based on NLP rules.",
        });
    }
    
    return res.json({
      success: true,
      message: "Document successfully parsed.",
      title: title,
      parts: extractedParts,
    });
  } catch (e) {
    return res
      .status(500)
      .json({ message: "Error processing document: " + e.message });
  }
};

module.exports = { confirmAndSaveParsed, createFromDocument };