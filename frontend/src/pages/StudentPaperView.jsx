import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { toast } from "react-toastify";

// ⭐ CHANGE 1: Use environment variable for BASE_URL
const BASE_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;

// 🛑 UPDATED: Using the root path '/' to match the teacher's working setup.
// ⭐ CHANGE 2: Use the new BASE_URL
const IMAGE_URL_PREFIX = `${BASE_URL}/`;

const StudentPaperView = () => {
  // 1. Get paperId from URL (must match the backend route: /student/view/:paperId)
  const { paperId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // 2. State for paper data and student info from location state
  const [paperTitle, setPaperTitle] = useState(
    location.state?.paperTitle || "Loading Paper..."
  );
  const [usn, setUsn] = useState(location.state?.usn || "");
  const [systemNumber, setSystemNumber] = useState(
    location.state?.systemNumber || ""
  );
  const numParts = location.state?.numParts ?? 2;

  const [parts, setParts] = useState({}); // Fetched data: keys are part numbers (1, 2, 3...)
  const [isLoading, setIsLoading] = useState(true);

  // --- EFFECT: Fetch All Questions for Viewing ---
  useEffect(() => {
    const fetchPaperQuestions = async () => {
      if (!paperId) {
        toast.error("Invalid paper ID.");
        setIsLoading(false);
        return;
      }

      // NOTE: URL: /api/student/paper-view/:paperId
      try {
        // ⭐ CHANGE 3: Use dynamic BASE_URL for the API call
        const response = await axios.get(
          `${BASE_URL}/api/student/paper-view/${paperId}`
        );

        // The backend (getFullPaperView) sends back an object { parts: { 1: [qs], 2: [qs] } }
        setParts(response.data.parts);
        setIsLoading(false);
      } catch (error) {
        // console.error("Error fetching paper:", error.response?.data || error);
        toast.error(
          error.response?.data?.message ||
            "Failed to load paper details. Check backend route definition."
        );
        setIsLoading(false);
      }
    };

    fetchPaperQuestions();
  }, [paperId]); // BASE_URL is implicitly used by other constants

  // --- Handler: Start Test (Initiates Timer Logic) ---
  const handleStartTest = () => {
    // 1. Log the action
    // console.log(
    //   `[ACTION] Student ${usn} starting timed test for Paper ${paperId}.`
    // ); // 2. Navigate to the new timed test interface

    navigate(`/student/test/${paperId}`, {
      state: {
        usn: usn,
        systemNumber: systemNumber,
        paperTitle: paperTitle,
        numParts,
      },
    });
  };
  // --- Helper: Render Questions ---
  const renderParts = () => {
    // Get sorted keys (part numbers) from the parts object: { 1: [...], 2: [...] }
    const partKeys = Object.keys(parts).sort(
      (a, b) => parseInt(a) - parseInt(b)
    );

    return partKeys.map((partNum) => (
      <div
        key={partNum}
        className="mb-8 p-6 bg-white shadow-md rounded-xl border border-purple-100"
      >
        {/* Part Name uses the numeric key from the backend */}
        <h2 className="text-xl font-bold mb-4 text-purple-700 border-b pb-2">
          Part {partNum}
        </h2>

        {parts[partNum].map((q, qIdx) => (
          <div key={q.id} className="mb-4 pt-3">
            <label className="block font-medium mb-1 text-gray-800">
              {/* Display Question number within the part */}
              Question {qIdx + 1}
            </label>

            {/* Question Text */}
            <textarea
              disabled
              rows="4"
              value={q.question_text}
              className="border p-3 w-full rounded-lg bg-gray-100 text-gray-700 font-mono resize-none"
            />

            {/* Question Image */}
            {q.image_path && (
              // ⭐ CHANGE 4: Use dynamic IMAGE_URL_PREFIX
              <img
                src={`${IMAGE_URL_PREFIX}${q.image_path}`}
                alt="Question"
                className="mt-2 border rounded max-w-sm"
              />
            )}
          </div>
        ))}
      </div>
    ));
  };

  if (isLoading) {
    return (
      <div className="text-center mt-20 text-lg text-gray-600">
        Loading full paper structure...
      </div>
    );
  }

  if (Object.keys(parts).length === 0) {
    return (
      <div className="text-center mt-20 text-xl text-red-600 font-bold">
        No questions found for this paper. Contact your instructor.
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 mt-10">
      <h1 className="text-4xl font-extrabold text-gray-900 mb-2 text-center">
        {paperTitle} Examination Paper
      </h1>
      <p className="text-base text-gray-600 text-center mb-8">
        USN: {usn || "N/A"} | System: {systemNumber || "N/A"}
      </p>

      <div
        className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-700 p-4 mb-8 rounded-md"
        role="alert"
      >
        <p className="font-bold">Instructions:</p>
        <p className="text-sm">
          Review the entire paper structure below. Once you click{" "}
          <b>"Ready to Start"</b>, your randomized question will be served, and
          the <b>10-minute timer will begin immediately</b> (and reset if you
          choose to change the question).
        </p>
      </div>

      {renderParts()}

      <div className="flex justify-center my-10 border-t pt-8">
        <button
          onClick={handleStartTest}
          className="px-10 py-4 bg-green-600 text-white font-bold text-xl rounded-full shadow-2xl hover:bg-green-700 transition duration-200 uppercase tracking-wider"
        >
          Ready to Start Test (Timer Activation!)
        </button>
      </div>
    </div>
  );
};

export default StudentPaperView;
