// src/validation.ts

/**
 * Valide le contenu du feedback utilisateur.
 * 
 * @param feedback - Texte du feedback à valider
 * @returns true si feedback valide (1-1000 caractères), false sinon
 * @example
 * validateFeedback('Great app!') // true
 * validateFeedback('') // false
 */
export const validateFeedback = (feedback: string): boolean => {
  if (!feedback || feedback.trim().length === 0) {
    return false;
  }
  
  if (feedback.length > 1000) {
    return false;
  }
  
  return true;
};

/**
 * Valide la note de satisfaction (1-5).
 * 
 * @param rating - Note en string à convertir et valider
 * @returns true si rating entre 1-5, false sinon
 * @example
 * validateRating('4') // true
 * validateRating('10') // false
 */
export const validateRating = (rating: string): boolean => {
  const num = parseInt(rating);
  
  if (isNaN(num)) {
    return false;
  }
  
  if (num < 1 || num > 5) {
    return false;
  }
  
  return true;
};