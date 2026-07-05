// services/matchingService.js
const db = require('../config/db');

/**
 * Calculates match compatibility between a base user and all other users
 * @param {number} userId - The ID of the base user
 * @returns {Promise<Array>} List of matched users with scores and overlap details
 */
async function getMatchesForUser(userId) {
  try {
    // 1. Fetch current user skills
    const [currentUserRows] = await db.query(
      'SELECT id, name, skills_teach, skills_learn FROM users WHERE id = ?',
      [userId]
    );

    if (currentUserRows.length === 0) {
      throw new Error('User not found');
    }

    const currentUser = currentUserRows[0];
    
    // Parse base user's skills
    const userTeaches = parseSkills(currentUser.skills_teach);
    const userLearns = parseSkills(currentUser.skills_learn);

    // 2. Fetch all other users
    const [otherUsers] = await db.query(
      'SELECT id, name, email, skills_teach, skills_learn, rating, bio FROM users WHERE id != ?',
      [userId]
    );

    const matches = otherUsers
      .map(otherUser => {
        const theirTeaches = parseSkills(otherUser.skills_teach);
        const theirLearns = parseSkills(otherUser.skills_learn);

        // Find intersections
        const teachingOverlaps = userTeaches.filter(skill => theirLearns.includes(skill));
        const learningOverlaps = userLearns.filter(skill => theirTeaches.includes(skill));
        
        const teachMatchCount = teachingOverlaps.length;
        const learnMatchCount = learningOverlaps.length;
        const totalMatchesCount = teachMatchCount + learnMatchCount;
        
        // Denominator: Total unique skills user has + partner has
        const totalSkillsSet = new Set([...userTeaches, ...userLearns]);
        const compatibility = totalSkillsSet.size > 0 && totalMatchesCount > 0 
          ? Math.round((totalMatchesCount / totalSkillsSet.size) * 100)
          : 0;

        // Cap compatibility at 100%
        const compatibilityScore = Math.min(compatibility, 100);

        return {
          user_id: otherUser.id,
          name: otherUser.name,
          email: otherUser.email,
          skills_teach: otherUser.skills_teach,
          skills_learn: otherUser.skills_learn,
          rating: parseFloat(otherUser.rating || '0'),
          bio: otherUser.bio || '',
          compatibility: compatibilityScore,
          matchedTeach: teachingOverlaps, // Skills base user teaches that other wants
          matchedLearn: learningOverlaps  // Skills other teaches that base user wants
        };
      })
      .filter(match => match.compatibility > 0) // Only return compatible matches
      .sort((a, b) => b.compatibility - a.compatibility);

    return matches;
  } catch (error) {
    console.error('Error in matching service:', error);
    throw error;
  }
}

/**
 * Splits and sanitizes skill inputs
 * @param {string} skillString 
 * @returns {Array<string>}
 */
function parseSkills(skillString) {
  if (!skillString) return [];
  return skillString
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(s => s.length > 0);
}

module.exports = {
  getMatchesForUser,
  parseSkills
};
