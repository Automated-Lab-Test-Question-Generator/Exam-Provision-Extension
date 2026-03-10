import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";

// Define the base API URL from environment variables
const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
const PAPER_API_URL = `${BASE_API_URL}/api/paper`;

const ViewPaper = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [paperName, setPaperName] = useState("");
  const [parts, setParts] = useState([]);
  const [imagePath, setImagePath] = useState(null);

  useEffect(() => {
    // ⭐ CHANGE 1: Use the dynamic PAPER_API_URL
    axios
      .get(`${PAPER_API_URL}/${id}`)
      .then((res) => {
        const data = res.data;

        // console.log(data);

        setPaperName(data.title);
        setImagePath(data.image_path || null);

        const formattedParts = data.parts.map((p, idx) => ({
          partName: `Part ${idx + 1}`,
          questions: [...p.questions],
        }));

        setParts(formattedParts);
        // console.log(data);
      })
      .catch(() => toast.error("Failed to load paper"));
  }, [id]);

  return (
    <div className="min-h-screen px-10 py-8">
      <h1 className="text-3xl font-bold mb-6">View Paper</h1>

      <div className="mb-6">
        <label className="block font-semibold mb-2">Paper Name</label>
        <input
          disabled
          type="text"
          value={paperName}
          className="border p-2 w-full rounded-lg"
        />
      </div>

      <div className="space-y-6">
        {parts.map((part, pIdx) => (
          <div key={pIdx} className="border rounded-lg p-5 bg-gray-50 shadow">
            <h2 className="text-xl font-bold mb-4">{part.partName}</h2>

            {part.questions.map((q, qIdx) => (
              <div key={qIdx} className="mb-3">
                <label className="block font-medium mb-1">
                  Question {qIdx + 1}
                </label>

                <textarea
                  disabled
                  rows="4"
                  value={q.text}
                  className="border p-2 w-full rounded-lg"
                />

                {q.image && (
                  <img
                    // ⭐ CHANGE 2: Use the dynamic BASE_API_URL for image source
                    src={`${BASE_API_URL}/${q.image}`}
                    alt="Question"
                    className="mt-2 border rounded max-w-xs"
                  />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      <button
        onClick={() => navigate("/dashboard")}
        className="mt-6 ml-4 bg-gray-500 text-white px-6 py-3 rounded-lg hover:bg-gray-600"
      >
        Go Back
      </button>
    </div>
  );
};

export default ViewPaper;
