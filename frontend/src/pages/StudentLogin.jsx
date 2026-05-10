import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../App";

const BASE_API_URL = import.meta.env.VITE_REACT_APP_BASE_API_URL;

const API_URL = `${BASE_API_URL}/api/student/tests`;
const LOGIN_URL = `${BASE_API_URL}/api/student/login`;
const CHECK_SYSTEM_URL = `${BASE_API_URL}/api/student/check-system`; 

const StudentLogin = () => {
    const navigate = useNavigate();
    const { login } = useAuth();

    const [usn, setUsn] = useState("");
    const [systemNumber, setSystemNumber] = useState("");
    const [availableTests, setAvailableTests] = useState([]);
    const [selectedTestId, setSelectedTestId] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isFetchingTests, setIsFetchingTests] = useState(true);
    const [usnError, setUsnError] = useState("");

    const handleUsnChange = (e) => {
        const val = e.target.value.toUpperCase();
        setUsn(val);
        if (val && !/^[A-Z0-9]{10,}$/.test(val)) {
            setUsnError("USN must be at least 10 alphanumeric characters.");
        } else {
            setUsnError("");
        }
    };

    useEffect(() => {
        const fetchTests = async () => {
            try {
                const response = await axios.get(API_URL);
                setAvailableTests(response.data.livePapers);
                setSelectedTestId(response.data.livePapers[0]?.id || null);
                setIsFetchingTests(false);
            } catch (error) {
                toast.error("Could not load available tests. Server error.");
                setIsFetchingTests(false);
            }
        };
        fetchTests();
    }, []);

    const handleTestSelection = (testId) => {
        setSelectedTestId(testId);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        const trimmedUsn = usn.trim();
        const parsedSystemNumber = parseInt(systemNumber.trim(), 10);
        
        const selectedTestTitle = availableTests.find(t => t.id === selectedTestId)?.title || "the selected test";

        if (!trimmedUsn || isNaN(parsedSystemNumber) || selectedTestId === null) {
            return toast.error(
                "Please enter your USN and a valid System Number, and select a test."
            );
        }

        setIsLoading(true);

        try {
            try {
                const checkResponse = await axios.post(CHECK_SYSTEM_URL, {
                    systemNumber: parsedSystemNumber,
                    paperId: selectedTestId,
                    usn: trimmedUsn,
                });

            } catch (checkError) {
                const toastMessage = checkError.response?.data?.message || 
                                     `System ${parsedSystemNumber} is already in use for '${selectedTestTitle}'. Please select a different system or another test.`;
                
                toast.error(toastMessage);
                setIsLoading(false);
                return;
            }
            
            const response = await axios.post(LOGIN_URL, { 
                usn: trimmedUsn,
                systemNumber: parsedSystemNumber,
                paperId: selectedTestId,
            });

            login("student");

            toast.success("Login successful. Reviewing paper structure.");

            const selectedPaper = availableTests.find(
                (t) => t.id === selectedTestId,
            );
            const numParts = selectedPaper?.paper_type ?? 2;

            navigate(`/student/view/${response.data.paperId}`, {
                state: {
                    paperTitle: response.data.paperTitle,
                    usn: trimmedUsn,
                    systemNumber: parsedSystemNumber,
                    numParts,
                },
            });
            
        } catch (error) {
            toast.error(
                error.response?.data?.message ||
                "Login failed. Check USN, System Number, or paper status."
            );
        } finally {
            setIsLoading(false);
        }
    };

    const isFormValid =
        usn.trim() && !usnError && systemNumber.trim() && selectedTestId !== null;

    return (
        <div className="max-w-xl mx-auto mt-16 p-8 bg-white shadow-2xl rounded-xl">
            <h2
                className="text-3xl font-extrabold text-gray-900 mb-6 text-center 
                          flex items-center justify-center gap-3"
            >
                <img
                    src="/logo-ramaiah.png"
                    alt="Icon"
                    className="w-16 h-16 object-contain opacity-80"
                />

                <span>Student Test Login</span>
            </h2>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="flex space-x-4">
                    <div className="flex-1">
                        <label
                            htmlFor="usn"
                            className="block text-sm font-medium text-gray-700 mb-1"
                        >
                            University Seat Number (USN):
                        </label>
                        <input
                            type="text"
                            id="usn"
                            value={usn}
                            onChange={handleUsnChange}
                            placeholder="e.g., 1MS23CS000"
                            required
                            style={{ backgroundColor: '#ffffff' }}
                            className={`w-full p-3 border rounded-lg focus:ring-purple-500 focus:border-purple-500 text-gray-800 ${usnError ? 'border-red-500' : 'border-gray-300'}`}
                            disabled={isLoading}
                        />
                        {usnError && (
                            <p className="text-red-500 text-xs mt-1">{usnError}</p>
                        )}
                    </div>

                    <div className="flex-1">
                        <label
                            htmlFor="systemNumber"
                            className="block text-sm font-medium text-gray-700 mb-1"
                        >
                            System Number (Integer):
                        </label>
                        <input
                            type="number"
                            id="systemNumber"
                            value={systemNumber}
                            onChange={(e) => setSystemNumber(e.target.value)}
                            placeholder="e.g., 1, 2, 15..."
                            required
                            style={{ backgroundColor: '#ffffff' }}
                            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-purple-500 focus:border-purple-500 text-gray-800 appearance-none"
                            disabled={isLoading}
                        />
                        
                    </div>
                </div>

                <fieldset className="p-4 border border-purple-300 rounded-lg bg-purple-50">
                    <legend className="text-md font-bold text-purple-700 px-2">
                        Select Available Test:
                    </legend>

                    {isFetchingTests ? (
                        <p className="text-gray-500 text-center py-4">Loading tests...</p>
                    ) : availableTests.length === 0 ? (
                        <p className="text-red-600 text-center py-4 font-semibold">
                            No active tests found.
                        </p>
                    ) : (
                        <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3">
                            {availableTests.map((test) => (
                                <label
                                    key={test.id}
                                    className={`flex items-center p-3 rounded-lg cursor-pointer transition duration-150 ease-in-out ${
                                        selectedTestId === test.id
                                            ? "bg-purple-200 border-2 border-purple-600 shadow-md"
                                            : "bg-white border border-gray-200 hover:bg-gray-100"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="testSelection"
                                        checked={selectedTestId === test.id}
                                        onChange={() => handleTestSelection(test.id)}
                                        className="form-radio h-5 w-5 text-purple-600 focus:ring-purple-500"
                                    />
                                    <span className="ml-3 text-sm font-medium text-gray-700">
                                        {test.title}
                                    </span>
                                    <span className="ml-auto text-xs text-gray-500">
                                        (ID: {test.id})
                                    </span>
                                </label>
                            ))}
                        </div>
                    )}
                </fieldset>

                <button
                    type="submit"
                    className={`w-full py-3 rounded-lg text-white font-semibold text-lg transition duration-200 ease-in-out ${
                        isFormValid && !isLoading
                            ? "bg-green-600 hover:bg-green-700"
                            : "bg-gray-400 cursor-not-allowed"
                    }`}
                    disabled={!isFormValid || isLoading}
                >
                    {isLoading ? "Authenticating..." : "Start Test"}
                </button>
            </form>
        </div>
    );
};

export default StudentLogin;