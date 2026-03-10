import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";

const EditPaper = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [paperName, setPaperName] = useState("");
  const [parts, setParts] = useState([]);

  // ⭐ CHANGE 1: Define the Base URL using the environment variable
  const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
  
  useEffect(() => {
    axios
      // ⭐ CHANGE 2: Update the GET request URL
      .get(`${BASE_API_URL}/api/paper/${id}`) 
      .then((res) => {
        const data = res.data;
        setPaperName(data.title);

        const formattedParts = data.parts.map((p, idx) => ({
          partName: `Part ${idx + 1}`,
          questions: p.questions.map((q) => ({
            text: q.text ?? "",
            image: q.image ?? null,
          })),
        }));

        setParts(formattedParts);
      })
      .catch(() => toast.error("Failed to load paper"));
  }, [id, BASE_API_URL]); // Added BASE_API_URL to dependencies

  const handleQuestionChange = (pIndex, qIndex, text) => {
    const updated = [...parts];
    updated[pIndex].questions[qIndex].text = text;
    setParts(updated);
  };

  const handleSubmit = async () => {
    if (!paperName) return toast.error("Enter paper name");

    const payload = {
      title: paperName,
      parts: parts.map((p) => ({
        questions: p.questions,
      })),
    };

    try {
      // ⭐ CHANGE 3: Update the PUT request URL
      await axios.put(`${BASE_API_URL}/api/paper/${id}`, payload);
      toast.success("Paper updated successfully");
      navigate("/dashboard");
    } catch (err) {
      toast.error("Error updating paper");
    }
  };

  return (
    <div className="min-h-screen px-10 py-8">
      <h1 className="text-3xl font-bold mb-6">Edit Paper</h1>

      <div className="mb-6">
        <label className="block font-semibold mb-2">Paper Name</label>
        <input
          type="text"
          value={paperName}
          onChange={(e) => setPaperName(e.target.value)}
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
                  rows="4"
                  value={q.text}
                  onChange={(e) =>
                    handleQuestionChange(pIdx, qIdx, e.target.value)
                  }
                  className="border p-2 w-full rounded-lg"
                />

                {q.image && (
                  <p className="text-sm text-gray-500 mt-1">
                    Image attached (cannot be changed)
                  </p>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      <button
        onClick={handleSubmit}
        className="mt-6 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
      >
        Save Changes
      </button>

      <button
        onClick={() => navigate("/dashboard")}
        className="mt-6 ml-4 bg-gray-500 text-white px-6 py-3 rounded-lg hover:bg-gray-600"
      >
        Cancel
      </button>
    </div>
  );
};

export default EditPaper;
