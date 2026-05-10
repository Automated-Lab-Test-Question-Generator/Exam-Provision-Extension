import { useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";

function CreateTest() {
  const navigate = useNavigate();

  const [images, setImages] = useState({});
  const [paperName, setPaperName] = useState("");
  const [numParts, setNumParts] = useState(0);
  const [questionsCount, setQuestionsCount] = useState([]);
  const [partsData, setPartsData] = useState([]);
  
  // ⭐ NEW: Marks configuration
  const [totalMarks, setTotalMarks] = useState(50);
  const [marksDeductedOnChange, setMarksDeductedOnChange] = useState(7);
  const [createdPaperId, setCreatedPaperId] = useState(null);
  const [markPhases, setMarkPhases] = useState([]);
  const [phaseCount, setPhaseCount] = useState(0);
  const [savingPhases, setSavingPhases] = useState(false);

  const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;
  const TEACHER_API = `${BASE_API_URL}/api/teacher`;

  const handlePartsNext = () => {
    if (numParts <= 0) return toast.error("Enter valid number of parts");
    setQuestionsCount(Array(numParts).fill(0));
  };

  const generateQuestionInputs = () => {
    const structuredParts = questionsCount.map((count, idx) => ({
      partName: `Part ${idx + 1}`,
      questions: Array.from({ length: count }, () => ""),
    }));
    setPartsData(structuredParts);
  };

  const handleQuestionChange = (partIndex, qIndex, value) => {
    const updated = [...partsData];
    updated[partIndex].questions[qIndex] = value;
    setPartsData(updated);
  };

  const handleReset = () => {
    setPaperName("");
    setNumParts(0);
    setQuestionsCount([]);
    setPartsData([]);
    setImages({});
    setTotalMarks(50);
    setMarksDeductedOnChange(7);
    toast.info("Form reset");
  };

  const handleSubmit = async () => {
    if (!paperName) return toast.error("Enter paper name");

    const formData = new FormData();
    formData.append("title", paperName);
    formData.append("totalMarks", totalMarks);
    formData.append("marksDeductedOnChange", marksDeductedOnChange);

    const partsToSend = partsData.map((p, pIdx) => ({
      questions: p.questions.map((qText, qIdx) => {
        const imageKey = `${pIdx}-${qIdx}`;
        let questionObject = { text: qText };
        if (images[imageKey]) {
          questionObject.imageKey = imageKey;
        }
        return questionObject;
      }),
    }));

    formData.append("parts", JSON.stringify(partsToSend));

    Object.keys(images).forEach((key) => {
      formData.append(`mapping-${key}`, images[key]);
    });

    try {
      const res = await axios.post(`${BASE_API_URL}/api/paper/create`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const pid = res.data?.paperId;
      if (pid) {
        setCreatedPaperId(pid);
        setMarkPhases([]);
        toast.success("Paper created. Optionally configure mark phases below.");
      } else {
        toast.success("Paper created successfully");
        navigate("/dashboard");
      }
    } catch (err) {
      toast.error("Error saving paper");
    }
  };

  const addMarkPhaseRow = () => {
    setMarkPhases((prev) => [
      ...prev,
      { phase_name: "", max_marks: 0, deduct_on_change: false },
    ]);
  };

  const applyPhaseCount = () => {
    const count = parseInt(phaseCount, 10);
    if (Number.isNaN(count) || count < 0) {
      toast.error("Enter a valid phase count.");
      return;
    }
    setMarkPhases((prev) => {
      const next = [...prev];
      if (count > next.length) {
        while (next.length < count) {
          next.push({
            phase_name: "",
            max_marks: 0,
            deduct_on_change: false,
          });
        }
      } else {
        next.length = count;
      }
      return next;
    });
  };

  const updateMarkPhase = (index, field, value) => {
    setMarkPhases((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const removeMarkPhaseRow = (index) => {
    setMarkPhases((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveMarkPhases = async () => {
    if (!createdPaperId) return;
    const phases = markPhases
      .map((p) => ({
        phase_name: (p.phase_name || "").trim() || "Phase",
        max_marks: parseInt(p.max_marks, 10) || 0,
        deduct_on_change: !!p.deduct_on_change,
      }))
      .filter((p) => p.max_marks >= 0 && p.phase_name);

    setSavingPhases(true);
    try {
      await axios.post(`${TEACHER_API}/paper-phases`, {
        paperId: createdPaperId,
        phases,
      });
      toast.success("Mark phases saved.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save phases.");
    } finally {
      setSavingPhases(false);
    }
  };

  const phaseMaxSum = markPhases.reduce(
    (s, p) => s + (parseInt(p.max_marks, 10) || 0),
    0,
  );

  return (
    <div className="max-w-4xl mx-auto p-6 mt-16 bg-white shadow-lg rounded-xl">
      <div className="flex justify-between items-center mb-6">
        <button
          onClick={() => navigate("/create-from-doc")}
          className="bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 font-semibold"
        >
          Upload Document
        </button>
        <h2 className="text-3xl font-bold text-gray-800">Create New Paper</h2>
        <div className="w-48"></div>
      </div>

      <div className="mb-6">
        <label className="block font-medium text-gray-700 mb-2">
          Paper Name:
        </label>
        <input
          type="text"
          value={paperName}
          onChange={(e) => setPaperName(e.target.value)}
          className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* ⭐ NEW: Marks Configuration */}
      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <h3 className="text-lg font-semibold mb-3 text-blue-800">Marks Configuration</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-gray-700 mb-2">
              Total Marks:
            </label>
            <input
              type="number"
              min="0"
              value={totalMarks}
              onChange={(e) => setTotalMarks(Number(e.target.value))}
              className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block font-medium text-gray-700 mb-2">
              Marks Deducted on Question Change:
            </label>
            <input
              type="number"
              min="0"
              value={marksDeductedOnChange}
              onChange={(e) => setMarksDeductedOnChange(Number(e.target.value))}
              className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <p className="text-sm text-gray-600 mt-2">
          Students who change questions will get: {totalMarks - marksDeductedOnChange} marks (instead of {totalMarks})
        </p>
      </div>

      {partsData.length === 0 && questionsCount.length === 0 && (
        <div className="mb-6">
          <label className="block font-medium text-gray-700 mb-2">
            Number of Parts:
          </label>
          <input
            type="number"
            value={numParts}
            onChange={(e) => setNumParts(Number(e.target.value))}
            className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
          />

          <button
            onClick={handlePartsNext}
            className="mt-4 bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700"
          >
            Next
          </button>
        </div>
      )}

      {partsData.length === 0 && questionsCount.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xl font-semibold mb-4">Questions per Part</h3>

          {questionsCount.map((q, idx) => (
            <div key={idx} className="mb-4">
              <label className="block mb-1">Part {idx + 1} Questions:</label>
              <input
                type="number"
                value={questionsCount[idx]}
                onChange={(e) => {
                  const updated = [...questionsCount];
                  updated[idx] = Number(e.target.value);
                  setQuestionsCount(updated);
                }}
                className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ))}

          <button
            onClick={generateQuestionInputs}
            className="mt-4 bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700"
          >
            Next
          </button>
        </div>
      )}

      {partsData.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xl font-semibold mb-4">Enter Questions</h3>

          {partsData.map((part, pIdx) => (
            <div
              key={pIdx}
              className="mb-6 p-4 bg-gray-50 rounded-lg border"
            >
              <h4 className="text-lg font-bold mb-3">{part.partName}</h4>

              {part.questions.map((q, qIdx) => (
                <div key={qIdx} className="mb-3">
                  <label className="block mb-1">Q{qIdx + 1}:</label>

                  <textarea
                    rows="4"
                    value={partsData[pIdx].questions[qIdx]}
                    onChange={(e) =>
                      handleQuestionChange(pIdx, qIdx, e.target.value)
                    }
                    className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  />

                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      setImages((prev) => ({
                        ...prev,
                        [`${pIdx}-${qIdx}`]: file,
                      }));
                    }}
                    className="mt-2"
                  />
                </div>
              ))}
            </div>
          ))}

          <div className="flex flex-wrap gap-4">
            <button
              onClick={handleSubmit}
              className="bg-green-600 text-white px-5 py-2 rounded-lg hover:bg-green-700"
              disabled={!!createdPaperId}
            >
              Create Paper
            </button>

            <button
              onClick={handleReset}
              className="bg-red-600 text-white px-5 py-2 rounded-lg hover:bg-red-700"
              disabled={!!createdPaperId}
            >
              Reset
            </button>
          </div>

          {createdPaperId && (
            <div className="mt-8 p-4 border-2 border-indigo-200 rounded-xl bg-indigo-50/80">
              <h3 className="text-lg font-bold text-indigo-900 mb-2">
                Configure Mark Phases (optional)
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                Paper ID: {createdPaperId}. Add phases for phase-wise entry in
                the assignment report. Sum of max marks:{" "}
                <strong>{phaseMaxSum}</strong>
              </p>
              <div className="mb-3 flex items-end gap-2">
                <div>
                  <label className="text-xs text-gray-600 block">
                    Number of phases
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-28 border rounded p-2 text-sm"
                    value={phaseCount}
                    onChange={(e) => setPhaseCount(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={applyPhaseCount}
                  className="text-sm bg-slate-700 text-white px-3 py-2 rounded-lg"
                >
                  Set
                </button>
              </div>
              <button
                type="button"
                onClick={addMarkPhaseRow}
                className="mb-3 text-sm bg-indigo-600 text-white px-3 py-1.5 rounded-lg"
              >
                + Add Phase
              </button>
              <div className="space-y-3">
                {markPhases.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap gap-2 items-end bg-white p-3 rounded-lg border"
                  >
                    <div className="flex-1 min-w-[120px]">
                      <label className="text-xs text-gray-600">Phase name</label>
                      <input
                        className="w-full border rounded p-2 text-sm"
                        value={p.phase_name}
                        onChange={(e) =>
                          updateMarkPhase(idx, "phase_name", e.target.value)
                        }
                        placeholder="e.g. Write-Up"
                      />
                    </div>
                    <div className="w-24">
                      <label className="text-xs text-gray-600">Max</label>
                      <input
                        type="number"
                        min="0"
                        className="w-full border rounded p-2 text-sm"
                        value={p.max_marks}
                        onChange={(e) =>
                          updateMarkPhase(idx, "max_marks", e.target.value)
                        }
                      />
                    </div>
                    <label className="flex items-center gap-2 text-sm pb-2">
                      <input
                        type="checkbox"
                        checked={p.deduct_on_change}
                        onChange={(e) =>
                          updateMarkPhase(idx, "deduct_on_change", e.target.checked)
                        }
                      />
                      Deduct on change
                    </label>
                    <button
                      type="button"
                      onClick={() => removeMarkPhaseRow(idx)}
                      className="text-red-600 text-sm px-2"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleSaveMarkPhases}
                  disabled={savingPhases}
                  className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingPhases ? "Saving…" : "Save Mark Configuration"}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className="bg-slate-600 text-white px-4 py-2 rounded-lg hover:bg-slate-700"
                >
                  Back to Dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default CreateTest;