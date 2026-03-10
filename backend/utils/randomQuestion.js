// utils/randomQuestion.js

/**
 * Generates a random, positionally unique question for a student for a specific PART.
 * * @param {Array<Object>} availableQuestions - The list of all questions available for the current test (fetched from DB).
 * @param {Map<number, Map<number, number>>} assignedQuestionsMap - A nested map {systemNumber: {part: question_id}}
 * @param {number} currentSystemNumber - The system number the current student is using (e.g., 15, 101).
 * @param {number} targetPart - The specific part number we are assigning a question for.
 * @returns {Object|null} The selected question object, or null if a unique assignment is impossible.
 */
function getUniqueRandomQuestion(availableQuestions, assignedQuestionsMap, currentSystemNumber, targetPart) {
    
    // --- 1. Filter Questions by Part ---
    if (!availableQuestions || availableQuestions.length === 0) {
        // console.warn("No questions available for this test.");
        return null; 
    }
    
    // Filter the full question list down to only those for the target part
    const questionsForPart = availableQuestions.filter(q => q.part === targetPart);
    
    if (questionsForPart.length === 0) {
        // console.warn(`No questions available for Part ${targetPart}.`);
        return null; 
    }

    // --- 2. Identify Adjacent Systems ---
    // NOTE: The controller now passes `systemNumber` as a standard integer/string based on DB structure.
    // We assume the system numbers (e.g., 9, 10, 11) are consecutive integers for adjacency check.
    
    const currentNum = parseInt(currentSystemNumber, 10);
    if (isNaN(currentNum)) {
        // console.error(`Invalid system number format: ${currentSystemNumber}. Skipping adjacency check.`);
        // Fallback: If format is invalid, pick a random question from the part's list
        const randomIndex = Math.floor(Math.random() * questionsForPart.length);
        return questionsForPart[randomIndex];
    }

    // Determine the system numbers of the left and right neighbors (as integers)
    const adjacentSystemNumbers = [currentNum - 1, currentNum + 1];

    // --- 3. Get Restricted Question IDs for the specific PART ---
    let restrictedQuestionIds = new Set();
    
    for (const adjSysNum of adjacentSystemNumbers) {
        // ⭐️ Check if the adjacent system has any assignment record
        if (assignedQuestionsMap.has(adjSysNum)) {
            const sysAssignments = assignedQuestionsMap.get(adjSysNum);
            
            // ⭐️ Check if the adjacent system has an assignment for the specific targetPart
            if (sysAssignments.has(targetPart)) {
                restrictedQuestionIds.add(sysAssignments.get(targetPart));
            }
        }
    }

    // --- 4. Filter the Available Pool ---
    const eligibleQuestions = questionsForPart.filter(q => 
        !restrictedQuestionIds.has(q.question_id)
    );

    if (eligibleQuestions.length === 0) {
        // console.warn(`System ${currentSystemNumber}: No eligible question remains for Part ${targetPart} after checking neighbors.`);
        return null;
    }

    // --- 5. Select a Random Question from the Eligible Pool ---
    const randomIndex = Math.floor(Math.random() * eligibleQuestions.length);
    const selectedQuestion = eligibleQuestions[randomIndex];

    return selectedQuestion;
}

module.exports = {
    getUniqueRandomQuestion
};