const multer = require("multer");

const storage = multer.memoryStorage();

const docxFilter = (req, file, cb) => {
  if (
    file.mimetype ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    file.mimetype === "application/msword"
  ) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only Microsoft Word (.docx) allowed."), false);
  }
};

module.exports = multer({
  storage: storage,
  fileFilter: docxFilter,
});
